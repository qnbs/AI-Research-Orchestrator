import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../store/slices/settingsSlice';
import { getProviderMeta } from '../services/providers/provider';
import { normalizeAiSettingsAfterImport } from './settingsImport';

describe('normalizeAiSettingsAfterImport', () => {
  const openAiBefore = {
    ...defaultSettings.ai,
    provider: 'openai' as const,
    model: 'gpt-6.2-sol',
  };

  it('preserves OpenAI model IDs when provider+model are imported', () => {
    const result = normalizeAiSettingsAfterImport(
      { ...openAiBefore, model: 'gpt-6-luna' },
      { provider: 'openai', model: 'gpt-6-luna' },
      openAiBefore,
    );
    expect(result.provider).toBe('openai');
    expect(result.model).toBe('gpt-6-luna');
  });

  it('keeps current provider/model on temperature-only partial import', () => {
    const merged = { ...openAiBefore, temperature: 0.5 };
    const result = normalizeAiSettingsAfterImport(merged, { temperature: 0.5 }, openAiBefore);
    expect(result.provider).toBe('openai');
    expect(result.model).toBe('gpt-6.2-sol');
    expect(result.temperature).toBe(0.5);
  });

  it('defaults model when import explicitly switches provider without model', () => {
    const merged = { ...openAiBefore, provider: 'anthropic' as const };
    const result = normalizeAiSettingsAfterImport(merged, { provider: 'anthropic' }, openAiBefore);
    expect(result.provider).toBe('anthropic');
    expect(result.model).toBe('claude-sonnet-5-6');
  });

  it('keeps a blank imported model blank, so that it is held and reported', () => {
    const merged = { ...openAiBefore, model: '' };
    const result = normalizeAiSettingsAfterImport(merged, { model: '' }, openAiBefore);
    expect(result.provider).toBe('openai');
    expect(result.model).toBe('');
  });

  it('uses the default model when a provider switch comes with a blank model', () => {
    const imported = { provider: 'anthropic' as const, model: ' ' };
    const result = normalizeAiSettingsAfterImport(
      { ...openAiBefore, ...imported },
      imported,
      openAiBefore,
    );
    expect(result.model).toBe(getProviderMeta('anthropic').defaultModel);
  });

  it('rejects unknown imported provider and keeps the active provider/model', () => {
    const result = normalizeAiSettingsAfterImport(
      { ...openAiBefore, provider: 'gemini' as const, model: 'custom-model' },
      { provider: 'unknown-vendor' as 'gemini', model: 'custom-model' },
      openAiBefore,
    );
    expect(result.provider).toBe('openai');
    expect(result.model).toBe('custom-model');
  });

  it('replaces a retired model of an older backup, but not on a custom endpoint', () => {
    const imported = { provider: 'anthropic' as const, model: 'claude-sonnet-4-5' };
    const merged = { ...openAiBefore, ...imported };
    expect(normalizeAiSettingsAfterImport(merged, imported, openAiBefore).model).toBe(
      'claude-sonnet-5-6',
    );
    const custom = { ...imported, customBaseUrl: 'https://example.org/v1' };
    expect(
      normalizeAiSettingsAfterImport({ ...merged, ...custom }, custom, openAiBefore).model,
    ).toBe('claude-sonnet-4-5');
  });

  it('maps foreign explicit model ids to the provider default on gemini', () => {
    const geminiBefore = {
      ...defaultSettings.ai,
      provider: 'gemini' as const,
      model: 'gemini-helium',
    };
    const result = normalizeAiSettingsAfterImport(
      { ...geminiBefore, model: 'gpt-6.2-sol' },
      { model: 'gpt-6.2-sol' },
      geminiBefore,
    );
    expect(result.model).toBe(getProviderMeta('gemini').defaultModel);
  });

  it('forces heuristic model to local', () => {
    const result = normalizeAiSettingsAfterImport(
      { ...openAiBefore, provider: 'heuristic' as const, model: 'custom' },
      { provider: 'heuristic', model: 'custom' },
      openAiBefore,
    );
    expect(result.model).toBe('local');
  });
});

