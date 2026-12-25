import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../store/slices/settingsSlice';
import type { Settings } from '../types';
import { mergeSettings, valuesEqual } from './settingsMerge';

const withAi = (ai: Partial<Settings['ai']>, rest: Partial<Settings> = {}): Settings => ({
  ...defaultSettings,
  ...rest,
  ai: { ...defaultSettings.ai, ...ai },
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
    const merged = mergeSettings(defaultSettings, stored, local);
    expect(merged).toMatchObject({ theme: 'light', appLanguage: 'de' });
    expect(merged.ai).toMatchObject({ temperature: 0.9, enableTldr: false });
  });

  it('prefers the local edit when both sides changed the same field', () => {
    const merged = mergeSettings(
      defaultSettings,
      withAi({ temperature: 0.9 }),
      withAi({ temperature: 0.5 }),
    );
    expect(merged.ai.temperature).toBe(0.5);
  });

  it('treats a list as one value', () => {
    const defaults = { ...defaultSettings.defaults, defaultArticleTypes: ['Meta-Analysis'] };
    const local = { ...defaultSettings, defaults };
    expect(mergeSettings(defaultSettings, defaultSettings, local).defaults).toEqual(defaults);
  });

  it('never pairs the model of one tab with the provider of another', () => {
    const stored = withAi({ provider: 'openrouter', model: 'vendor/model:free' });
    const local = withAi({ model: 'gemini-other' });
    expect(mergeSettings(defaultSettings, stored, local).ai).toMatchObject({
      provider: 'gemini',
      model: 'gemini-other',
    });
    const unrelated = withAi({ temperature: 0.5 });
    expect(mergeSettings(defaultSettings, stored, unrelated).ai).toMatchObject({
      provider: 'openrouter',
      model: 'vendor/model:free',
      temperature: 0.5,
    });
  });

  it('removes an optional field that was cleared here', () => {
    const base = withAi({ customBaseUrl: 'https://example.org/v1' });
    const local = { ...base, ai: { ...base.ai } };
    delete local.ai.customBaseUrl;
    expect(mergeSettings(base, base, local).ai.customBaseUrl).toBeUndefined();
  });
});
