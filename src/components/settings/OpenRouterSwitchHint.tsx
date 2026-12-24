import React from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { safeLogError } from '../../lib/safeLog';
import {
  getProviderApiKey,
  hasProviderApiKey,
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

/** Copies an OpenRouter key from the OpenAI slot, unless there already is one. */
async function copyKey(): Promise<void> {
  if (await hasProviderApiKey('openrouter')) return;
  const key = await getProviderApiKey('openai');
  if (key && validateApiKeyFormat(key, 'openrouter')) await saveProviderApiKey('openrouter', key);
}

/** For users of `openai` with the address of OpenRouter. Nothing changes without the button. */
export const OpenRouterSwitchHint: React.FC = () => {
  const { tempSettings, setTempSettings } = useSettingsView();
  const { t } = useTranslation();
  const { provider, customBaseUrl } = tempSettings.ai;
  if (provider !== 'openai' || !isOpenRouterAddress(customBaseUrl)) return null;

  const switchProvider = async () => {
    try {
      await copyKey();
    } catch (error) {
      // The settings then ask for the key as for any new provider.
      safeLogError('Could not copy the OpenRouter key', error);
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
      <UiButton variant="secondary" onClick={() => void switchProvider()}>
        {t('openrouter.switch')}
      </UiButton>
    </div>
  );
};
