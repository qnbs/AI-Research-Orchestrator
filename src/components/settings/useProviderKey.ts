import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import type { TranslationKey } from '../../i18n/translations';
import { safeLogError } from '../../lib/safeLog';
import {
  getProviderApiKey,
  hasProviderApiKey,
  removeProviderApiKey,
  saveProviderApiKey,
  validateApiKeyFormat,
} from '../../services/apiKeyService';
import { getProviderMeta } from '../../services/providers/provider';
import type { AIProviderId, AIProviderSelection } from '../../services/providers/types';
import { useShown, type KeyResult } from './KeyFormParts';
import { useOpenRouterSignedIn } from './OpenRouterSignIn';

export type OnKeyChange = (hasKey: boolean, provider: AIProviderSelection) => void;

/** The provider if it needs a key of its own. Heuristics and local models need none. */
export function providerWithKey(provider: AIProviderSelection): AIProviderId | null {
  return provider !== 'heuristic' && getProviderMeta(provider).capabilities.requiresApiKey
    ? provider
    : null;
}

function findMistake(key: string, provider: AIProviderId): TranslationKey | undefined {
  if (key === '') return 'apikey.required';
  return validateApiKeyFormat(key, provider) ? undefined : 'apikey.invalid';
}

/** Key and form of the selected provider. */
export function useProviderKey(provider: AIProviderSelection, onKeyChange?: OnKeyChange) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [result, setResult] = useState<KeyResult>({});
  const [isShown, toggleShown, setIsShown] = useShown();
  // Counts the checks, so that a late answer for the previous provider is ignored.
  const lastCheck = useRef(0);
  const owner = providerWithKey(provider);
  // Storing and reading take a moment; the user may have chosen another provider by then.
  const shownProvider = useRef(provider);
  useEffect(() => {
    shownProvider.current = provider;
  }, [provider]);
  const isStillShown = () => shownProvider.current === provider;

  const checkStoredKey = useCallback(async () => {
    const check = ++lastCheck.current;
    setIsLoading(true);
    try {
      const stored = owner !== null && (await hasProviderApiKey(owner));
      if (lastCheck.current !== check) return;
      setHasStoredKey(stored);
      onKeyChange?.(stored, provider);
    } catch (error) {
      if (lastCheck.current === check) safeLogError('Error checking API key', error);
    } finally {
      if (lastCheck.current === check) setIsLoading(false);
    }
  }, [owner, provider, onKeyChange]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- resets transient UI state (input value, visibility, messages) and re-checks the stored key when the provider selection changes; none of this is derivable from render. */
    void checkStoredKey();
    setDraft('');
    setIsShown(false);
    setResult({});
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [checkStoredKey, setIsShown]);

  useOpenRouterSignedIn(checkStoredKey);

  /** Stores or removes the key and says what came of it. */
  const change = async (
    store: () => Promise<void>,
    hasKey: boolean,
    messages: { success: TranslationKey; error: TranslationKey },
  ) => {
    setIsSaving(true);
    try {
      await store();
      if (!isStillShown()) return;
      setHasStoredKey(hasKey);
      setDraft('');
      setResult({ success: t(messages.success) });
      onKeyChange?.(hasKey, provider);
    } catch (error) {
      if (isStillShown()) setResult({ error: t(messages.error) });
      safeLogError('Failed to change the provider API key', error);
    } finally {
      setIsSaving(false);
    }
  };

  const save = async () => {
    if (owner === null) return;
    const key = draft.trim();
    const mistake = findMistake(key, owner);
    setResult(mistake ? { error: t(mistake) } : {});
    if (mistake) return;
    await change(() => saveProviderApiKey(owner, key), true, {
      success: 'apikey.saved',
      error: 'apikey.save_failed',
    });
  };

  const remove = async () => {
    if (owner === null) return;
    await change(() => removeProviderApiKey(owner), false, {
      success: 'apikey.removed',
      error: 'apikey.remove_failed',
    });
  };

  const reveal = async () => {
    if (owner === null) return;
    try {
      const key = await getProviderApiKey(owner);
      if (!key || !isStillShown()) return;
      setDraft(key);
      setIsShown(true);
    } catch {
      if (isStillShown()) setResult({ error: t('apikey.get_failed') });
    }
  };

  return {
    draft,
    hasStoredKey,
    isLoading,
    isSaving,
    isShown,
    result,
    toggleShown,
    type: (value: string) => {
      setDraft(value);
      setResult({});
    },
    save,
    remove,
    reveal,
  };
}

export type ProviderKey = ReturnType<typeof useProviderKey>;
