import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import type { Dispatch, Middleware, MiddlewareAPI, UnknownAction } from '@reduxjs/toolkit';
import type { CyberTheme, KnowledgeBaseEntry, Settings } from '../types';
import settingsReducer, {
  receiveSettings,
  setSettings,
  updateSettings,
} from './slices/settingsSlice';
import uiReducer, { setNotification, setSettingsSaveFailed } from './slices/uiSlice';
import knowledgeBaseReducer, {
  addKbEntry,
  importKbEntries,
  deleteKbEntries,
} from './slices/knowledgeBaseSlice';
import agentDebugReducer from './slices/agentDebugSlice';
import collectionsReducer from './slices/collectionsSlice';
import themeReducer, { setTheme, syncTheme, cycleTheme } from './slices/themeSlice';
import { researchApi } from './slices/apiSlice';
import { geminiApi } from './slices/geminiApiSlice';
import { saveSettings } from '../services/databaseService';
import { safeLogError } from '../lib/safeLog';
import { notifySettingsUpdated } from '../lib/settingsSync';
import { translateSync } from '../i18n/translate';

// --- Listener Middleware ---
// Reacts to actions to trigger side effects (logging, notifications, etc.)
const listenerMiddleware = createListenerMiddleware();

/** A search without literature is kept in the history, but adds nothing to the Knowledge Base. */
const addsKnowledge = (entry: KnowledgeBaseEntry): boolean =>
  entry.sourceType !== 'research' || entry.articles.length > 0;

listenerMiddleware.startListening({
  matcher: isAnyOf(addKbEntry.fulfilled, importKbEntries.fulfilled),
  effect: (action, listenerApi) => {
    let entries: KnowledgeBaseEntry[] = [];
    if (addKbEntry.fulfilled.match(action)) entries = [action.payload];
    else if (importKbEntries.fulfilled.match(action)) entries = action.payload;
    if (!entries.some(addsKnowledge)) return;
    listenerApi.dispatch(
      setNotification({
        id: Date.now(),
        message: translateSync('settings.kb.notification.updated'),
        type: 'success',
      }),
    );
  },
});

listenerMiddleware.startListening({
  actionCreator: deleteKbEntries.fulfilled,
  effect: (_action, listenerApi) => {
    listenerApi.dispatch(
      setNotification({
        id: Date.now(),
        message: translateSync('settings.kb.notification.deleted'),
        type: 'success',
      }),
    );
  },
});

function applyThemeClass(theme: CyberTheme): void {
  if (typeof document !== 'undefined') {
    const cls = document.documentElement.classList;
    cls.remove('dark', 'light', 'matrix');
    cls.add(theme);
  }
}

// ── Theme sync: DB / cross-tab load → themeSlice ──────────────────────────────
// Read the post-reducer settings state so a rejected stale receiveSettings
// snapshot can never revert themeSlice or the document class.
listenerMiddleware.startListening({
  matcher: isAnyOf(setSettings, receiveSettings),
  effect: (_action, listenerApi) => {
    const state = listenerApi.getState() as {
      settings: { data: Settings };
      theme: { current: CyberTheme };
    };
    const effectiveTheme = state.settings.data.theme;
    if (state.theme.current !== effectiveTheme) {
      listenerApi.dispatch(syncTheme(effectiveTheme));
    }
    applyThemeClass(effectiveTheme);
  },
});

// ── Theme sync: themeSlice → settingsSlice (for persistence) ─────────────────
// When the header (or any component) dispatches setTheme/cycleTheme, mirror
// the change into settingsSlice so the persistenceMiddleware saves it to DB.
listenerMiddleware.startListening({
  matcher: isAnyOf(setTheme, cycleTheme),
  effect: (_action, listenerApi) => {
    const state = listenerApi.getState() as { theme: { current: CyberTheme } };
    listenerApi.dispatch(updateSettings({ theme: state.theme.current }));
    applyThemeClass(state.theme.current);
  },
});

