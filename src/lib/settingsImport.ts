import type { Settings } from '../types';
import { AI_PROVIDERS, getProviderMeta } from '../services/providers/provider';
import type { AIProviderSelection } from '../services/providers/types';
import { stricterOpenRouterSettings } from './openRouterPolicy';
import { resolveModelForProvider, successorForStoredModel } from './settingsModelValidation';

const KNOWN_PROVIDER_IDS = Object.keys(AI_PROVIDERS) as AIProviderSelection[];

export function isKnownAiProviderId(value: unknown): value is AIProviderSelection {
  return typeof value === 'string' && (KNOWN_PROVIDER_IDS as string[]).includes(value);
}

/** An older backup may name a model that no longer exists. */
const withoutRetiredModel = (ai: Settings['ai'], before: Settings['ai']): Settings['ai'] => {
  // An endpoint without approval is not applied, so the one from before may stay in use.
  const mayKeepEndpoint = ai.provider === before.provider && ai.customBaseUrl?.trim();
  const { customBaseUrl } = before;
  if (mayKeepEndpoint && !successorForStoredModel({ ...ai, customBaseUrl })) return ai;
  return { ...ai, model: successorForStoredModel(ai) ?? ai.model };
};

/**
 * Normalizes AI fields after `deepMerge(current, imported)` so partial imports
 * (e.g. temperature only) keep the active provider/model unless the import
 * explicitly changes provider or supplies a model id.
 */
export function normalizeAiSettingsAfterImport(
  merged: Settings['ai'],
  importedPartial: Partial<Settings['ai']>,
  beforeImport: Settings['ai'],
): Settings['ai'] {
  const providerInImport = importedPartial.provider;
  const modelInImport = importedPartial.model;

  let provider: AIProviderSelection =
    (isKnownAiProviderId(merged.provider) ? merged.provider : beforeImport.provider) ?? 'gemini';

  if (providerInImport !== undefined) {
    provider = isKnownAiProviderId(providerInImport)
      ? providerInImport
      : (beforeImport.provider ?? 'gemini');
  }

  let model = beforeImport.model;
  const modelExplicit =
    modelInImport !== undefined && typeof modelInImport === 'string' && modelInImport.trim() !== '';

  if (modelExplicit) {
    model = resolveModelForProvider(provider, modelInImport);
  } else if (
    providerInImport !== undefined &&
    isKnownAiProviderId(providerInImport) &&
    providerInImport !== beforeImport.provider
  ) {
    model = getProviderMeta(provider).defaultModel;
  } else if (typeof modelInImport === 'string') {
    model = modelInImport; // blank: held by the settings gate and reported as not applied
  }

  if (provider === 'heuristic') {
    model = 'local';
  }

  const sameProvider = provider === beforeImport.provider;
  const endpoint = {
    // A provider switch must not inherit the previous provider's endpoint.
    ...(!sameProvider && importedPartial.customBaseUrl === undefined ? { customBaseUrl: '' } : {}),
    // Only the user approves an endpoint: a file never grants or moves an approval.
    approvedEndpointOrigin: sameProvider ? beforeImport.approvedEndpointOrigin : '',
  };

  // Like the approval above: a file never lifts a protection.
  const openRouter = importedPartial.openRouter
    ? stricterOpenRouterSettings(beforeImport.openRouter, importedPartial.openRouter, model)
    : beforeImport.openRouter;
  const ai = { ...merged, ...endpoint, provider, model, ...(openRouter && { openRouter }) };
  return modelExplicit ? withoutRetiredModel(ai, beforeImport) : ai;
}
