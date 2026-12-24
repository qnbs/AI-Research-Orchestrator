import { getProviderMeta } from '../services/providers/provider';
import { successorOfRetiredModel } from '../services/providers/modelCatalog';
import type { AIProviderSelection } from '../services/providers/types';
import type { Settings } from '../types';

export function isStoredModelValidForProvider(
  provider: AIProviderSelection,
  storedModel: unknown,
): boolean {
  if (typeof storedModel !== 'string' || storedModel.trim() === '') {
    return false;
  }
  const model = storedModel.trim();
  if (provider === 'heuristic') {
    return model === 'local';
  }
  if (provider === 'gemini') {
    // The field is free text; this only catches a model left over from another provider.
    return model.startsWith('gemini-');
  }
  return true;
}

/** Whether requests go to the vendor itself and not to a custom endpoint. */
export function usesVendorEndpoint(provider: AIProviderSelection, customBaseUrl?: string): boolean {
  const { defaultBaseUrl, supportsBaseUrl } = getProviderMeta(provider);
  // A provider without its own endpoint ignores a stored address.
  const baseUrl = supportsBaseUrl ? customBaseUrl?.trim().replace(/\/+$/, '') : '';
  return !baseUrl || baseUrl === defaultBaseUrl;
}

/**
 * The successor of a stored model that its vendor shut down, or undefined. A custom endpoint may
 * still serve the old name, so its setting stays as it is.
 */
export function successorForStoredModel(ai: Partial<Settings['ai']>): string | undefined {
  const provider = ai.provider ?? 'gemini';
  if (provider === 'ollama' || !usesVendorEndpoint(provider, ai.customBaseUrl)) return undefined;
  return successorOfRetiredModel(ai.model ?? '', provider);
}

export function resolveModelForProvider(provider: AIProviderSelection, candidate: string): string {
  const trimmed = candidate.trim();
  if (isStoredModelValidForProvider(provider, trimmed)) {
    return provider === 'heuristic' ? 'local' : trimmed;
  }
  return getProviderMeta(provider).defaultModel;
}
