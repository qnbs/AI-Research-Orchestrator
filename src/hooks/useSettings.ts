import { useEffect, useCallback, useMemo } from 'react';
import { useStore } from 'react-redux';
import type { Settings } from '../types';
import { useAppSelector, useAppDispatch } from '../store/hooks';
import {
  flushPendingSettingsSave,
  hasPendingSettingsSave,
  isLastSettingsSaveFailed,
  type RootState,
} from '../store/store';
import {
  defaultSettings,
  receiveSettings,
  setSettings,
  updateSettings as updateSettingsAction,
  resetSettings as resetSettingsAction,
  setLoading,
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
import { notifySettingsUpdated, subscribeToSettingsUpdates } from '../lib/settingsSync';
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

function isValidProvider(value: unknown): value is AIProviderSelection {
  return typeof value === 'string' && VALID_PROVIDERS.includes(value as AIProviderSelection);
}

export interface UseSettingsValue {
  settings: Settings;
  updateSettings: (newSettings: Partial<Settings> | ((prevState: Settings) => Settings)) => void;
  resetSettings: () => void;
  isSettingsLoading: boolean;
}

function mergeSettingsWithDefaults(
  storedSettings: Partial<Settings>,
  baseline: Settings,
): Settings {
  const storedAi = storedSettings.ai as Partial<Settings['ai']> | undefined;
  // Resolve effective provider first; fall back to gemini for invalid values
  const effectiveProvider = isValidProvider(storedAi?.provider)
    ? storedAi.provider
    : (baseline.ai.provider ?? 'gemini');
  const providerMeta = getProviderMeta(effectiveProvider);

  // Validate model against resolved provider; use provider's default if incompatible
  const storedModel = storedAi?.model;
  const isModelValidForProvider = isStoredModelValidForProvider(effectiveProvider, storedModel);
  const model = isModelValidForProvider ? storedModel!.trim() : providerMeta.defaultModel;

  const mergedAi: Settings['ai'] = {
    ...baseline.ai,
    ...(storedAi ?? {}),
    provider: effectiveProvider,
    model,
    ncbiApiKey: '',
    researchAssistant: {
      ...baseline.ai.researchAssistant,
      ...(storedAi?.researchAssistant ?? {}),
    },
  };
  return {
    ...baseline,
    ...storedSettings,
    ai: mergedAi,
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
 * Reads the latest persisted settings from IndexedDB after any local in-flight save settles.
 * Returns null when no row is stored yet, a local write failed, or storage cannot be read.
 */
export async function loadLatestPersistedSettings(): Promise<Settings | null> {
  if (hasPendingSettingsSave()) {
    await flushPendingSettingsSave();
  }
  if (isLastSettingsSaveFailed() || typeof getSettingsFromDb !== 'function') {
    return null;
  }
  try {
    const stored = await getSettingsFromDb();
    return stored ? normalizeStoredSettings(stored, defaultSettings).settings : null;
  } catch (error) {
    safeLogError('Failed to refresh settings from IndexedDB', error);
    return null;
  }
}

async function applyHydratedSettings(
  storedSettings: Partial<Settings>,
  dispatch: ReturnType<typeof useAppDispatch>,
  isStale: () => boolean,
): Promise<void> {
  const legacyNcbiApiKey = storedSettings.ai?.ncbiApiKey?.trim();
  if (legacyNcbiApiKey) {
    await saveNcbiApiKey(legacyNcbiApiKey);
  }
  const { settings: mergedSettings, retiredModel } = normalizeStoredSettings(
    storedSettings,
    defaultSettings,
  );
  if (isStale()) return;
  dispatch(receiveSettings(mergedSettings));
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
  if (legacyNcbiApiKey || retiredModel) {
    await saveSettingsToDb(mergedSettings);
    notifySettingsUpdated();
  }
}

/** Loads persisted settings into Redux on mount and adopts updates saved in other tabs. */
export function SettingsHydrator(): null {
  const dispatch = useAppDispatch();

  useEffect(() => {
    let cancelled = false;
    let latestSyncId = 0;
    const isStale = (syncId: number) => cancelled || syncId !== latestSyncId;

    const hydrateInitial = async () => {
      const syncId = ++latestSyncId;
      dispatch(setLoading(true));
      try {
        const storedSettings = await getSettingsFromDb();
        if (!storedSettings || isStale(syncId)) return;
        await applyHydratedSettings(storedSettings, dispatch, () => isStale(syncId));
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
  }, [dispatch]);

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
