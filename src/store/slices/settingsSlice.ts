import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { GEMINI_DEFAULT_MODEL } from '../../services/providers/modelCatalog';
import { nextSettingsVersion, parseSettingsVersion } from '../../lib/settingsSync';
import type { Settings, CyberTheme } from '../../types';
import { CSV_EXPORT_COLUMNS } from '../../types';

/** Baseline settings (also used by tests and hydrate merge). */
export const defaultSettings: Settings = {
  theme: 'dark' as CyberTheme,
  appLanguage: 'en',
  appearance: {
    density: 'comfortable',
    fontFamily: 'Figtree',
    customColors: {
      enabled: false,
      primary: '#14b8a6',
      secondary: '#38bdf8',
      accent: '#2dd4bf',
    },
  },
  performance: {
    enableAnimations: true,
  },
  notifications: {
    position: 'bottom-right',
    duration: 5000,
  },
  ai: {
    provider: 'gemini',
    model: GEMINI_DEFAULT_MODEL,
    customPreamble: '',
    temperature: 0.2,
    aiLanguage: 'English',
    aiPersona: 'Neutral Scientist',
    researchAssistant: {
      autoFetchSimilar: true,
      autoFetchOnline: true,
      authorSearchLimit: 100,
    },
    enableTldr: true,
    ncbiApiKey: '',
    forceHeuristicMode: false,
    customBaseUrl: '',
    approvedEndpointOrigin: '',
  },
  defaults: {
    maxArticlesToScan: 50,
    topNToSynthesize: 5,
    autoSaveReports: true,
    defaultDateRange: '5',
    defaultSynthesisFocus: 'overview',
    defaultArticleTypes: ['Randomized Controlled Trial', 'Systematic Review'],
  },
  export: {
    pdf: {
      includeCoverPage: true,
      preparedFor: '',
      includeSynthesis: true,
      includeInsights: true,
      includeQueries: false,
      includeToc: true,
      includeHeader: true,
      includeFooter: true,
    },
    csv: {
      columns: [...CSV_EXPORT_COLUMNS],
      delimiter: ',',
    },
    citation: {
      includeAbstract: true,
      includeKeywords: true,
      includeTags: true,
      includePmcid: true,
    },
  },
  knowledgeBase: {
    defaultView: 'grid',
    articlesPerPage: 20,
    defaultSort: 'relevance',
  },
  hasCompletedOnboarding: false,
  developerMode: false,
};

/** True when Agent Debugger chrome should mount (Header toggle + AppLayout panel). */
export function isDeveloperToolsEnabled(
  settings: Pick<Settings, 'developerMode'> | null | undefined,
): boolean {
  return settings?.developerMode === true;
}

export interface VersionedSettings {
  settings: Settings;
  version: number;
}

/**
 * Returns true when an incoming snapshot from IndexedDB or another tab should
 * replace the current in-memory state. Unversioned snapshots (version === 0)
 * apply only while no local versioned edit has occurred yet (currentVersion === 0).
 */
export function shouldAdoptReceivedSettings(
  currentVersion: number,
  incomingVersion: number,
): boolean {
  return incomingVersion > currentVersion || (incomingVersion === 0 && currentVersion === 0);
}

function unwrapReceivedPayload(payload: Settings | VersionedSettings): VersionedSettings {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'settings' in payload &&
    'version' in payload &&
    typeof (payload as VersionedSettings).settings === 'object' &&
    (payload as VersionedSettings).settings !== null
  ) {
    return {
      settings: (payload as VersionedSettings).settings,
      version: parseSettingsVersion((payload as VersionedSettings).version),
    };
  }
  return { settings: payload as Settings, version: 0 };
}

const isMergeableObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function deepMergeSettings<T>(target: T, source: unknown): T {
  const output: Record<string, unknown> = { ...(target as Record<string, unknown>) };
  if (isMergeableObject(target) && isMergeableObject(source)) {
    for (const key of Object.keys(source)) {
      if (isMergeableObject(source[key]) && key in target) {
        output[key] = deepMergeSettings(target[key], source[key]);
      } else {
        output[key] = source[key];
      }
    }
  }
  return output as T;
}

interface SettingsState {
  data: Settings;
  version?: number;
  isLoading: boolean;
}

const initialState: SettingsState = {
  data: defaultSettings,
  version: 0,
  isLoading: true,
};

export const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    setSettings: (state, action: PayloadAction<Settings>) => {
      state.data = action.payload;
      state.version = nextSettingsVersion(state.version ?? 0);
      state.isLoading = false;
    },
    /** Applies settings loaded from IndexedDB or another tab only if strictly newer. */
    receiveSettings: (state, action: PayloadAction<Settings | VersionedSettings>) => {
      const { settings, version } = unwrapReceivedPayload(action.payload);
      if (shouldAdoptReceivedSettings(state.version ?? 0, version)) {
        state.data = settings;
        state.version = version;
      }
      state.isLoading = false;
    },
    updateSettings: (state, action: PayloadAction<Partial<Settings>>) => {
      state.data = deepMergeSettings(state.data, action.payload);
      state.version = nextSettingsVersion(state.version ?? 0);
    },
    resetSettings: (state) => {
      state.data = defaultSettings;
      state.version = nextSettingsVersion(state.version ?? 0);
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
  },
});

export const { setSettings, receiveSettings, updateSettings, resetSettings, setLoading } =
  settingsSlice.actions;
export default settingsSlice.reducer;
