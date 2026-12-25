import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { useResearchSession } from './useResearchSession';
import { generateResearchReportStream } from '../services/geminiService';
import settingsReducer, { defaultSettings, updateSettings } from '../store/slices/settingsSlice';
import agentDebugReducer from '../store/slices/agentDebugSlice';
import type { ResearchInput, ResearchReport } from '../types';
import {
  getSettings,
  saveSettings,
  type PersistedSettingsRecord,
} from '../services/databaseService';
import { store as appStore } from '../store/store';
import type { TranslationKey } from '../i18n/translations';

vi.mock('../services/geminiService', () => ({
  generateResearchReportStream: vi.fn(async function* () {
    yield {
      phaseId: 'finalizing',
      phase: 'Finalizing...',
      report: {
        synthesis: 'Done',
        generatedQueries: [],
        rankedArticles: [],
        aiGeneratedInsights: [],
        overallKeywords: [],
      } satisfies ResearchReport,
    };
  }),
}));

vi.mock('../services/databaseService', () => ({
  deleteResearchCheckpoint: vi.fn().mockResolvedValue(undefined),
  saveResearchCheckpoint: vi.fn().mockResolvedValue(undefined),
  getSettings: vi.fn().mockResolvedValue(undefined),
  saveSettings: vi.fn().mockResolvedValue('appSettings'),
}));

const input: ResearchInput = {
  researchTopic: 'Immunotherapy',
  dateRange: 'any',
  articleTypes: [],
  synthesisFocus: 'overview',
  maxArticlesToScan: 10,
  topNToSynthesize: 3,
};

const t = ((k: TranslationKey | (string & {})) => k) as (
  key: TranslationKey | (string & {}),
) => string;

