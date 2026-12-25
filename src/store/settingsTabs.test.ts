import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Two module graphs share one IndexedDB, like two open tabs. BroadcastChannel is
 * switched off, so each tab acts before it hears from the other one.
 */
async function openTab() {
  vi.resetModules();
  const { store } = await import('./store');
  const actions = await import('./slices/settingsSlice');
  const database = await import('../services/databaseService');
  const { refreshSettings } = await import('./settingsPersistence');
  return { store, ...actions, database, refreshSettings };
}

type Tab = Awaited<ReturnType<typeof openTab>>;

const storedRow = (tab: Tab) => tab.database.db.settings.get('appSettings');

const settingsOf = (tab: Tab) => tab.store.getState().settings.data;

/** The next write fails once, like a full disk. */
const failNextWrite = (tab: Tab) =>
  vi.spyOn(tab.database.db.settings, 'put').mockImplementationOnce(() => {
    throw new DOMException('quota', 'QuotaExceededError');
  });

async function openTwoTabs(): Promise<[Tab, Tab]> {
  const first = await openTab();
  const second = await openTab();
  await first.database.db.settings.clear();
  return [first, second];
}

describe('two tabs that have not heard from each other', () => {
  beforeEach(() => {
    vi.stubGlobal('BroadcastChannel', undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the setting of the first tab when the second tab saves another one', async () => {
    const [first, second] = await openTwoTabs();

    first.store.dispatch(first.updateSettings({ appLanguage: 'de' }));
    await vi.waitFor(async () =>
      expect(await storedRow(first)).toMatchObject({ appLanguage: 'de' }),
    );
    second.store.dispatch(second.updateSettings({ theme: 'matrix' }));
    await vi.waitFor(async () => expect(await storedRow(first)).toMatchObject({ theme: 'matrix' }));

    expect(await storedRow(first)).toMatchObject({ appLanguage: 'de', theme: 'matrix' });
  });

  it('keeps an edit whose save failed when the other tab saves afterwards', async () => {
    const [first, second] = await openTwoTabs();
    failNextWrite(first);
    first.store.dispatch(first.updateSettings({ appLanguage: 'de' }));
    await vi.waitFor(() => expect(first.store.getState().ui.settingsSaveFailed).toBe(true));

    second.store.dispatch(second.updateSettings({ theme: 'light' }));
    await vi.waitFor(async () => expect(await storedRow(first)).toMatchObject({ theme: 'light' }));
    await first.refreshSettings();
    expect(settingsOf(first)).toMatchObject({ appLanguage: 'de', theme: 'light' });
    // Still not stored, so the notice stays.
    expect(first.store.getState().ui.settingsSaveFailed).toBe(true);

    first.store.dispatch(first.updateSettings({ developerMode: true }));
    await vi.waitFor(() => expect(first.store.getState().ui.settingsSaveFailed).toBe(false));
    expect(await storedRow(first)).toMatchObject({
      appLanguage: 'de',
      theme: 'light',
      developerMode: true,
    });
  });

  it('keeps edits made while settings are being read or written', async () => {
    const [first, second] = await openTwoTabs();
    second.store.dispatch(second.updateSettings({ theme: 'light' }));
    await vi.waitFor(async () => expect(await storedRow(first)).toMatchObject({ theme: 'light' }));

    const reading = first.refreshSettings();
    first.store.dispatch(first.updateSettings({ appLanguage: 'de' }));
    await reading;
    first.store.dispatch(first.updateSettings({ developerMode: true }));
    await first.refreshSettings();

    const expected = { theme: 'light', appLanguage: 'de', developerMode: true };
    expect(settingsOf(first)).toMatchObject(expected);
    expect(await storedRow(first)).toMatchObject(expected);
  });

  it('replaces everything on reset, also after the first attempt failed', async () => {
    const [first, second] = await openTwoTabs();
    second.store.dispatch(second.updateSettings({ appLanguage: 'de', developerMode: true }));
    await vi.waitFor(async () => expect(await storedRow(first)).toBeDefined());

    failNextWrite(first);
    first.store.dispatch(first.resetSettings());
    await vi.waitFor(() => expect(first.store.getState().ui.settingsSaveFailed).toBe(true));
    first.store.dispatch(first.resetSettings());
    await first.refreshSettings();

    expect(await storedRow(first)).toMatchObject({ appLanguage: 'en', developerMode: false });
    expect(settingsOf(first)).toEqual(first.defaultSettings);
  });

  it('replaces damaged stored values and keeps the readable ones', async () => {
    const [first] = await openTwoTabs();
    await first.database.db.settings.put({
      id: 'appSettings',
      theme: 'neon',
      appLanguage: 'de',
      ai: 'broken',
      export: null,
    } as never);

    await first.refreshSettings();
    expect(settingsOf(first)).toMatchObject({
      theme: 'dark',
      appLanguage: 'de',
      ai: first.defaultSettings.ai,
      export: first.defaultSettings.export,
    });
  });

  it('keeps the settings in memory when the database cannot be read', async () => {
    const [first] = await openTwoTabs();
    vi.spyOn(first.database.db.settings, 'get').mockRejectedValueOnce(new Error('blocked'));
    await expect(first.refreshSettings()).resolves.toBeNull();
    expect(settingsOf(first)).toEqual(first.defaultSettings);
  });
});
