import React from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { getProviderMeta } from '../../services/providers/provider';
import type { AIProviderSelection, ProviderMeta } from '../../services/providers/types';
import { ExclamationTriangleIcon } from '../icons/ExclamationTriangleIcon';
import { KeyIcon } from '../icons/KeyIcon';
import { ShieldCheckIcon } from '../icons/ShieldCheckIcon';
import { ExternalLink, KeyButtons, KeyMessages, SecretInput } from './KeyFormParts';
import { NcbiKeySettings } from './NcbiKeySettings';
import { OpenRouterSignInButton } from './OpenRouterSignIn';
import { useSettingsView } from './SettingsViewContext';
import {
  providerWithKey,
  useProviderKey,
  type OnKeyChange,
  type ProviderKey,
} from './useProviderKey';

const keyAddress = ({ keyDocsUrl }: ProviderMeta): string =>
  keyDocsUrl ?? 'https://aistudio.google.com/apikey';

const SecurityNote: React.FC<{ meta: ProviderMeta }> = ({ meta }) => {
  const { t } = useTranslation();
  return (
    <div className="bg-warning/10 border border-warning/30 rounded-lg p-4">
      <div className="flex items-start gap-3">
        <ExclamationTriangleIcon className="h-5 w-5 text-warning flex-shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-semibold text-warning mb-1">{t('apikey.security.title')}</p>
          <p className="text-text-secondary">
            {t('apikey.security.text_start')} <strong>{t('apikey.security.encrypted')}</strong>{' '}
            {t('apikey.security.text_end')}
          </p>
          <p className="text-text-secondary mt-2">
            <strong>{t('apikey.security.recommendation_label')}</strong>{' '}
            {t('apikey.security.recommendation_text')}{' '}
            <ExternalLink href={keyAddress(meta)}>{meta.label} key</ExternalLink>{' '}
            {t('apikey.security.recommendation_end')}
          </p>
        </div>
      </div>
    </div>
  );
};

const NoKeyNeeded: React.FC<{ meta: ProviderMeta; isHeuristic: boolean }> = ({
  meta,
  isHeuristic,
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 p-4 rounded-lg border border-border bg-surface-hover">
      <ShieldCheckIcon className="h-6 w-6 text-success" />
      <div>
        <p className="font-medium text-text-primary">{meta.label}</p>
        <p className="text-sm text-text-secondary">
          {t(isHeuristic ? 'apikey.provider.heuristic_desc' : 'apikey.provider.local_desc')}
        </p>
      </div>
    </div>
  );
};

const KeyStored: React.FC<{ meta: ProviderMeta; onReveal: () => void }> = ({ meta, onReveal }) => {
  const { t } = useTranslation();
  return (
    <>
      <ShieldCheckIcon className="h-6 w-6 text-success" />
      <div className="flex-1">
        <p className="font-medium text-text-primary">
          {t('apikey.status.provider_configured', { provider: meta.label })}
        </p>
        <p className="text-sm text-text-secondary">{t('apikey.status.ready')}</p>
      </div>
      <button onClick={onReveal} className="text-sm text-brand-accent hover:underline">
        {t('apikey.reveal')}
      </button>
    </>
  );
};

const KeyMissing: React.FC<{ meta: ProviderMeta }> = ({ meta }) => {
  const { t } = useTranslation();
  return (
    <>
      <KeyIcon className="h-6 w-6 text-text-secondary" />
      <div className="flex-1">
        <p className="font-medium text-text-primary">
          {t('apikey.status.provider_not_configured', { provider: meta.label })}
        </p>
        <p className="text-sm text-text-secondary">
          {t('apikey.status.provider_prompt_start')}{' '}
          <ExternalLink href={keyAddress(meta)}>
            {t('apikey.status.provider_prompt_link', { provider: meta.label })}
          </ExternalLink>{' '}
          {t('apikey.status.provider_prompt_end')}
        </p>
      </div>
    </>
  );
};

const KeyForm: React.FC<{ meta: ProviderMeta; stored: ProviderKey }> = ({ meta, stored }) => {
  const { t } = useTranslation();
  const label = stored.hasStoredKey
    ? 'apikey.label.provider_update'
    : 'apikey.label.provider_enter';
  return (
    <div className="space-y-3">
      <label htmlFor="api-key-input" className="block font-medium text-text-primary">
        {t(label, { provider: meta.label })}
      </label>
      <SecretInput
        id="api-key-input"
        value={stored.draft}
        onChange={stored.type}
        placeholder={meta.keyHint ?? meta.keyPlaceholder ?? ''}
        labels={{ show: t('apikey.show'), hide: t('apikey.hide') }}
        isShown={stored.isShown}
        onToggle={stored.toggleShown}
      />
      <KeyMessages result={stored.result} />
      <KeyButtons
        saveLabel={t('apikey.save')}
        isSaving={stored.isSaving}
        canSave={stored.draft.trim() !== ''}
        hasStoredKey={stored.hasStoredKey}
        onSave={() => void stored.save()}
        onRemove={() => void stored.remove()}
      />
    </div>
  );
};

const KeyInstructions: React.FC<{ meta: ProviderMeta }> = ({ meta }) => {
  const { t } = useTranslation();
  return (
    <div className="text-sm text-text-secondary border-t border-border pt-4 space-y-2">
      <p>
        <strong>{t('apikey.instructions.title')}</strong>
      </p>
      <ol className="list-decimal list-inside space-y-1 ml-2">
        <li>
          {t('apikey.instructions.step1')}{' '}
          <ExternalLink href={keyAddress(meta)}>{meta.label}</ExternalLink>
        </li>
        <li>{t('apikey.instructions.step2')}</li>
        <li>{t('apikey.instructions.step3')}</li>
        <li>{t('apikey.instructions.step4')}</li>
      </ol>
      <p className="mt-3 text-xs text-text-secondary">{t('apikey.instructions.cost_note')}</p>
    </div>
  );
};

const ProviderKeySection: React.FC<{
  provider: AIProviderSelection;
  meta: ProviderMeta;
  stored: ProviderKey;
}> = ({ provider, meta, stored }) => {
  if (stored.isLoading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-4 bg-border rounded w-1/3"></div>
        <div className="h-10 bg-border rounded"></div>
      </div>
    );
  }
  if (providerWithKey(provider) === null) {
    return <NoKeyNeeded meta={meta} isHeuristic={provider === 'heuristic'} />;
  }
  return (
    <>
      <div className="flex items-center gap-3 p-4 rounded-lg border border-border bg-surface-hover">
        {stored.hasStoredKey ? (
          <KeyStored meta={meta} onReveal={() => void stored.reveal()} />
        ) : (
          <KeyMissing meta={meta} />
        )}
      </div>
      {provider === 'openrouter' && <OpenRouterSignInButton />}
      <KeyForm meta={meta} stored={stored} />
    </>
  );
};

export const ApiKeySettings: React.FC<{ onKeyChange?: OnKeyChange }> = ({ onKeyChange }) => {
  const { tempSettings } = useSettingsView();
  const provider = tempSettings.ai.provider ?? 'gemini';
  const meta = getProviderMeta(provider);
  const stored = useProviderKey(provider, onKeyChange);
  return (
    <div className="space-y-6">
      <SecurityNote meta={meta} />
      <ProviderKeySection provider={provider} meta={meta} stored={stored} />
      {/* Independent of the provider: a message about the NCBI key stays when it changes. */}
      <NcbiKeySettings />
      <KeyInstructions meta={meta} />
    </div>
  );
};

export default ApiKeySettings;
