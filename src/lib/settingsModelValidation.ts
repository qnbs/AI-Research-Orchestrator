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

/**
 * The successor of a stored model that its vendor shut down, or undefined. A custom endpoint may
 * still serve the old name, so its setting stays as it is.
 */
export function successorForStoredModel(ai: Partial<Settings['ai']>): string | undefined {
  const { defaultBaseUrl: vendorUrl, supportsBaseUrl } = getProviderMeta(ai.provider ?? 'gemini');
  // A provider without its own endpoint ignores a stored address.
  const baseUrl = supportsBaseUrl ? ai.customBaseUrl?.trim().replace(/\/+$/, '') : '';
  if (ai.provider === 'ollama' || (baseUrl && baseUrl !== vendorUrl)) return undefined;
  return successorOfRetiredModel(ai.model ?? '', ai.provider ?? 'gemini');
}

export function resolveModelForProvider(provider: AIProviderSelection, candidate: string): string {
  const trimmed = candidate.trim();
  if (isStoredModelValidForProvider(provider, trimmed)) {
    return provider === 'heuristic' ? 'local' : trimmed;
  }
  return getProviderMeta(provider).defaultModel;
}
