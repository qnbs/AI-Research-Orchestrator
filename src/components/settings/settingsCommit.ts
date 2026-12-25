/**
 * Settings apply as soon as they are changed. Only values that are unfinished or
 * not yet approved are held back, so that they never reach storage or a request.
 */
import type { Settings } from '../../types';
import { deriveSettingsErrors } from './deriveSettingsErrors';

export interface HeldSettings {
  defaults?: Partial<Pick<Settings['defaults'], 'maxArticlesToScan' | 'topNToSynthesize'>>;
  endpoint?: Pick<Settings['ai'], 'customBaseUrl' | 'approvedEndpointOrigin'>;
  model?: Pick<Settings['ai'], 'model'>;
  /** Text of the OpenRouter cost limit that is not an amount. */
  runLimit?: string;
}

/** What the form shows: applied settings with the held input on top. */
export function withHeldSettings(applied: Settings, held: HeldSettings): Settings {
  return {
    ...applied,
    defaults: { ...applied.defaults, ...held.defaults },
    ai: { ...applied.ai, ...held.endpoint, ...held.model },
  };
}

/** Each number is applied if it is valid next to what is applied; otherwise held. */
function holdInvalidNumbers(
  next: Settings,
  applied: Settings,
  apply: Settings,
  held: HeldSettings,
): void {
  apply.defaults.maxArticlesToScan = applied.defaults.maxArticlesToScan;
  apply.defaults.topNToSynthesize = applied.defaults.topNToSynthesize;
  for (const key of ['maxArticlesToScan', 'topNToSynthesize'] as const) {
    const defaults = { ...apply.defaults, [key]: next.defaults[key] };
    if (deriveSettingsErrors({ ...apply, defaults }, (k) => k).formDefaults) {
      held.defaults = { ...held.defaults, [key]: next.defaults[key] };
    } else {
      apply.defaults = defaults;
    }
  }
}

export function splitHeldSettings(
  next: Settings,
  applied: Settings,
): { apply: Settings; held: HeldSettings } {
  const errors = deriveSettingsErrors(next, (key) => key);
  const held: HeldSettings = {};
  const apply: Settings = {
    ...next,
    defaults: { ...next.defaults },
    ai: { ...next.ai, ncbiApiKey: '' },
  };

  if (errors.formDefaults) holdInvalidNumbers(next, applied, apply, held);
  if (errors.endpoint) {
    const { customBaseUrl, approvedEndpointOrigin } = next.ai;
    held.endpoint = { customBaseUrl, approvedEndpointOrigin };
    // The URL of the previous provider must not follow a provider switch.
    const sameProvider = next.ai.provider === applied.ai.provider;
    apply.ai.customBaseUrl = sameProvider ? applied.ai.customBaseUrl : '';
    apply.ai.approvedEndpointOrigin = sameProvider ? applied.ai.approvedEndpointOrigin : '';
  }
  if (!next.ai.model.trim()) {
    held.model = { model: next.ai.model };
    apply.ai.model = applied.ai.model;
  }
  return { apply, held };
}