describe('useResearchSession latest persisted settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads the latest saved AI settings from IndexedDB before starting a run', async () => {
    vi.mocked(getSettings).mockResolvedValueOnce({
      ...defaultSettings,
      id: 'appSettings',
      ai: {
        ...defaultSettings.ai,
        provider: 'openrouter',
        model: 'z-ai/glm-5.3:free',
        temperature: 0.8,
      },
    });

    const store = configureStore({ reducer: { agentDebug: agentDebugReducer } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );
    const { result } = renderHook(
      () =>
        useResearchSession({
          aiSettings: defaultSettings.ai,
          autoSaveReports: false,
          setCurrentView: vi.fn(),
          saveReport: vi.fn(),
          setNotification: vi.fn(),
          t,
          haptic: vi.fn(),
          updateTags: vi.fn(),
          onCheckpointsChanged: vi.fn(),
        }),
      { wrapper },
    );

    await act(async () => {
      await result.current.handleFormSubmit(input);
    });

    expect(generateResearchReportStream).toHaveBeenLastCalledWith(
      input,
      expect.objectContaining({
        provider: 'openrouter',
        model: 'z-ai/glm-5.3:free',
        temperature: 0.8,
      }),
      expect.any(AbortSignal),
    );
  });

  it('keeps a local settings edit made while the pre-run IndexedDB read is in flight', async () => {
    const store = configureStore({
      reducer: { agentDebug: agentDebugReducer, settings: settingsReducer },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );

    let resolveRead!: (value: PersistedSettingsRecord | undefined) => void;
    vi.mocked(getSettings).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        }),
    );

    const { result } = renderHook(
      () =>
        useResearchSession({
          aiSettings: defaultSettings.ai,
          autoSaveReports: false,
          setCurrentView: vi.fn(),
          saveReport: vi.fn(),
          setNotification: vi.fn(),
          t,
          haptic: vi.fn(),
          updateTags: vi.fn(),
          onCheckpointsChanged: vi.fn(),
        }),
      { wrapper },
    );

    let submitPromise!: Promise<void>;
    act(() => {
      submitPromise = result.current.handleFormSubmit(input);
    });

    act(() => {
      store.dispatch(
        updateSettings({
          ai: {
            ...defaultSettings.ai,
            provider: 'openrouter',
            model: 'deepseek/deepseek-r1:free',
            temperature: 0.6,
          },
        }),
      );
    });

    await act(async () => {
      resolveRead({
        ...defaultSettings,
        id: 'appSettings',
        settingsVersion: 1,
        ai: { ...defaultSettings.ai, provider: 'gemini', temperature: 0.2 },
      });
      await submitPromise;
    });

    expect(store.getState().settings.data.ai.model).toBe('deepseek/deepseek-r1:free');
    expect(generateResearchReportStream).toHaveBeenLastCalledWith(
      input,
      expect.objectContaining({
        provider: 'openrouter',
        model: 'deepseek/deepseek-r1:free',
        temperature: 0.6,
      }),
      expect.any(AbortSignal),
    );
  });

  it('waits for a second save queued during pre-run flush and runs with the second save', async () => {
    let latestPersisted: PersistedSettingsRecord | undefined;
    let finishFirst!: () => void;
    let finishSecond!: () => void;

    vi.mocked(saveSettings)
      .mockImplementationOnce(
        (snap, version) =>
          new Promise<string>((resolve) => {
            finishFirst = () => {
              latestPersisted = { ...snap, id: 'appSettings', settingsVersion: version };
              resolve('appSettings');
            };
          }),
      )
      .mockImplementationOnce(
        (snap, version) =>
          new Promise<string>((resolve) => {
            finishSecond = () => {
              latestPersisted = { ...snap, id: 'appSettings', settingsVersion: version };
              resolve('appSettings');
            };
          }),
      );
    vi.mocked(getSettings).mockImplementation(async () => latestPersisted);

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={appStore}>{children}</Provider>
    );
    const { result } = renderHook(
      () =>
        useResearchSession({
          aiSettings: defaultSettings.ai,
          autoSaveReports: false,
          setCurrentView: vi.fn(),
          saveReport: vi.fn(),
          setNotification: vi.fn(),
          t,
          haptic: vi.fn(),
          updateTags: vi.fn(),
          onCheckpointsChanged: vi.fn(),
        }),
      { wrapper },
    );

    // First save starts before the run is submitted.
    act(() => {
      appStore.dispatch(
        updateSettings({
          ai: { ...defaultSettings.ai, provider: 'openrouter', model: 'first/model:free' },
        }),
      );
    });

    let submitPromise!: Promise<void>;
    act(() => {
      submitPromise = result.current.handleFormSubmit(input);
    });

    // Second save arrives while the run is waiting on flushPendingSettingsSave().
    act(() => {
      appStore.dispatch(
        updateSettings({
          ai: { ...defaultSettings.ai, provider: 'openrouter', model: 'second/model:free' },
        }),
      );
    });

    await act(async () => {
      finishFirst();
      await Promise.resolve();
    });
    expect(generateResearchReportStream).not.toHaveBeenCalled();

    await act(async () => {
      finishSecond();
      await submitPromise;
    });

    expect(generateResearchReportStream).toHaveBeenLastCalledWith(
      input,
      expect.objectContaining({
        provider: 'openrouter',
        model: 'second/model:free',
      }),
      expect.any(AbortSignal),
    );
  });

  it('aborts cleanly if cancelled while the pre-run settings read is still pending', async () => {
    let resolveRead!: (value: PersistedSettingsRecord | undefined) => void;
    vi.mocked(getSettings).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        }),
    );

    const store = configureStore({ reducer: { agentDebug: agentDebugReducer } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );
    const { result } = renderHook(
      () =>
        useResearchSession({
          aiSettings: defaultSettings.ai,
          autoSaveReports: false,
          setCurrentView: vi.fn(),
          saveReport: vi.fn(),
          setNotification: vi.fn(),
          t,
          haptic: vi.fn(),
          updateTags: vi.fn(),
          onCheckpointsChanged: vi.fn(),
        }),
      { wrapper },
    );

    let submitPromise!: Promise<void>;
    act(() => {
      submitPromise = result.current.handleFormSubmit(input);
    });
    expect(result.current.reportStatus).toBe('generating');

    act(() => {
      result.current.handleCancelResearch();
    });

    await act(async () => {
      resolveRead({ ...defaultSettings, id: 'appSettings' });
      await submitPromise;
    });

    expect(result.current.reportStatus).toBe('idle');
    expect(generateResearchReportStream).not.toHaveBeenCalled();
  });

  it('falls back safely when IndexedDB returns empty or corrupt settings data', async () => {
    vi.mocked(getSettings).mockResolvedValueOnce('corrupt-string' as unknown as undefined);

    const store = configureStore({ reducer: { agentDebug: agentDebugReducer } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );
    const { result } = renderHook(
      () =>
        useResearchSession({
          aiSettings: defaultSettings.ai,
          autoSaveReports: false,
          setCurrentView: vi.fn(),
          saveReport: vi.fn(),
          setNotification: vi.fn(),
          t,
          haptic: vi.fn(),
          updateTags: vi.fn(),
          onCheckpointsChanged: vi.fn(),
        }),
      { wrapper },
    );

    await act(async () => {
      await result.current.handleFormSubmit(input);
    });

    expect(generateResearchReportStream).toHaveBeenLastCalledWith(
      input,
      expect.objectContaining({ provider: 'gemini' }),
      expect.any(AbortSignal),
    );
  });
});
