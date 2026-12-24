import { useEffect, useCallback, useMemo } from 'react';
import { useStore } from 'react-redux';
import type { Settings } from '../types';
import { useAppSelector, useAppDispatch } from '../store/hooks';
import { store } from '../store/store';
import type { RootState } from '../store/store';
import {
  defaultSettings,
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
import { translateSync } from '../i18n/translate';
import { safeLogError } from '../lib/safeLog';
import { openRouterSettings } from '../lib/openRouterPolicy';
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
    openRouter: openRouterSettings(storedAi?.openRouter),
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

/** Loads persisted settings into Redux once on mount (single source of truth: `settingsSlice`). */
export function SettingsHydrator(): null {
  const dispatch = useAppDispatch();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      dispatch(setLoading(true));
      try {
        const storedSettings = await getSettingsFromDb();
        if (cancelled || !storedSettings) return;
        const legacyNcbiApiKey = storedSettings.ai?.ncbiApiKey?.trim();
        if (legacyNcbiApiKey) {
          await saveNcbiApiKey(legacyNcbiApiKey);
        }
        const baseline = store.getState().settings.data ?? defaultSettings;
        const merged = mergeSettingsWithDefaults(storedSettings, baseline);
        const successor = successorForStoredModel(merged.ai);
        const mergedSettings = {
          ...merged,
          ai: successor ? { ...merged.ai, model: successor } : merged.ai,
          // A value stored before the limits were enforced would stay "not applied" for good.
          defaults: clampScanDefaults(merged.defaults),
        };
        dispatch(setSettings(mergedSettings));
        if (successor) {
          dispatch(
            setNotification({
              id: Date.now(),
              message: translateSync('settings.ai.model_replaced', {
                old: merged.ai.model,
                new: successor,
              }),
              type: 'success',
            }),
          );
        }
        if (legacyNcbiApiKey || successor) {
          await saveSettingsToDb(mergedSettings);
        }
      } catch (error) {
        safeLogError('Failed to load settings from IndexedDB', error);
      } finally {
        if (!cancelled) dispatch(setLoading(false));
      }
    })();
    return () => {
      cancelled = true;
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
