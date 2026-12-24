import { describe, expect, it } from 'vitest';
import {
  curatedModelsForProvider,
  RETIRED_MODEL_IDS,
  successorOfRetiredModel,
} from '../services/providers/modelCatalog';
import { resolveProviderRateQuote, computeUsdFromRates } from './providerPricing';

describe('resolveProviderRateQuote', () => {
  it('costs nothing locally', () => {
    expect(resolveProviderRateQuote('heuristic', 'local')).toMatchObject({ inputPer1M: 0 });
    expect(resolveProviderRateQuote('ollama', 'llama3.1:8b')).toMatchObject({ outputPer1M: 0 });
  });

  it.each([
    ['gemini', 'gemini-helium', 1.5, 7.5],
    ['openai', 'gpt-6.2-sol', 2, 10],
    ['openai', 'gpt-6-luna', 0.1, 0.5],
    ['anthropic', 'claude-sonnet-5-6', 2, 10],
    ['anthropic', 'claude-opus-5-6', 4, 20],
    ['anthropic', 'claude-haiku-4-5-20251001', 1, 5],
  ] as const)('knows the price of %s %s', (provider, model, inputPer1M, outputPer1M) => {
    expect(resolveProviderRateQuote(provider, model)).toMatchObject({ inputPer1M, outputPer1M });
  });

  it('knows the price of every recommended and every successor model', () => {
    for (const provider of ['gemini', 'openai', 'anthropic'] as const) {
      const { defaultModel, modelSuggestions } = curatedModelsForProvider(provider);
      for (const model of [defaultModel, ...modelSuggestions]) {
        expect(resolveProviderRateQuote(provider, model), model).not.toBeNull();
      }
    }
    for (const id of RETIRED_MODEL_IDS) {
      const model = successorOfRetiredModel(id)!;
      const provider = /^gemini/.test(model)
        ? 'gemini'
        : /^claude/.test(model)
          ? 'anthropic'
          : 'openai';
      expect(resolveProviderRateQuote(provider, model), model).not.toBeNull();
    }
  });

  it('does not guess a price from a similar name', () => {
    expect(resolveProviderRateQuote('gemini', 'gemini-9-flash')).toBeNull();
    expect(resolveProviderRateQuote('anthropic', 'claude-sonnet-9')).toBeNull();
    expect(resolveProviderRateQuote('openai', 'constructor')).toBeNull();
  });

  it('returns null for unknown custom model strings', () => {
    expect(resolveProviderRateQuote('openai', 'my-private-finetune-v9')).toBeNull();
  });
});

describe('computeUsdFromRates', () => {
  it('computes USD from per-million rates', () => {
    const rate = resolveProviderRateQuote('gemini', 'gemini-3.5-flash-lite');
    expect(rate).not.toBeNull();
    if (!rate) {
      throw new Error('expected gemini flash rate quote');
    }
    const usd = computeUsdFromRates(1_000_000, 1_000_000, rate);
    expect(usd).toBeCloseTo(2.8, 5);
  });
});
