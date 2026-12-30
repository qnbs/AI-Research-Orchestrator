import React, { useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { safeLogError } from '../../lib/safeLog';
import {
  moveProviderApiKey,
  validateApiKeyFormat,
  type KeyMove,
} from '../../services/apiKeyService';
import { useAppDispatch } from '../../store/hooks';
import { setNotification } from '../../store/slices/uiSlice';
import type { Settings } from '../../types';
import { UiButton } from '../ui/UiPrimitives';
import { useSettingsView } from './SettingsViewContext';

const isOpenRouterAddress = (address: string | undefined): boolean => {
  try {
    return new URL(address ?? '').hostname === 'openrouter.ai';
  } catch {
    return false;
  }
};

const usesOpenRouter = ({ provider, customBaseUrl }: Settings['ai']): boolean =>
  provider === 'openai' && isOpenRouterAddress(customBaseUrl);

/** For users of `openai` with the address of OpenRouter. Nothing changes without the button. */
export const OpenRouterSwitchHint: React.FC = () => {
  const { tempSettings, setTempSettings } = useSettingsView();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [hasFailed, setHasFailed] = useState(false);
  if (!usesOpenRouter(tempSettings.ai)) return null;

  const switchProvider = async () => {
    setHasFailed(false);
    let move: KeyMove;
    try {
      // Left in the OpenAI slot, the key would later be meant for OpenAI.
      move = await moveProviderApiKey('openai', 'openrouter', (key) =>
        validateApiKeyFormat(key, 'openrouter'),
      );
    } catch (error) {
      safeLogError('Could not move the OpenRouter key', error);
      setHasFailed(true);
      return;
    }
    setTempSettings((settings) =>
      // The user may have chosen another provider in the meantime.
      usesOpenRouter(settings.ai)
        ? {
            ...settings,
            ai: {
              ...settings.ai,
              provider: 'openrouter',
              customBaseUrl: '',
              approvedEndpointOrigin: '',
            },
          }
        : settings,
    );
    // This button is about to disappear; the field above it says what is selected now.
    document.getElementById('ai-provider')?.focus();
    if (move === 'occupied') {
      dispatch(
        setNotification({
          id: Date.now(),
          message: t('openrouter.switch.otherKey'),
          type: 'success',
        }),
      );
    }
  };
  return (
    <div className="space-y-2 rounded-md border border-border bg-surface-hover px-3 py-2 text-sm text-text-primary">
      <p>{t('openrouter.switch.hint')}</p>
      {hasFailed && (
        <p role="alert" className="text-danger">
          {t('openrouter.switch.failed')}
        </p>
      )}
      <UiButton variant="secondary" onClick={() => void switchProvider()}>
        {t('openrouter.switch')}
      </UiButton>
    </div>
  );
};
