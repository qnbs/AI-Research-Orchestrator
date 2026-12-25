import { useEffect, useCallback, useMemo } from 'react';
import { useStore } from 'react-redux';
import type { AppLanguage, CyberTheme, Settings } from '../types';
import { useAppSelector, useAppDispatch } from '../store/hooks';
import { flushPendingSettingsSave, hasPendingSettingsSave, type RootState } from '../store/store';
import {
  defaultSettings,
  receiveSettings,
  setSettings,
  shouldAdoptReceivedSettings,
  updateSettings as updateSettingsAction,
  resetSettings as resetSettingsAction,
  setLoading,
  type VersionedSettings,
} from '../store/slices/settingsSlice';
import { setNotification } from '../store/slices/uiSlice';
import {
  getSettings as getSettingsFromDb,
  saveSettings as saveSettingsToDb,
} from '../services/databaseService';
import { saveNcbiApiKey } from '../services/apiKeyService';
import type { AIProviderSelection } from '../services/providers/types';
import { getProviderMeta } from '../services/providers/provider';
import {
  isStoredModelValidForProvider,
  successorForStoredModel,
} from '../lib/settingsModelValidation';
import {
  nextSettingsVersion,
  notifySettingsUpdated,
  parseSettingsVersion,
  subscribeToSettingsUpdates,
} from '../lib/settingsSync';
import { translateSync } from '../i18n/translate';
import { safeLogError } from '../lib/safeLog';
import { clampScanDefaults } from '../lib/scanLimits';

const VALID_PROVIDERS: AIProviderSelection[] = [
  'gemini',
  'openai',
  'anthropic',
  'openrouter',
  'ollama',
  'heuristic',
];

const VALID_THEMES: CyberTheme[] = ['dark', 'light', 'matrix'];
const VALID_LANGUAGES: AppLanguage[] = ['en', 'de'];

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isValidProvider(value: unknown): value is AIProviderSelection {
  return typeof value === 'string' && VALID_PROVIDERS.includes(value as AIProviderSelection);
}

function isValidTheme(value: unknown): value is CyberTheme {
  return typeof value === 'string' && VALID_THEMES.includes(value as CyberTheme);
}

function isValidAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && VALID_LANGUAGES.includes(value as AppLanguage);
}

function mergeSection<T extends object>(baselineSection: T, candidate: unknown): T {
  if (!isPlainObject(candidate)) return baselineSection;
  return { ...baselineSection, ...(candidate as Partial<T>) };
}

export interface UseSettingsValue {
  settings: Settings;
  updateSettings: (newSettings: Partial<Settings> | ((prevState: Settings) => Settings)) => void;
  resetSettings: () => void;
  isSettingsLoading: boolean;
}

function mergeAiSettings(storedAiCandidate: unknown, baselineAi: Settings['ai']): Settings['ai'] {
  const storedAi = isPlainObject(storedAiCandidate)
    ? (storedAiCandidate as Partial<Settings['ai']>)
    : undefined;
  const effectiveProvider = isValidProvider(storedAi?.provider)
    ? storedAi.provider
    : (baselineAi.provider ?? 'gemini');
  const providerMeta = getProviderMeta(effectiveProvider);
  const storedModel = typeof storedAi?.model === 'string' ? storedAi.model : undefined;
  const isModelValid = isStoredModelValidForProvider(effectiveProvider, storedModel);
  const model = isModelValid ? storedModel!.trim() : providerMeta.defaultModel;

  return {
    ...baselineAi,
    ...(storedAi ?? {}),
    provider: effectiveProvider,
    model,
    ncbiApiKey: '',
    researchAssistant: mergeSection(baselineAi.researchAssistant, storedAi?.researchAssistant),
  };
}

function mergeExportSettings(
  storedExportCandidate: unknown,
  baselineExport: Settings['export'],
): Settings['export'] {
  const storedExport = isPlainObject(storedExportCandidate) ? storedExportCandidate : {};
  return {
    pdf: mergeSection(baselineExport.pdf, storedExport.pdf),
    csv: mergeSection(baselineExport.csv, storedExport.csv),
    citation: mergeSection(baselineExport.citation, storedExport.citation),
  };
}

function mergeAppearanceSettings(
  storedAppearanceCandidate: unknown,
  baselineAppearance: Settings['appearance'],
): Settings['appearance'] {
  const storedAppearance = isPlainObject(storedAppearanceCandidate)
    ? storedAppearanceCandidate
    : {};
  return {
    ...mergeSection(baselineAppearance, storedAppearance),
    customColors: mergeSection(baselineAppearance.customColors, storedAppearance.customColors),
  };
}

function mergeSettingsWithDefaults(
  storedSettings: Partial<Settings>,
  baseline: Settings,
): Settings {
  const record = isPlainObject(storedSettings) ? storedSettings : {};
  return {
    theme: isValidTheme(record.theme) ? record.theme : baseline.theme,
    appLanguage: isValidAppLanguage(record.appLanguage) ? record.appLanguage : baseline.appLanguage,
    appearance: mergeAppearanceSettings(record.appearance, baseline.appearance),
    performance: mergeSection(baseline.performance, record.performance),
    notifications: mergeSection(baseline.notifications, record.notifications),
    ai: mergeAiSettings(record.ai, baseline.ai),
    defaults: mergeSection(baseline.defaults, record.defaults),
    export: mergeExportSettings(record.export, baseline.export),
    knowledgeBase: mergeSection(baseline.knowledgeBase, record.knowledgeBase),
    hasCompletedOnboarding:
      typeof record.hasCompletedOnboarding === 'boolean'
        ? record.hasCompletedOnboarding
        : baseline.hasCompletedOnboarding,
    developerMode:
      typeof record.developerMode === 'boolean' ? record.developerMode : baseline.developerMode,
  };
}