// --- Persistence Middleware ---
interface PersistedSettingsState {
  settings: { data: Settings; version?: number };
  ui: { settingsSaveFailed: boolean };
}

type SettingsStoreApi = MiddlewareAPI<Dispatch<UnknownAction>, PersistedSettingsState>;

const isSettingsAction = (action: unknown): action is UnknownAction =>
  typeof action === 'object' &&
  action !== null &&
  'type' in action &&
  typeof (action as UnknownAction).type === 'string';

const NON_PERSISTED_SETTINGS_ACTIONS = new Set(['settings/setLoading', 'settings/receiveSettings']);

let inFlightSettingsSaves = 0;
let pendingSettingsSave: Promise<void> = Promise.resolve();

export const hasPendingSettingsSave = (): boolean => inFlightSettingsSaves > 0;

/** Waits until all local settings writes — including ones queued during the wait — settle. */
export async function flushPendingSettingsSave(): Promise<void> {
  while (inFlightSettingsSaves > 0) {
    await pendingSettingsSave;
  }
}

function syncSaveFailedFlag(storeApi: SettingsStoreApi, failed: boolean): void {
  if (storeApi.getState().ui.settingsSaveFailed !== failed) {
    storeApi.dispatch(setSettingsSaveFailed(failed));
  }
}

function handleAdoptedReceivedSettings(storeApi: SettingsStoreApi, prevVersion: number): void {
  if ((storeApi.getState().settings.version ?? 0) !== prevVersion) {
    syncSaveFailedFlag(storeApi, false);
  }
}

function settleSettingsWriteSuccess(storeApi: SettingsStoreApi, writeVersion: number): void {
  if ((storeApi.getState().settings.version ?? 0) === writeVersion) {
    syncSaveFailedFlag(storeApi, false);
  }
  notifySettingsUpdated(writeVersion);
}

function settleSettingsWriteFailure(
  storeApi: SettingsStoreApi,
  writeVersion: number,
  err: unknown,
): void {
  safeLogError('Failed to persist settings:', err);
  if ((storeApi.getState().settings.version ?? 0) === writeVersion) {
    syncSaveFailedFlag(storeApi, true);
  }
}

function enqueueSettingsWrite(
  storeApi: SettingsStoreApi,
  snapshot: Settings,
  writeVersion: number,
): void {
  inFlightSettingsSaves += 1;
  const writePromise = saveSettings(snapshot, writeVersion)
    .then(
      () => settleSettingsWriteSuccess(storeApi, writeVersion),
      (err: unknown) => settleSettingsWriteFailure(storeApi, writeVersion, err),
    )
    .finally(() => {
      inFlightSettingsSaves = Math.max(0, inFlightSettingsSaves - 1);
    });
  pendingSettingsSave = pendingSettingsSave.then(() => writePromise);
}

const persistenceMiddleware: Middleware<object, PersistedSettingsState> =
  (storeApi) => (next) => (action) => {
    const prevVersion = storeApi.getState().settings.version ?? 0;
    const result = next(action);
    if (!isSettingsAction(action) || !action.type.startsWith('settings/')) {
      return result;
    }
    if (action.type === 'settings/receiveSettings') {
      handleAdoptedReceivedSettings(storeApi, prevVersion);
      return result;
    }
    if (!NON_PERSISTED_SETTINGS_ACTIONS.has(action.type)) {
      const { data, version = 0 } = storeApi.getState().settings;
      enqueueSettingsWrite(storeApi, data, version);
    }
    return result;
  };

export const store = configureStore({
  reducer: {
    settings: settingsReducer,
    ui: uiReducer,
    knowledgeBase: knowledgeBaseReducer,
    agentDebug: agentDebugReducer,
    collections: collectionsReducer,
    theme: themeReducer,
    [researchApi.reducerPath]: researchApi.reducer,
    [geminiApi.reducerPath]: geminiApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware()
      .prepend(listenerMiddleware.middleware)
      .concat(persistenceMiddleware)
      .concat(researchApi.middleware)
      .concat(geminiApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
