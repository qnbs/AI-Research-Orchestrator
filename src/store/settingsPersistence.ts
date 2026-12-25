import type { Dispatch, Middleware, MiddlewareAPI, UnknownAction } from '@reduxjs/toolkit';
import type { Settings } from '../types';
import { getSettings, saveSettings } from '../services/databaseService';
import { safeLogError } from '../lib/safeLog';
import { isPlainObject, mergeSettings, valuesEqual } from '../lib/settingsMerge';
import { normalizeStoredSettings } from '../lib/settingsNormalization';
import { notifySettingsUpdated } from '../lib/settingsSync';
import {
  defaultSettings,
  receiveSettings,
  resetSettings,
  setSettings,
  updateSettings,
} from './slices/settingsSlice';
import { setSettingsSaveFailed } from './slices/uiSlice';

/**
 * Keeps Redux and the stored settings in step, also with other open tabs.
 *
 * All reads and writes of this tab run one after the other in `queue`. Each write
 * reads the stored row and merges it in the same database transaction, so a tab
 * never writes back values that another tab has changed in the meantime.
 */
interface PersistedSettingsState {
  settings: { data: Settings };
  ui: { settingsSaveFailed: boolean };
}

type StoreApi = MiddlewareAPI<Dispatch<UnknownAction>, PersistedSettingsState>;

let storeApi: StoreApi | null = null;
let queue: Promise<void> = Promise.resolve();
/** The stored settings this tab knows; local edits are the difference to them. */
let base: Settings = defaultSettings;
let writeQueued = false;
let replaceStored = false;

function enqueue(task: () => Promise<void>): Promise<void> {
  queue = queue.then(task);
  return queue;
}

/** Takes over `stored`, but keeps what changed here since `since`. */
function adopt(api: StoreApi, since: Settings, stored: Settings): void {
  base = stored;
  const current = api.getState().settings.data;
  const next = mergeSettings(since, stored, current);
  if (!valuesEqual(next, current)) api.dispatch(receiveSettings(next));
}

function reportSaveFailed(api: StoreApi, failed: boolean): void {
  if (api.getState().ui.settingsSaveFailed !== failed) api.dispatch(setSettingsSaveFailed(failed));
}

async function writeSettings(api: StoreApi): Promise<void> {
  const local = api.getState().settings.data;
  const replace = replaceStored;
  writeQueued = false;
  replaceStored = false;
  try {
    const saved = await saveSettings((stored) =>
      replace || !isPlainObject(stored)
        ? local
        : mergeSettings(base, normalizeStoredSettings(stored).settings, local),
    );
    adopt(api, local, saved);
    reportSaveFailed(api, false);
    notifySettingsUpdated();
  } catch (error) {
    // `base` stays as it was, so the next write still contains these edits.
    replaceStored = replaceStored || replace;
    safeLogError('Failed to persist settings:', error);
    reportSaveFailed(api, true);
  }
}

function queueWrite(api: StoreApi): void {
  if (writeQueued) return;
  writeQueued = true;
  void enqueue(() => writeSettings(api));
}

/** Writes the current settings once more, for example after a stored value was migrated. */
export function rewriteStoredSettings(): void {
  if (storeApi) queueWrite(storeApi);
}

/**
 * Adopts the stored settings after all queued writes. Local edits that are not
 * stored yet stay. Never rejects: without readable storage the settings in memory apply.
 *
 * @param beforeAdopt runs before anything can overwrite the stored row
 * @returns the stored row, or null if there is none or it cannot be read
 */
export async function refreshSettings(
  beforeAdopt?: (stored: Settings) => Promise<void>,
): Promise<Settings | null> {
  let result: Settings | null = null;
  await enqueue(async () => {
    try {
      const stored = await getSettings();
      if (!isPlainObject(stored) || !storeApi) return;
      await beforeAdopt?.(stored);
      adopt(storeApi, base, normalizeStoredSettings(stored).settings);
      result = stored;
    } catch (error) {
      safeLogError('Failed to load settings from IndexedDB', error);
    }
  });
  return result;
}

const isLocalEdit = (action: unknown): boolean =>
  updateSettings.match(action) || setSettings.match(action) || resetSettings.match(action);

export const persistenceMiddleware: Middleware<object, PersistedSettingsState> = (api) => {
  storeApi = api;
  queue = Promise.resolve();
  base = defaultSettings;
  writeQueued = false;
  replaceStored = false;
  return (next) => (action) => {
    const result = next(action);
    if (resetSettings.match(action)) replaceStored = true;
    if (isLocalEdit(action)) queueWrite(api);
    return result;
  };
};