export function normalizeStoredSettings(
  storedSettings: Partial<Settings>,
  baseline: Settings = defaultSettings,
): { settings: Settings; retiredModel?: { old: string; next: string } } {
  const merged = mergeSettingsWithDefaults(storedSettings, baseline);
  const successor = successorForStoredModel(merged.ai);
  const settings: Settings = {
    ...merged,
    ai: successor ? { ...merged.ai, model: successor } : merged.ai,
    // A value stored before the limits were enforced would stay "not applied" for good.
    defaults: clampScanDefaults(merged.defaults),
  };
  return successor
    ? { settings, retiredModel: { old: merged.ai.model, next: successor } }
    : { settings };
}

/**
 * Reads the latest persisted settings and their version from IndexedDB after all
 * queued local saves settle. Callers pass the result to `receiveSettings`, which
 * adopts it only when its version is newer than the current Redux state.
 */
export async function loadLatestPersistedSettings(): Promise<VersionedSettings | null> {
  if (hasPendingSettingsSave()) {
    await flushPendingSettingsSave();
  }
  if (typeof getSettingsFromDb !== 'function') {
    return null;
  }
  try {
    const stored = await getSettingsFromDb();
    if (!isPlainObject(stored)) {
      return null;
    }
    const version = parseSettingsVersion(stored.settingsVersion);
    const { settings } = normalizeStoredSettings(stored as Partial<Settings>, defaultSettings);
    return { settings, version };
  } catch (error) {
    safeLogError('Failed to refresh settings from IndexedDB', error);
    return null;
  }
}

async function applyHydratedSettings(
  storedRecord: Record<string, unknown>,
  dispatch: ReturnType<typeof useAppDispatch>,
  getCurrentVersion: () => number,
  isStale: () => boolean,
): Promise<void> {
  const storedVersion = parseSettingsVersion(storedRecord.settingsVersion);
  const rawAi = isPlainObject(storedRecord.ai) ? storedRecord.ai : undefined;
  const legacyNcbiApiKey = typeof rawAi?.ncbiApiKey === 'string' ? rawAi.ncbiApiKey.trim() : '';
  if (legacyNcbiApiKey) {
    await saveNcbiApiKey(legacyNcbiApiKey);
  }
  const { settings: mergedSettings, retiredModel } = normalizeStoredSettings(
    storedRecord as Partial<Settings>,
    defaultSettings,
  );
  if (isStale() || !shouldAdoptReceivedSettings(getCurrentVersion(), storedVersion)) {
    return;
  }
  const needsRewrite = Boolean(legacyNcbiApiKey || retiredModel);
  const appliedVersion = needsRewrite
    ? nextSettingsVersion(Math.max(storedVersion, getCurrentVersion()))
    : storedVersion;
  dispatch(receiveSettings({ settings: mergedSettings, version: appliedVersion }));
  if (retiredModel) {
    dispatch(
      setNotification({
        id: Date.now(),
        message: translateSync('settings.ai.model_replaced', {
          old: retiredModel.old,
          new: retiredModel.next,
        }),
        type: 'success',
      }),
    );
  }
  if (needsRewrite) {
    await saveSettingsToDb(mergedSettings, appliedVersion);
    notifySettingsUpdated(appliedVersion);
  }
}

/** Loads persisted settings into Redux on mount and adopts newer updates saved in other tabs. */
export function SettingsHydrator(): null {
  const dispatch = useAppDispatch();
  const providerStore = useStore<RootState>();

  useEffect(() => {
    let cancelled = false;
    let latestSyncId = 0;
    const isStale = (syncId: number) => cancelled || syncId !== latestSyncId;

    const hydrateInitial = async () => {
      const syncId = ++latestSyncId;
      dispatch(setLoading(true));
      try {
        const storedSettings = await getSettingsFromDb();
        if (!isPlainObject(storedSettings) || isStale(syncId)) return;
        await applyHydratedSettings(
          storedSettings,
          dispatch,
          () => providerStore.getState().settings.version ?? 0,
          () => isStale(syncId),
        );
      } catch (error) {
        safeLogError('Failed to load settings from IndexedDB', error);
      } finally {
        if (!cancelled) dispatch(setLoading(false));
      }
    };

    const syncFromOtherTab = async () => {
      const syncId = ++latestSyncId;
      const latest = await loadLatestPersistedSettings();
      if (!latest || isStale(syncId)) return;
      dispatch(receiveSettings(latest));
    };

    void hydrateInitial();
    const unsubscribe = subscribeToSettingsUpdates(() => {
      void syncFromOtherTab();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [dispatch, providerStore]);

  return null;
}

export function useSettings(): UseSettingsValue {
  const dispatch = useAppDispatch();
  const providerStore = useStore<RootState>();
  const { data: settings, isLoading } = useAppSelector((state) => state.settings);

  const updateSettings = useCallback(
    (newSettings: Partial<Settings> | ((prevState: Settings) => Settings)) => {
      if (typeof newSettings === 'function') {
        const payload = newSettings(providerStore.getState().settings.data);
        dispatch(setSettings(payload));
      } else {
        dispatch(updateSettingsAction(newSettings));
      }
    },
    [dispatch, providerStore],
  );

  const resetSettings = useCallback(() => {
    dispatch(resetSettingsAction());
  }, [dispatch]);

  return useMemo(
    () => ({
      settings,
      updateSettings,
      resetSettings,
      isSettingsLoading: isLoading,
    }),
    [settings, updateSettings, resetSettings, isLoading],
  );
}
