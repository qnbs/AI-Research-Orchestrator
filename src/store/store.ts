import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import type { CyberTheme, KnowledgeBaseEntry } from '../types';
import settingsReducer, {
  receiveSettings,
  setSettings,
  updateSettings,
} from './slices/settingsSlice';
import uiReducer, { setNotification } from './slices/uiSlice';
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
import { persistenceMiddleware } from './settingsPersistence';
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
