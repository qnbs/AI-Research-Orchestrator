import { describe, expect, it } from 'vitest';
import type { Settings } from '../../types';
import { defaultSettings } from '../../store/slices/settingsSlice';
import { splitHeldSettings, withHeldSettings } from './settingsCommit';

const applied: Settings = defaultSettings;

const withDefaults = (patch: Partial<Settings['defaults']>): Settings => ({
  ...applied,
  defaults: { ...applied.defaults, ...patch },
});

const withAi = (patch: Partial<Settings['ai']>): Settings => ({
  ...applied,
  ai: { ...applied.ai, ...patch },
});

describe('splitHeldSettings', () => {
  it('applies an ordinary change as it is', () => {
    const next: Settings = { ...applied, appLanguage: 'de' };
    const { apply, held } = splitHeldSettings(next, applied);

    expect(apply.appLanguage).toBe('de');
    expect(held).toEqual({});
  });

  it.each([Number.NaN, 5, 500])('holds back a scan limit of %s', (maxArticlesToScan) => {
    const { apply, held } = splitHeldSettings(withDefaults({ maxArticlesToScan }), applied);

    expect(apply.defaults.maxArticlesToScan).toBe(applied.defaults.maxArticlesToScan);
    expect(held.defaults?.maxArticlesToScan).toBe(maxArticlesToScan);
    expect(withHeldSettings(apply, held).defaults.maxArticlesToScan).toBe(maxArticlesToScan);
  });

  it('applies other changes while a number is still unfinished', () => {
    const next = withDefaults({ maxArticlesToScan: Number.NaN, autoSaveReports: false });
    const { apply } = splitHeldSettings(next, applied);

    expect(apply.defaults.autoSaveReports).toBe(false);
  });

  it('never applies an endpoint that was not approved', () => {
    const next = withAi({ provider: 'ollama', customBaseUrl: 'http://localhost:11434' });
    const { apply, held } = splitHeldSettings(next, applied);

    expect(apply.ai.provider).toBe('ollama');
    expect(apply.ai.customBaseUrl).toBe('');
    expect(apply.ai.approvedEndpointOrigin).toBe('');
    expect(held.endpoint?.customBaseUrl).toBe('http://localhost:11434');
  });

  it('applies the endpoint once it is approved', () => {
    const next = withAi({
      provider: 'ollama',
      customBaseUrl: 'http://localhost:11434',
      approvedEndpointOrigin: 'http://localhost:11434',
    });
    const { apply, held } = splitHeldSettings(next, applied);

    expect(apply.ai.customBaseUrl).toBe('http://localhost:11434');
    expect(held).toEqual({});
  });

  it('keeps the previous model while the field is empty', () => {
    const { apply, held } = splitHeldSettings(withAi({ model: '' }), applied);

    expect(apply.ai.model).toBe(applied.ai.model);
    expect(held.model).toEqual({ model: '' });
  });

  it('never applies an NCBI key through the settings object', () => {
    const { apply } = splitHeldSettings(withAi({ ncbiApiKey: 'secret' }), applied);

    expect(apply.ai.ncbiApiKey).toBe('');
  });
});
