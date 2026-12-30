import React from 'react';
import { PROVIDER_LABEL_KEYS } from '../../i18n/providerLabelKeys';
import { getProviderMeta } from '../../services/providers/provider';
import { OpenRouterModelChoice } from './OpenRouterModelChoice';
import { useSettingsView } from './SettingsViewContext';
import { settingsInputClass } from './settingsInputClass';
import { useModelList, type StoredKey } from './useModelList';

export const ModelField: React.FC<{ storedKey: StoredKey | null }> = ({ storedKey }) => {
  const { tempSettings, setTempSettings, errors, t } = useSettingsView();
  const providerMeta = getProviderMeta(tempSettings.ai.provider ?? 'gemini');
  const list = useModelList(tempSettings.ai, storedKey);
  const suggestions = list.status === 'loaded' ? list.models : providerMeta.modelSuggestions;
  const provider = t(PROVIDER_LABEL_KEYS[providerMeta.id]);
  return (
    <div>
      <label htmlFor="ai-model" className="font-medium text-text-primary">
        {t('settings.ai.model')}
      </label>
      <input
        id="ai-model"
        type="text"
        list="ai-model-suggestions"
        value={tempSettings.ai.model}
        onChange={(e) => setTempSettings((s) => ({ ...s, ai: { ...s.ai, model: e.target.value } }))}
        placeholder={providerMeta.defaultModel}
        aria-invalid={Boolean(errors.model)}
        aria-describedby={errors.model ? 'ai-model-error' : undefined}
        className={`mt-1 ${settingsInputClass(Boolean(errors.model))}`}
      />
      {errors.model && (
        <p id="ai-model-error" className="text-xs text-danger mt-1">
          {errors.model}
        </p>
      )}
      <datalist id="ai-model-suggestions">
        {suggestions.map((model) => (
          <option key={model} value={model} />
        ))}
      </datalist>
      <p className="text-xs text-text-secondary mt-1">
        {t('settings.ai.model_desc', { provider })}
      </p>
      <p role="status" className="text-xs text-text-secondary mt-1 empty:hidden">
        {list.status === 'loading' && t('settings.ai.models_loading', { provider })}
        {list.status === 'loaded' &&
          t('settings.ai.models_loaded', { provider, count: list.models.length })}
        {list.status === 'failed' && t('settings.ai.models_failed', { provider })}
      </p>
      {providerMeta.id === 'openrouter' && <OpenRouterModelChoice storedKey={storedKey} />}
      {providerMeta.id === 'gemini' && (
        <p className="text-xs text-text-secondary mt-1">{t('settings.ai.gemini_logs')}</p>
      )}
    </div>
  );
};
