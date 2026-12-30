import React, { useEffect, useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import type { TranslationKey } from '../../i18n/translations';
import { safeLogError } from '../../lib/safeLog';
import { getNcbiApiKey, removeNcbiApiKey, saveNcbiApiKey } from '../../services/apiKeyService';
import { KeyIcon } from '../icons/KeyIcon';
import { ShieldCheckIcon } from '../icons/ShieldCheckIcon';
import {
  ExternalLink,
  KeyButtons,
  KeyMessages,
  SecretInput,
  useShown,
  type KeyResult,
} from './KeyFormParts';

/** The optional key for more PubMed requests per second. */
function useNcbiKey() {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [result, setResult] = useState<KeyResult>({});

  useEffect(() => {
    let isCurrent = true;
    getNcbiApiKey()
      .then((stored) => {
        if (!isCurrent) return;
        setDraft(stored ?? '');
        setHasStoredKey(Boolean(stored));
      })
      .catch((error: unknown) => safeLogError('Error reading the NCBI API key', error))
      .finally(() => isCurrent && setIsLoading(false));
    return () => {
      isCurrent = false;
    };
  }, []);

  /** An empty key means that there is none any more. */
  const change = async (
    key: string,
    store: (key: string) => Promise<void>,
    failure: TranslationKey,
  ) => {
    setResult({});
    setIsSaving(true);
    try {
      await store(key);
      setDraft(key);
      setHasStoredKey(key !== '');
      setResult({ success: t(key === '' ? 'apikey.ncbi.removed' : 'apikey.ncbi.saved') });
    } catch (error) {
      setResult({ error: t(failure) });
      safeLogError('Failed to change the NCBI API key', error);
    } finally {
      setIsSaving(false);
    }
  };

  return {
    draft,
    hasStoredKey,
    isLoading,
    isSaving,
    result,
    type: (value: string) => {
      setDraft(value);
      setResult({});
    },
    save: () => change(draft.trim(), saveNcbiApiKey, 'apikey.ncbi.save_failed'),
    remove: () => change('', removeNcbiApiKey, 'apikey.ncbi.remove_failed'),
  };
}

export const NcbiKeySettings: React.FC = () => {
  const { t } = useTranslation();
  const [isShown, toggle] = useShown();
  const ncbi = useNcbiKey();
  // Until the store has answered nobody knows whether there is a key.
  if (ncbi.isLoading) return null;
  const StatusIcon = ncbi.hasStoredKey ? ShieldCheckIcon : KeyIcon;
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <label htmlFor="ncbi-api-key" className="block font-medium text-text-primary">
        {t('apikey.ncbi.label')}
      </label>
      <p className="text-sm text-text-secondary">
        {t('apikey.ncbi.desc')}{' '}
        <ExternalLink href="https://www.ncbi.nlm.nih.gov/account/">
          {t('apikey.ncbi.account_link')}
        </ExternalLink>
        .
      </p>
      <div className="flex items-center gap-3 p-4 rounded-lg border border-border bg-surface-hover">
        <StatusIcon
          className={`h-5 w-5 ${ncbi.hasStoredKey ? 'text-success' : 'text-text-secondary'}`}
        />
        <p className="text-sm text-text-secondary">
          {t(ncbi.hasStoredKey ? 'apikey.ncbi.configured' : 'apikey.ncbi.not_configured')}
        </p>
      </div>
      <SecretInput
        id="ncbi-api-key"
        value={ncbi.draft}
        onChange={ncbi.type}
        placeholder={t('apikey.ncbi.placeholder')}
        labels={{ show: t('apikey.ncbi.show'), hide: t('apikey.ncbi.hide') }}
        isShown={isShown}
        onToggle={toggle}
      />
      <KeyMessages result={ncbi.result} />
      <KeyButtons
        saveLabel={t('apikey.ncbi.save')}
        isSaving={ncbi.isSaving}
        hasStoredKey={ncbi.hasStoredKey}
        onSave={() => void ncbi.save()}
        onRemove={() => void ncbi.remove()}
      />
    </div>
  );
};
