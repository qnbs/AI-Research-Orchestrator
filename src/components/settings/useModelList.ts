import { useEffect, useState } from 'react';
import { resolveApprovedBaseUrl } from '../../lib/endpointPolicy';
import { getProvider } from '../../services/providers/factory';
import type { AIProviderSelection } from '../../services/providers/types';
import type { Settings } from '../../types';

/** A stored key, as the key form reports it. A new object means that the key may have changed. */
export interface StoredKey {
  provider: AIProviderSelection;
}

export type ModelList =
  { status: 'fixed' | 'loading' | 'failed' } | { status: 'loaded'; models: string[] };

const TYPING_PAUSE_MS = 500;
const TIMEOUT_MS = 15_000;
const FIXED: ModelList = { status: 'fixed' };

/** Asks the vendor. After an error the fixed suggestions stay; the connection test names the reason. */
async function requestList(
  provider: AIProviderSelection,
  baseURL: string | undefined,
  controller: AbortController,
): Promise<ModelList> {
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const adapter = await getProvider(provider);
    const models = await adapter.listModels?.({ baseURL, signal: controller.signal });
    return models?.length ? { status: 'loaded', models } : { status: 'failed' };
  } catch {
    return { status: 'failed' };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Loads the vendor's list of text models once a key is stored. Without a key, or while an
 * endpoint is not approved, nothing is sent and the fixed suggestions stay. The list is kept
 * in memory only.
 */
export function useModelList(ai: Settings['ai'], key: StoredKey | null): ModelList {
  const provider = ai.provider ?? 'gemini';
  const { customBaseUrl, approvedEndpointOrigin } = ai;
  const [result, setResult] = useState<{ request: string; list: ModelList } | null>(null);
  const request = `${provider} ${customBaseUrl ?? ''} ${approvedEndpointOrigin ?? ''}`;
  // OpenRouter has a catalog of its own, with prices and filters.
  const hasKey = key?.provider === provider && provider !== 'openrouter';

  useEffect(() => {
    if (!hasKey) return undefined;
    const controller = new AbortController();
    let isCurrent = true;
    const load = async () => {
      let baseURL: string | undefined;
      try {
        baseURL = resolveApprovedBaseUrl(customBaseUrl, approvedEndpointOrigin);
      } catch {
        return; // Settings already says what is wrong with the endpoint.
      }
      setResult({ request, list: { status: 'loading' } });
      const list = await requestList(provider, baseURL, controller);
      if (isCurrent) setResult({ request, list });
    };
    const pause = setTimeout(() => void load(), TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(pause);
      controller.abort();
    };
  }, [provider, customBaseUrl, approvedEndpointOrigin, request, hasKey, key]);

  return hasKey && result?.request === request ? result.list : FIXED;
}
