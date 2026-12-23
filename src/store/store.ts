import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import type { Middleware, UnknownAction } from '@reduxjs/toolkit';
import type { KnowledgeBaseEntry, Settings } from '../types';
import settingsReducer, { setSettings, updateSettings } from './slices/settingsSlice';
import uiReducer, { setNotification, setSettingsSaveFailed } from './slices/uiSlice';
import knowledgeBaseReducer, {
  addKbEntry,
  importKbEntries,
  deleteKbEntries,
} from './slices/knowledgeBaseSlice';
import agentDebugReducer from './slices/agentDebugSlice';
import collectionsReducer from './slices/collectionsSlice';
import themeReducer, { setTheme, cycleTheme } from './slices/themeSlice';
import { researchApi } from './slices/apiSlice';
import { geminiApi } from './slices/geminiApiSlice';
import { saveSettings } from '../services/databaseService';
import { safeLogError } from '../lib/safeLog';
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

// ── Theme sync: DB load → themeSlice ──────────────────────────────────────────
// When settings are restored from IndexedDB, prime themeSlice so Redux
// is the single source of truth for the current theme.
listenerMiddleware.startListening({
  actionCreator: setSettings,
  effect: (action, listenerApi) => {
    listenerApi.dispatch(setTheme(action.payload.theme));
  },
});

// ── Theme sync: themeSlice → settingsSlice (for persistence) ─────────────────
// When the header (or any component) dispatches setTheme/cycleTheme, mirror
// the change into settingsSlice so the persistenceMiddleware saves it to DB.
listenerMiddleware.startListening({
  matcher: isAnyOf(setTheme, cycleTheme),
  effect: (action, listenerApi) => {
    const state = listenerApi.getState() as { theme: { current: import('../types').CyberTheme } };
    listenerApi.dispatch(updateSettings({ theme: state.theme.current }));
    // Apply theme class to document immediately (no React re-render needed)
    if (typeof document !== 'undefined') {
      const cls = document.documentElement.classList;
      cls.remove('dark', 'light', 'matrix');
      cls.add(state.theme.current);
    }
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

const persistenceMiddleware: Middleware<object, PersistedSettingsState> =
  (store) => (next) => (action) => {
    const result = next(action);
    // Exclude setLoading: it's dispatched before IndexedDB hydration completes (still
    // holding default state), so persisting on it clobbers the real saved row with
    // defaults right before the hydration read reads it back — silently resetting
    // every persisted setting (including hasCompletedOnboarding) on every app boot.
    if (
      isSettingsAction(action) &&
      action.type.startsWith('settings/') &&
      action.type !== 'settings/setLoading'
    ) {
      const state = store.getState();
      const report = (failed: boolean) => {
        if (store.getState().ui.settingsSaveFailed !== failed) {
          store.dispatch(setSettingsSaveFailed(failed));
        }
      };
      saveSettings(state.settings.data).then(
        () => report(false),
        (err: unknown) => {
          safeLogError('Failed to persist settings:', err);
          report(true);
        },
      );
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
