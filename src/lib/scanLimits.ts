import type { Settings } from '../types';

export const MAX_ARTICLES_SCAN_MIN = 10;
export const MAX_ARTICLES_SCAN_MAX = 200;
export const TOP_N_SYNTHESIZE_MIN = 1;
export const TOP_N_SYNTHESIZE_MAX = 20;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.trunc(value)));

/** Bring stored scan limits into range; unreadable values fall back to the minimum. */
export function clampScanDefaults(defaults: Settings['defaults']): Settings['defaults'] {
  // Earlier releases could store an imported limit as text.
  const readable = (value: number, fallback: number) =>
    Number.isFinite(Number(value)) ? Number(value) : fallback;
  const maxArticlesToScan = clamp(
    readable(defaults.maxArticlesToScan, MAX_ARTICLES_SCAN_MIN),
    MAX_ARTICLES_SCAN_MIN,
    MAX_ARTICLES_SCAN_MAX,
  );
  const topNToSynthesize = clamp(
    readable(defaults.topNToSynthesize, TOP_N_SYNTHESIZE_MIN),
    TOP_N_SYNTHESIZE_MIN,
    Math.min(TOP_N_SYNTHESIZE_MAX, maxArticlesToScan),
  );
  return { ...defaults, maxArticlesToScan, topNToSynthesize };
}
