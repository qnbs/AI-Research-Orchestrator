import { useEffect, useCallback, useMemo } from 'react';
import { useStore } from 'react-redux';
import type { Settings } from '../types';
import { useAppSelector, useAppDispatch } from '../store/hooks';
import type { RootState } from '../store/store';
import { refreshSettings, rewriteStoredSettings } from '../store/settingsPersistence';
import {
  setSettings,
  updateSettings as updateSettingsAction,
  resetSettings as resetSettingsAction,
  setLoading,
} from '../store/slices/settingsSlice';
import { setNotification } from '../store/slices/uiSlice';
import { saveNcbiApiKey } from '../services/apiKeyService';
import { normalizeStoredSettings } from '../lib/settingsNormalization';
import { subscribeToSettingsUpdates } from '../lib/settingsSync';
import { translateSync } from '../i18n/translate';

export interface UseSettingsValue {
  settings: Settings;
  updateSettings: (newSettings: Partial<Settings> | ((prevState: Settings) => Settings)) => void;
  resetSettings: () => void;
  isSettingsLoading: boolean;
}

const legacyNcbiKeyOf = (stored: Settings): string => {
  const key: unknown = stored.ai?.ncbiApiKey;
  return typeof key === 'string' ? key.trim() : '';
};

/** Older versions stored the NCBI key in the settings row; it belongs in the vault. */
async function moveLegacyNcbiKey(stored: Settings): Promise<void> {
  const key = legacyNcbiKeyOf(stored);
  if (key) await saveNcbiApiKey(key);
}

/** Loads persisted settings into Redux on mount and adopts updates saved in other tabs. */
export function SettingsHydrator(): null {
  const dispatch = useAppDispatch();

  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      dispatch(setLoading(true));
      const stored = await refreshSettings(moveLegacyNcbiKey);
      if (cancelled) return;
      dispatch(setLoading(false));
      if (!stored) return;
      const { retiredModel } = normalizeStoredSettings(stored);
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
      if (retiredModel || legacyNcbiKeyOf(stored)) rewriteStoredSettings();
    };

    void hydrate();
    const unsubscribe = subscribeToSettingsUpdates(() => {
      void refreshSettings();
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
