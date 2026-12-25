import { useEffect, useCallback, useMemo } from 'react';
import { useStore } from 'react-redux';
import type { Settings } from '../types';
import { useAppSelector, useAppDispatch } from '../store/hooks';
import {
  flushPendingSettingsSave,
  getLastSyncedSettings,
  getLocalSettingsRevision,
  hasPendingSettingsSave,
  isLastSettingsSaveFailed,
  setLastSyncedSettings,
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
import {
  notifySettingsUpdated,
  reconcilePeerWithLocalEdits,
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
 * Returns null if no row is stored yet, storage cannot be read, or a local edit began while
 * the read was in flight (so callers never overwrite newer local edits with a stale read).
 * When a prior local save failed, reconciles peer values with retained unsaved local edits.
 */
export async function loadLatestPersistedSettings(
  localSettings?: Settings,
): Promise<Settings | null> {
  if (hasPendingSettingsSave()) {
    await flushPendingSettingsSave();
  }
  if (typeof getSettingsFromDb !== 'function') {
    return null;
  }
  const revisionBeforeRead = getLocalSettingsRevision();
  try {
    const stored = await getSettingsFromDb();
    if (getLocalSettingsRevision() !== revisionBeforeRead || !stored) {
      return null;
    }
    const peer = normalizeStoredSettings(stored, defaultSettings).settings;
    if (isLastSettingsSaveFailed() && localSettings) {
      const base = getLastSyncedSettings();
      setLastSyncedSettings(peer);
      return base ? reconcilePeerWithLocalEdits(base, peer, localSettings) : localSettings;
    }
    setLastSyncedSettings(peer);
    return peer;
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
  const providerStore = useStore<RootState>();

  useEffect(() => {
    let cancelled = false;
    let latestSyncId = 0;
    const isStale = (syncId: number) => cancelled || syncId !== latestSyncId;

    const hydrateInitial = async () => {
      const syncId = ++latestSyncId;
      const revBefore = getLocalSettingsRevision();
      dispatch(setLoading(true));
      try {
        const storedSettings = await getSettingsFromDb();
        if (!storedSettings || isStale(syncId) || getLocalSettingsRevision() !== revBefore) return;
        await applyHydratedSettings(
          storedSettings,
          dispatch,
          () => isStale(syncId) || getLocalSettingsRevision() !== revBefore,
        );
      } catch (error) {
        safeLogError('Failed to load settings from IndexedDB', error);
      } finally {
        if (!cancelled) dispatch(setLoading(false));
      }
    };

    const syncFromOtherTab = async () => {
      const syncId = ++latestSyncId;
      const revBefore = getLocalSettingsRevision();
      const localSettings = providerStore.getState().settings?.data;
      const latest = await loadLatestPersistedSettings(localSettings);
      if (!latest || isStale(syncId) || getLocalSettingsRevision() !== revBefore) return;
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