describe('normalizeAiSettingsAfterImport endpoint', () => {
  const before = {
    ...defaultSettings.ai,
    provider: 'ollama' as const,
    customBaseUrl: 'http://localhost:11434',
    approvedEndpointOrigin: 'http://localhost:11434',
  };

  const openAiBefore = { ...defaultSettings.ai, provider: 'openai' as const, model: 'gpt-6.2-sol' };

  it('drops the previous endpoint when the import switches the provider', () => {
    const imported = { provider: 'openai' as const };
    const result = normalizeAiSettingsAfterImport({ ...before, ...imported }, imported, before);

    expect(result.customBaseUrl).toBe('');
    expect(result.approvedEndpointOrigin).toBe('');
  });

  it('keeps the endpoint when the provider stays', () => {
    const imported = { temperature: 0.5 };
    const result = normalizeAiSettingsAfterImport({ ...before, ...imported }, imported, before);

    expect(result.customBaseUrl).toBe(before.customBaseUrl);
  });

  it('never takes an endpoint approval from the imported file', () => {
    const imported = {
      provider: 'openai' as const,
      customBaseUrl: 'https://openrouter.ai/api/v1',
      approvedEndpointOrigin: 'https://openrouter.ai',
    };
    const result = normalizeAiSettingsAfterImport(
      { ...openAiBefore, ...imported },
      imported,
      openAiBefore,
    );

    expect(result.customBaseUrl).toBe('https://openrouter.ai/api/v1');
    expect(result.approvedEndpointOrigin).toBe('');
  });

  it('keeps an approval the user already gave for the same provider', () => {
    const approved = {
      ...openAiBefore,
      customBaseUrl: 'https://openrouter.ai/api/v1',
      approvedEndpointOrigin: 'https://openrouter.ai',
    };
    const imported = {
      customBaseUrl: 'https://openrouter.ai/api/v1',
      approvedEndpointOrigin: 'https://elsewhere.example',
    };
    const result = normalizeAiSettingsAfterImport({ ...approved, ...imported }, imported, approved);

    expect(result.approvedEndpointOrigin).toBe('https://openrouter.ai');
  });

  it('keeps the model while the custom endpoint from before may stay in use', () => {
    const approved = {
      ...openAiBefore,
      customBaseUrl: 'https://openrouter.ai/api/v1',
      approvedEndpointOrigin: 'https://openrouter.ai',
    };
    const imported = { model: 'gpt-5', customBaseUrl: 'https://api.openai.com/v1' };
    const result = normalizeAiSettingsAfterImport({ ...approved, ...imported }, imported, approved);

    expect(result.model).toBe('gpt-5');
  });

  it('replaces a retired Gemini model although an unused address is stored', () => {
    const imported = {
      provider: 'gemini' as const,
      model: 'gemini-2.0-flash',
      customBaseUrl: 'https://openrouter.ai/api/v1',
    };
    const result = normalizeAiSettingsAfterImport(
      { ...openAiBefore, ...imported },
      imported,
      openAiBefore,
    );

    expect(result.model).toBe('gemini-3.6-flash');
  });

  it('keeps a free choice protected when the file names another free model', () => {
    const rules = { dataCollection: 'deny', zdr: false, maxRunUsd: null } as const;
    const before = {
      ...defaultSettings.ai,
      provider: 'openrouter' as const,
      model: 'a/promo',
      openRouter: { ...rules, freeModel: 'a/promo' },
    };
    const openRouter = { ...rules, freeModel: 'b/other' };
    const onlyRules = normalizeAiSettingsAfterImport(
      { ...before, openRouter },
      { openRouter },
      before,
    );
    expect(onlyRules).toMatchObject({ model: 'a/promo', openRouter: { freeModel: 'a/promo' } });
    const imported = { model: 'b/other', openRouter };
    const withModel = normalizeAiSettingsAfterImport({ ...before, ...imported }, imported, before);
    expect(withModel).toMatchObject({ model: 'b/other', openRouter: { freeModel: 'b/other' } });
  });
});
