import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../store/slices/settingsSlice';
import { clampScanDefaults } from './scanLimits';

const clamped = (maxArticlesToScan: number, topNToSynthesize: number) => {
  const result = clampScanDefaults({
    ...defaultSettings.defaults,
    maxArticlesToScan,
    topNToSynthesize,
  });
  return [result.maxArticlesToScan, result.topNToSynthesize];
};

describe('clampScanDefaults', () => {
  it.each([
    [50, 5, [50, 5]],
    [500, 50, [200, 20]],
    [1, 0, [10, 1]],
    [12, 20, [12, 12]],
    [Number.NaN, Number.NaN, [10, 1]],
  ])('brings %s/%s into range', (maxScan, topN, expected) => {
    expect(clamped(maxScan, topN)).toEqual(expected);
  });

  it('keeps the other defaults', () => {
    const result = clampScanDefaults({ ...defaultSettings.defaults, maxArticlesToScan: 500 });

    expect(result.defaultArticleTypes).toEqual(defaultSettings.defaults.defaultArticleTypes);
  });

  it('reads a limit that was stored as text', () => {
    expect(clamped('50' as unknown as number, 5)).toEqual([50, 5]);
  });
});
