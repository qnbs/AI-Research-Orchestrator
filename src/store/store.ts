import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import type { Middleware, UnknownAction } from '@reduxjs/toolkit';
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
  effect: (action, listenerApi) => {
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
// Keep themeSlice and document class in sync without triggering a write-back
// loop through setTheme → updateSettings → persistenceMiddleware.
listenerMiddleware.startListening({
  matcher: isAnyOf(setSettings, receiveSettings),
  effect: (action, listenerApi) => {
    if (!setSettings.match(action) && !receiveSettings.match(action)) return;
    listenerApi.dispatch(syncTheme(action.payload.theme));
    applyThemeClass(action.payload.theme);
  },
});

// ── Theme sync: themeSlice → settingsSlice (for persistence) ─────────────────
// When the header (or any component) dispatches setTheme/cycleTheme, mirror
// the change into settingsSlice so the persistenceMiddleware saves it to DB.
listenerMiddleware.startListening({
  matcher: isAnyOf(setTheme, cycleTheme),
  effect: (action, listenerApi) => {
    const state = listenerApi.getState() as { theme: { current: CyberTheme } };
    listenerApi.dispatch(updateSettings({ theme: state.theme.current }));
    // Apply theme class to document immediately (no React re-render needed)
    applyThemeClass(state.theme.current);
  },
});

// --- Persistence Middleware ---
// Manually handling settings persistence to IndexedDB on change
interface PersistedSettingsState {
  settings: { data: Settings };
  ui: { settingsSaveFailed: boolean };
}

const isSettingsAction = (action: unknown): action is UnknownAction =>
  typeof action === 'object' &&
  action !== null &&
  'type' in action &&
  typeof (action as UnknownAction).type === 'string';

const NON_PERSISTED_SETTINGS_ACTIONS = new Set(['settings/setLoading', 'settings/receiveSettings']);

let inFlightSettingsSaves = 0;
let pendingSettingsSave: Promise<void> = Promise.resolve();
let lastSettingsSaveFailed = false;
let localSettingsRevision = 0;
let lastSyncedSettings: Settings | null = null;

export const hasPendingSettingsSave = (): boolean => inFlightSettingsSaves > 0;
export const isLastSettingsSaveFailed = (): boolean => lastSettingsSaveFailed;
export const getLocalSettingsRevision = (): number => localSettingsRevision;
export const getLastSyncedSettings = (): Settings | null => lastSyncedSettings;
export const setLastSyncedSettings = (snapshot: Settings | null): void => {
  lastSyncedSettings = snapshot;
};

/** Waits until all local settings writes — including ones queued during the wait — settle. */
export async function flushPendingSettingsSave(): Promise<void> {
  while (inFlightSettingsSaves > 0) {
    await pendingSettingsSave;
  }
}

const persistenceMiddleware: Middleware<object, PersistedSettingsState> =
  (store) => (next) => (action) => {
    const isPersistedWrite =
      isSettingsAction(action) &&
      action.type.startsWith('settings/') &&
      !NON_PERSISTED_SETTINGS_ACTIONS.has(action.type);
    if (isPersistedWrite && !lastSettingsSaveFailed && lastSyncedSettings === null) {
      lastSyncedSettings = store.getState().settings.data;
    }
    const result = next(action);
    if (isSettingsAction(action) && action.type === 'settings/receiveSettings') {
      if (!lastSettingsSaveFailed) {
        lastSyncedSettings = store.getState().settings.data;
      }
      return result;
    }
    // Exclude setLoading (pre-hydration defaults) and receiveSettings (already loaded
    // from IndexedDB or another tab, so writing back would loop across tabs).
    if (isPersistedWrite) {
      localSettingsRevision += 1;
      const snapshot = store.getState().settings.data;
      const report = (failed: boolean) => {
        lastSettingsSaveFailed = failed;
        if (store.getState().ui.settingsSaveFailed !== failed) {
          store.dispatch(setSettingsSaveFailed(failed));
        }
      };
      inFlightSettingsSaves += 1;
      const writePromise = saveSettings(snapshot)
        .then(
          () => {
            lastSyncedSettings = snapshot;
            report(false);
            notifySettingsUpdated();
          },
          (err: unknown) => {
            safeLogError('Failed to persist settings:', err);
            report(true);
          },
        )
        .finally(() => {
          inFlightSettingsSaves = Math.max(0, inFlightSettingsSaves - 1);
        });
      pendingSettingsSave = pendingSettingsSave.then(() => writePromise);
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

// Infer the `RootState` and `AppDispatch` types from the store itself
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
