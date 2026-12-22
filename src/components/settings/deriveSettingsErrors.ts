import type { Settings } from '../../types';
import { isOriginCspAllowed, validateCustomEndpointUrl } from '../../lib/endpointPolicy';
import {
  MAX_ARTICLES_SCAN_MAX,
  MAX_ARTICLES_SCAN_MIN,
  TOP_N_SYNTHESIZE_MAX,
  TOP_N_SYNTHESIZE_MIN,
} from '../InputFormOptions';

export type SettingsFormErrors = {
  formDefaults?: string;
  endpoint?: string;
  model?: string;
};

type Translate = (key: string, params?: Record<string, string>) => string;

/** Live validation for the settings form (a value with an error is not applied). */
export function deriveSettingsErrors(tempSettings: Settings, t: Translate): SettingsFormErrors {
  const maxScan = tempSettings.defaults.maxArticlesToScan;
  const topN = tempSettings.defaults.topNToSynthesize;
  const next: SettingsFormErrors = {};
  // An imported file can hold "50" as text, which would compare like a number here.
  const inRange = (value: number, min: number, max: number) =>
    Number.isInteger(value) && value >= min && value <= max;
  if (
    !inRange(maxScan, MAX_ARTICLES_SCAN_MIN, MAX_ARTICLES_SCAN_MAX) ||
    !inRange(topN, TOP_N_SYNTHESIZE_MIN, TOP_N_SYNTHESIZE_MAX) ||
    topN > maxScan
  ) {
    next.formDefaults = t('settings.error.form_defaults');
  }
  if (!tempSettings.ai.model.trim()) {
    next.model = t('settings.error.model_required');
  }
  const rawCustomUrl = tempSettings.ai.customBaseUrl ?? '';
  if (rawCustomUrl.length > 0 && rawCustomUrl.trim().length === 0) {
    next.endpoint = t('settings.ai.base_url_invalid', { reason: 'empty' });
  } else {
    const customUrl = rawCustomUrl.trim();
    if (customUrl) {
      const parsed = validateCustomEndpointUrl(customUrl);
      if (!parsed.ok) {
        next.endpoint = t('settings.ai.base_url_invalid', { reason: parsed.reason });
      } else if (!isOriginCspAllowed(parsed.origin)) {
        next.endpoint = t('settings.ai.base_url_csp_blocked', { origin: parsed.origin });
      } else if (tempSettings.ai.approvedEndpointOrigin !== parsed.origin) {
        next.endpoint = t('settings.error.endpoint_not_approved');
      }
    }
  }
  return next;
}
