import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../store/slices/settingsSlice';
import type { Settings } from '../types';
import { changedPaths, mergeSettings, valuesEqual } from './settingsMerge';

const withAi = (ai: Partial<Settings['ai']>, rest: Partial<Settings> = {}): Settings => ({
  ...defaultSettings,
  ...rest,
  ai: { ...defaultSettings.ai, ...ai },
});

/** As if the user had changed `base` to `local` while another tab stored `stored`. */
const merge = (base: Settings, stored: Settings, local: Settings) =>
  mergeSettings(stored, local, new Set(changedPaths(base, local)));

describe('changedPaths', () => {
  it('names single fields, and a list as a whole', () => {
    const before = { a: 1, b: { c: 1, d: [1] }, e: 1 };
    expect(changedPaths(before, { a: 1, b: { c: 2, d: [1, 2] } })).toEqual(['b.c', 'b.d', 'e']);
    expect(changedPaths(before, { ...before })).toEqual([]);
  });
});

describe('valuesEqual', () => {
  it.each([
    [{ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }, true],
    [{ a: undefined }, {}, true],
    [{ a: 1 }, { a: 1, b: 0 }, false],
    [[1], [1, 2], false],
    [[], {}, false],
    [null, {}, false],
  ])('%j and %j: %s', (a, b, expected) => {
    expect(valuesEqual(a, b)).toBe(expected);
  });
});

describe('mergeSettings', () => {
  it('keeps local edits and takes everything else from the stored settings', () => {
    const stored = withAi({ temperature: 0.9 }, { theme: 'light' });
    const local = withAi({ enableTldr: false }, { appLanguage: 'de' });
    const merged = merge(defaultSettings, stored, local);
    expect(merged).toMatchObject({ theme: 'light', appLanguage: 'de' });
    expect(merged.ai).toMatchObject({ temperature: 0.9, enableTldr: false });
  });

  it('prefers the local edit when both sides changed the same field', () => {
    const merged = merge(
      defaultSettings,
      withAi({ temperature: 0.9 }),
      withAi({ temperature: 0.5 }),
    );
    expect(merged.ai.temperature).toBe(0.5);
  });

  it('treats a list as one value', () => {
    const defaults = { ...defaultSettings.defaults, defaultArticleTypes: ['Meta-Analysis'] };
    const local = { ...defaultSettings, defaults };
    expect(merge(defaultSettings, defaultSettings, local).defaults).toEqual(defaults);
  });

  it('keeps the scan limits valid when each side changed one of them', () => {
    const limits = (changed: Partial<Settings['defaults']>): Settings => ({
      ...defaultSettings,
      defaults: { ...defaultSettings.defaults, ...changed },
    });
    const stored = limits({ maxArticlesToScan: 10 });
    const local = limits({ topNToSynthesize: 20 });
    expect(merge(defaultSettings, stored, local).defaults).toMatchObject({
      maxArticlesToScan: 10,
      topNToSynthesize: 10,
    });
  });

  it('never pairs the model of one tab with the provider of another', () => {
    const stored = withAi({ provider: 'openrouter', model: 'vendor/model:free' });
    const local = withAi({ model: 'gemini-other' });
    expect(merge(defaultSettings, stored, local).ai).toMatchObject({
      provider: 'gemini',
      model: 'gemini-other',
    });
    const unrelated = withAi({ temperature: 0.5 });
    expect(merge(defaultSettings, stored, unrelated).ai).toMatchObject({
      provider: 'openrouter',
      model: 'vendor/model:free',
      temperature: 0.5,
    });
  });

  it('removes an optional field that was cleared here', () => {
    const base = withAi({ customBaseUrl: 'https://example.org/v1' });
    const local = { ...base, ai: { ...base.ai } };
    delete local.ai.customBaseUrl;
    expect(merge(base, base, local).ai.customBaseUrl).toBeUndefined();
  });
});
