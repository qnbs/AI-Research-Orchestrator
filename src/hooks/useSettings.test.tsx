import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import React, { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import settingsReducer, { defaultSettings } from '../store/slices/settingsSlice';
import uiReducer from '../store/slices/uiSlice';
import { SettingsHydrator, loadLatestPersistedSettings, useSettings } from './useSettings';
import { store as appStore } from '../store/store';
import { updateSettings as updateSettingsSlice } from '../store/slices/settingsSlice';
import { getProviderMeta } from '../services/providers/provider';
import {
  getSettings as getSettingsFromDb,
  saveSettings as saveSettingsToDb,
} from '../services/databaseService';
import { saveNcbiApiKey } from '../services/apiKeyService';

vi.mock('../services/databaseService', () => ({
  getSettings: vi.fn().mockResolvedValue(undefined),
  saveSettings: vi.fn().mockResolvedValue('appSettings'),
}));

vi.mock('../services/apiKeyService', () => ({
  saveNcbiApiKey: vi.fn().mockResolvedValue(undefined),
}));

function makeWrapper() {
  const store = configureStore({
    reducer: { settings: settingsReducer, ui: uiReducer },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
  return { store, Wrapper };
}

describe('useSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('function-form updates read from the Provider store, not the module singleton', () => {
    const store = configureStore({
      reducer: { settings: settingsReducer },
      preloadedState: {
        settings: { data: { ...defaultSettings, appLanguage: 'de' as const }, isLoading: false },
      },
    });
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );
    const { result } = renderHook(() => useSettings(), { wrapper: Wrapper });
    expect(result.current.settings.appLanguage).toBe('de');
    act(() => {
      result.current.updateSettings((prev) => ({
        ...prev,
        appLanguage: prev.appLanguage === 'de' ? 'en' : 'de',
      }));
    });
    expect(result.current.settings.appLanguage).toBe('en');
    expect(store.getState().settings.data.appLanguage).toBe('en');
  });

  it('applies sequential function-form updates against the latest Provider store', () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useSettings(), { wrapper: Wrapper });
    act(() => {
      result.current.updateSettings((prev) => ({ ...prev, appLanguage: 'de' }));
      result.current.updateSettings((prev) => ({ ...prev, developerMode: true }));
    });
    expect(result.current.settings.appLanguage).toBe('de');
    expect(result.current.settings.developerMode).toBe(true);
  });

  it('exposes defaults and updateSettings', () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useSettings(), { wrapper: Wrapper });
    expect(result.current.settings.appLanguage).toBe(defaultSettings.appLanguage);

    act(() => {
      result.current.updateSettings({ appLanguage: 'de' });
    });
    expect(result.current.settings.appLanguage).toBe('de');

    act(() => {
      result.current.updateSettings((prev) => ({ ...prev, appLanguage: 'en' }));
    });
    expect(result.current.settings.appLanguage).toBe('en');

    act(() => {
      result.current.resetSettings();
    });
    expect(result.current.settings.appLanguage).toBe(defaultSettings.appLanguage);
  });

  it('SettingsHydrator renders null and calls the settings hydrator source', async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => SettingsHydrator(), { wrapper: Wrapper });
    expect(result.current).toBeNull();
    await waitFor(() => expect(getSettingsFromDb).toHaveBeenCalled());
  });

  it('SettingsHydrator fills missing AI settings from defaults', async () => {
    const storedAi = { ...defaultSettings.ai, temperature: 0.7 };
    delete (storedAi as Partial<typeof defaultSettings.ai>).ncbiApiKey;
    vi.mocked(getSettingsFromDb).mockResolvedValueOnce({
      ...defaultSettings,
      appLanguage: 'de',
      ai: storedAi,
    } as typeof defaultSettings);

    const { store, Wrapper } = makeWrapper();
    renderHook(() => SettingsHydrator(), { wrapper: Wrapper });

    await waitFor(() => expect(getSettingsFromDb).toHaveBeenCalled());
    await waitFor(() => expect(store.getState().settings.isLoading).toBe(false));
    expect(store.getState().settings.data.appLanguage).toBe('de');
    expect(store.getState().settings.data.ai.temperature).toBe(0.7);
    expect(store.getState().settings.data.ai.ncbiApiKey).toBe(defaultSettings.ai.ncbiApiKey);
  });

  it('SettingsHydrator brings stored scan limits into range', async () => {
    vi.mocked(getSettingsFromDb).mockResolvedValueOnce({
      ...defaultSettings,
      defaults: { ...defaultSettings.defaults, maxArticlesToScan: 500 },
    });

    const { store, Wrapper } = makeWrapper();
    renderHook(() => SettingsHydrator(), { wrapper: Wrapper });

    await waitFor(() =>
      expect(store.getState().settings.data.defaults.maxArticlesToScan).toBe(200),
    );
  });

  it('SettingsHydrator migrates legacy plaintext NCBI key into the encrypted vault', async () => {
    vi.mocked(getSettingsFromDb).mockResolvedValueOnce({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        ncbiApiKey: ' legacy-ncbi-key ',
      },
    });

    const { store, Wrapper } = makeWrapper();
    renderHook(() => SettingsHydrator(), { wrapper: Wrapper });

    await waitFor(() => expect(saveNcbiApiKey).toHaveBeenCalledWith('legacy-ncbi-key'));
    await waitFor(() => expect(store.getState().settings.isLoading).toBe(false));
    expect(store.getState().settings.data.ai.ncbiApiKey).toBe('');
    expect(saveSettingsToDb).toHaveBeenCalledWith(
      expect.objectContaining({
        ai: expect.objectContaining({ ncbiApiKey: '' }),
      }),
      expect.any(Number),
    );
  });

  it('SettingsHydrator uses the provider default model when the stored model is foreign', async () => {
    vi.mocked(getSettingsFromDb).mockResolvedValueOnce({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        provider: 'gemini',
        model: 'gpt-5',
      },
    });

    const { store, Wrapper } = makeWrapper();
    renderHook(() => SettingsHydrator(), { wrapper: Wrapper });

    await waitFor(() => expect(store.getState().settings.isLoading).toBe(false));
    expect(store.getState().settings.data.ai.provider).toBe('gemini');
    expect(store.getState().settings.data.ai.model).toBe(getProviderMeta('gemini').defaultModel);
  });

  it('SettingsHydrator keeps custom OpenAI model ids across reload', async () => {
    vi.mocked(getSettingsFromDb).mockResolvedValueOnce({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        provider: 'openai',
        model: 'gpt-5-custom-preview',
      },
    });

    const { store, Wrapper } = makeWrapper();
    renderHook(() => SettingsHydrator(), { wrapper: Wrapper });

    await waitFor(() => expect(store.getState().settings.isLoading).toBe(false));
    expect(store.getState().settings.data.ai.model).toBe('gpt-5-custom-preview');
  });

  it('SettingsHydrator replaces a retired model once and says so', async () => {
    vi.mocked(getSettingsFromDb).mockResolvedValueOnce({
      ...defaultSettings,
      ai: { ...defaultSettings.ai, provider: 'anthropic', model: 'claude-sonnet-4-5' },
    });

    const { store, Wrapper } = makeWrapper();
    renderHook(() => SettingsHydrator(), { wrapper: Wrapper });

    await waitFor(() => expect(store.getState().settings.isLoading).toBe(false));
    expect(store.getState().settings.data.ai.model).toBe('claude-sonnet-5-6');
    expect(store.getState().ui.notification?.message).toContain('claude-sonnet-4-5');
    expect(saveSettingsToDb).toHaveBeenCalledWith(
      expect.objectContaining({ ai: expect.objectContaining({ model: 'claude-sonnet-5-6' }) }),
      expect.any(Number),
    );
  });

  it('SettingsHydrator keeps a retired name on a custom endpoint', async () => {
    vi.mocked(getSettingsFromDb).mockResolvedValueOnce({
      ...defaultSettings,
      ai: {
        ...defaultSettings.ai,
        provider: 'openai',
        model: 'gpt-5',
        customBaseUrl: 'https://openrouter.ai/api/v1',
      },
    });

    const { store, Wrapper } = makeWrapper();
    renderHook(() => SettingsHydrator(), { wrapper: Wrapper });

    await waitFor(() => expect(store.getState().settings.isLoading).toBe(false));
    expect(store.getState().settings.data.ai.model).toBe('gpt-5');
  });

  it('SettingsHydrator adopts settings saved in another tab without writing them back', async () => {
    const channels = new Map<string, Set<MockBroadcastChannel>>();
    class MockBroadcastChannel {
      readonly name: string;
      private listeners = new Set<(event: MessageEvent) => void>();
      constructor(name: string) {
        this.name = name;
        const group = channels.get(name) ?? new Set();
        group.add(this);
        channels.set(name, group);
      }
      addEventListener(_type: string, listener: (event: MessageEvent) => void) {
        this.listeners.add(listener);
      }
      removeEventListener(_type: string, listener: (event: MessageEvent) => void) {
        this.listeners.delete(listener);
      }
      postMessage(data: unknown) {
        for (const peer of channels.get(this.name) ?? []) {
          if (peer === this) continue;
          const event = { data } as MessageEvent;
          for (const listener of peer.listeners) listener(event);
        }
      }
      close() {
        channels.get(this.name)?.delete(this);
        this.listeners.clear();
      }
    }

    const originalBc = globalThis.BroadcastChannel;
    globalThis.BroadcastChannel = MockBroadcastChannel as unknown as typeof BroadcastChannel;
    try {
      vi.mocked(getSettingsFromDb).mockResolvedValueOnce(defaultSettings);
      const { store, Wrapper } = makeWrapper();
      const { unmount } = renderHook(() => SettingsHydrator(), { wrapper: Wrapper });
      await waitFor(() => expect(store.getState().settings.isLoading).toBe(false));

      vi.mocked(getSettingsFromDb).mockResolvedValueOnce({
        ...defaultSettings,
        theme: 'light',
        appLanguage: 'de',
        ai: { ...defaultSettings.ai, temperature: 0.9 },
      });

      const otherTab = new MockBroadcastChannel('aro-settings-sync');
      act(() => {
        otherTab.postMessage({ type: 'settings-updated', senderId: 'other-tab' });
      });

      await waitFor(() => expect(store.getState().settings.data.appLanguage).toBe('de'));
      expect(store.getState().settings.data.theme).toBe('light');
      expect(store.getState().settings.data.ai.temperature).toBe(0.9);
      expect(saveSettingsToDb).not.toHaveBeenCalled();

      otherTab.close();
      unmount();
    } finally {
      globalThis.BroadcastChannel = originalBc;
    }
  });

  it('loadLatestPersistedSettings ignores a stale read when a local edit starts mid-read', async () => {
    let resolveRead!: (value: typeof defaultSettings) => void;
    vi.mocked(getSettingsFromDb).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        }),
    );

    const pending = loadLatestPersistedSettings();
    appStore.dispatch(updateSettingsSlice({ appLanguage: 'de' }));
    resolveRead({ ...defaultSettings, appLanguage: 'en' });

    const loaded = await pending;
    if (loaded) {
      appStore.dispatch({
        type: 'settings/receiveSettings',
        payload: loaded,
      });
    }
    expect(appStore.getState().settings.data.appLanguage).toBe('de');
  });

  it('SettingsHydrator preserves a local edit made while a cross-tab read is in flight', async () => {
    const channels = new Map<string, Set<MockBroadcastChannel>>();
    class MockBroadcastChannel {
      readonly name: string;
      private listeners = new Set<(event: MessageEvent) => void>();
      constructor(name: string) {
        this.name = name;
        const group = channels.get(name) ?? new Set();
        group.add(this);
        channels.set(name, group);
      }
      addEventListener(_type: string, listener: (event: MessageEvent) => void) {
        this.listeners.add(listener);
      }
      removeEventListener(_type: string, listener: (event: MessageEvent) => void) {
        this.listeners.delete(listener);
      }
      postMessage(data: unknown) {
        for (const peer of channels.get(this.name) ?? []) {
          if (peer === this) continue;
          const event = { data } as MessageEvent;
          for (const listener of peer.listeners) listener(event);
        }
      }
      close() {
        channels.get(this.name)?.delete(this);
        this.listeners.clear();
      }
    }

    const originalBc = globalThis.BroadcastChannel;
    globalThis.BroadcastChannel = MockBroadcastChannel as unknown as typeof BroadcastChannel;
    try {
      vi.mocked(getSettingsFromDb).mockResolvedValueOnce(defaultSettings);
      const { store, Wrapper } = makeWrapper();
      const { result, unmount } = renderHook(
        () => {
          SettingsHydrator();
          return useSettings();
        },
        { wrapper: Wrapper },
      );
      await waitFor(() => expect(store.getState().settings.isLoading).toBe(false));

      let resolvePeerRead!: (value: typeof defaultSettings) => void;
      vi.mocked(getSettingsFromDb).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePeerRead = resolve;
          }),
      );

      const otherTab = new MockBroadcastChannel('aro-settings-sync');
      act(() => {
        otherTab.postMessage({ type: 'settings-updated', senderId: 'other-tab' });
      });

      // Local edit happens while the peer read from IndexedDB is still in flight.
      act(() => {
        result.current.updateSettings({ appLanguage: 'de' });
      });
      expect(store.getState().settings.data.appLanguage).toBe('de');

      await act(async () => {
        resolvePeerRead({ ...defaultSettings, appLanguage: 'en', theme: 'light' });
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(store.getState().settings.data.appLanguage).toBe('de');
      otherTab.close();
      unmount();
    } finally {
      globalThis.BroadcastChannel = originalBc;
    }
  });

  it('SettingsHydrator sanitizes corrupt or Dexie-keyed rows without leaking metadata', async () => {
    vi.mocked(getSettingsFromDb).mockResolvedValueOnce({
      ...defaultSettings,
      id: 'appSettings',
      theme: 'broken-theme',
      appLanguage: 'xx',
      ai: 'corrupt-ai-string',
    } as unknown as typeof defaultSettings);

    const { store, Wrapper } = makeWrapper();
    renderHook(() => SettingsHydrator(), { wrapper: Wrapper });

    await waitFor(() => expect(store.getState().settings.isLoading).toBe(false));
    const data = store.getState().settings.data as unknown as Record<string, unknown>;
    expect('id' in data).toBe(false);
    expect('settingsVersion' in data).toBe(false);
    expect(store.getState().settings.data.theme).toBe('dark');
    expect(store.getState().settings.data.appLanguage).toBe('en');
    expect(typeof store.getState().settings.data.ai).toBe('object');
    expect('0' in (store.getState().settings.data.ai as Record<string, unknown>)).toBe(false);
  });
});
