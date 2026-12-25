import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/databaseService', () => ({
  getSettings: vi.fn().mockResolvedValue(undefined),
  saveSettings: vi.fn(async (resolve: (stored: undefined) => unknown) => resolve(undefined)),
}));

describe('persistenceMiddleware', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('does not persist on setLoading (would clobber Dexie with pre-hydration defaults)', async () => {
    const { saveSettings } = await import('../services/databaseService');
    const { store } = await import('./store');
    const { setLoading } = await import('./slices/settingsSlice');

    store.dispatch(setLoading(true));
    store.dispatch(setLoading(false));

    expect(saveSettings).not.toHaveBeenCalled();
  });

  it('persists on updateSettings and setSettings', async () => {
    const { saveSettings } = await import('../services/databaseService');
    const { store } = await import('./store');
    const { updateSettings, setSettings, defaultSettings } = await import('./slices/settingsSlice');

    store.dispatch(updateSettings({ theme: 'matrix' }));
    await vi.waitFor(() => expect(saveSettings).toHaveBeenCalledTimes(1));

    store.dispatch(setSettings(defaultSettings));
    await vi.waitFor(() => expect(saveSettings).toHaveBeenCalledTimes(2));
  });

  it('flags a failed write and clears the flag after the next success', async () => {
    const { saveSettings } = await import('../services/databaseService');
    const { store } = await import('./store');
    const { updateSettings } = await import('./slices/settingsSlice');

    vi.mocked(saveSettings).mockRejectedValueOnce(new Error('quota exceeded'));
    store.dispatch(updateSettings({ appLanguage: 'de' }));
    await vi.waitFor(() => expect(store.getState().ui.settingsSaveFailed).toBe(true));

    store.dispatch(updateSettings({ appLanguage: 'en' }));
    await vi.waitFor(() => expect(store.getState().ui.settingsSaveFailed).toBe(false));
  });

  it('does not persist or broadcast on receiveSettings and preserves synced values on theme cycle', async () => {
    const posted: unknown[] = [];
    class SpyBroadcastChannel {
      postMessage(data: unknown) {
        posted.push(data);
      }
      close() {
        // noop
      }
    }
    const originalBc = globalThis.BroadcastChannel;
    globalThis.BroadcastChannel = SpyBroadcastChannel as unknown as typeof BroadcastChannel;
    try {
      const { saveSettings } = await import('../services/databaseService');
      const { store } = await import('./store');
      const { receiveSettings, defaultSettings } = await import('./slices/settingsSlice');
      const { cycleTheme } = await import('./slices/themeSlice');

      const fromTabOne = {
        ...defaultSettings,
        theme: 'light' as const,
        appLanguage: 'de' as const,
        ai: { ...defaultSettings.ai, provider: 'openrouter' as const, temperature: 0.9 },
      };
      expect(store.getState().theme.current).toBe('dark');
      store.dispatch(receiveSettings(fromTabOne));

      expect(saveSettings).not.toHaveBeenCalled();
      expect(posted).toHaveLength(0);
      expect(store.getState().theme.current).toBe('light');
      expect(store.getState().settings.data.ai.temperature).toBe(0.9);

      store.dispatch(cycleTheme());

      await vi.waitFor(() => expect(posted).toHaveLength(1));
      await expect(vi.mocked(saveSettings).mock.results[0]!.value).resolves.toEqual(
        expect.objectContaining({
          theme: 'matrix',
          appLanguage: 'de',
          ai: expect.objectContaining({ provider: 'openrouter', temperature: 0.9 }),
        }),
      );
    } finally {
      globalThis.BroadcastChannel = originalBc;
    }
  });

  it('waits for writes queued while an earlier write is in flight', async () => {
    const { saveSettings } = await import('../services/databaseService');
    const { store } = await import('./store');
    const { refreshSettings } = await import('./settingsPersistence');
    const { updateSettings } = await import('./slices/settingsSlice');

    const finish: (() => void)[] = [];
    const heldWrite: typeof saveSettings = (resolve) =>
      new Promise((done) => finish.push(() => done(resolve(undefined))));
    vi.mocked(saveSettings).mockImplementationOnce(heldWrite).mockImplementationOnce(heldWrite);

    store.dispatch(updateSettings({ appLanguage: 'de' }));
    await vi.waitFor(() => expect(finish).toHaveLength(1));
    store.dispatch(updateSettings({ developerMode: true }));
    let isRefreshed = false;
    const refreshed = refreshSettings().then(() => (isRefreshed = true));

    finish[0]();
    await vi.waitFor(() => expect(finish).toHaveLength(2));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(isRefreshed).toBe(false);
    finish[1]();
    await refreshed;

    expect(saveSettings).toHaveBeenCalledTimes(2);
    expect(store.getState().settings.data).toMatchObject({
      appLanguage: 'de',
      developerMode: true,
    });
  });
});

describe('knowledge base notices', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  const entry = (sourceType: string, articles: unknown[]) =>
    ({ id: `${sourceType}-${articles.length}`, sourceType, articles }) as never;

  it.each([
    ['a search with literature', entry('research', [{ pmid: '1' }]), true],
    ['a search without literature', entry('research', []), false],
    ['an author profile without publications', entry('author', []), true],
  ])(
    'after saving %s, success is announced only for new content',
    async (_name, saved, announced) => {
      const { store } = await import('./store');
      const { addKbEntry } = await import('./slices/knowledgeBaseSlice');

      store.dispatch(addKbEntry.fulfilled(saved, 'request', saved));
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(store.getState().ui.notification?.message).toBe(
        announced ? 'Knowledge Base updated.' : undefined,
      );
    },
  );

  it('announces in the chosen language', async () => {
    const { store } = await import('./store');
    const { addKbEntry } = await import('./slices/knowledgeBaseSlice');
    const { updateSettings } = await import('./slices/settingsSlice');
    const saved = entry('research', [{ pmid: '1' }]);

    store.dispatch(updateSettings({ appLanguage: 'de' }));
    store.dispatch(addKbEntry.fulfilled(saved, 'request', saved));

    await vi.waitFor(() =>
      expect(store.getState().ui.notification?.message).toBe('Wissensdatenbank aktualisiert.'),
    );
  });

  it('announces imported and deleted entries', async () => {
    const { store } = await import('./store');
    const { importKbEntries, deleteKbEntries } = await import('./slices/knowledgeBaseSlice');
    const imported = [entry('research', []), entry('research', [{ pmid: '1' }])];

    store.dispatch(importKbEntries.fulfilled(imported, 'request', imported));
    await vi.waitFor(() =>
      expect(store.getState().ui.notification?.message).toBe('Knowledge Base updated.'),
    );

    store.dispatch(deleteKbEntries.fulfilled(['research-1'], 'request', ['research-1']));
    await vi.waitFor(() =>
      expect(store.getState().ui.notification?.message).toBe(
        'Entries deleted from the Knowledge Base.',
      ),
    );
  });
});
