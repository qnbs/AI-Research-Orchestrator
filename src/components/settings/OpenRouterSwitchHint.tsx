import React, { useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { safeLogError } from '../../lib/safeLog';
import {
  getProviderApiKey,
  removeProviderApiKey,
  saveProviderApiKey,
  validateApiKeyFormat,
} from '../../services/apiKeyService';
import { UiButton } from '../ui/UiPrimitives';
import { useSettingsView } from './SettingsViewContext';

const isOpenRouterAddress = (address: string | undefined): boolean => {
  try {
    return new URL(address ?? '').hostname === 'openrouter.ai';
  } catch {
    return false;
  }
};

/**
 * Moves an OpenRouter key out of the OpenAI slot, where it would later be sent to OpenAI.
 * It is only removed there once a key can be read in its own slot.
 */
async function moveKey(): Promise<void> {
  const key = await getProviderApiKey('openai');
  if (!key || !validateApiKeyFormat(key, 'openrouter')) return;
  if (!(await getProviderApiKey('openrouter'))) {
    await saveProviderApiKey('openrouter', key);
    if ((await getProviderApiKey('openrouter')) !== key) throw new Error('Key not readable');
  }
  await removeProviderApiKey('openai');
}

/** For users of `openai` with the address of OpenRouter. Nothing changes without the button. */
export const OpenRouterSwitchHint: React.FC = () => {
  const { tempSettings, setTempSettings } = useSettingsView();
  const { t } = useTranslation();
  const [hasFailed, setHasFailed] = useState(false);
  const { provider, customBaseUrl } = tempSettings.ai;
  if (provider !== 'openai' || !isOpenRouterAddress(customBaseUrl)) return null;

  const switchProvider = async () => {
    setHasFailed(false);
    try {
      await moveKey();
    } catch (error) {
      safeLogError('Could not move the OpenRouter key', error);
      setHasFailed(true);
      return;
    }
    setTempSettings((settings) => ({
      ...settings,
      ai: {
        ...settings.ai,
        provider: 'openrouter',
        customBaseUrl: '',
        approvedEndpointOrigin: '',
      },
    }));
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
