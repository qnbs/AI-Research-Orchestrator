import { describe, expect, it } from 'vitest';
import { getInputTokenBudget } from '../../lib/promptBudget';
import { AI_PROVIDERS } from './provider';
import {
  acceptsTemperature,
  MODEL_CATALOG_VERIFIED_AT,
  RETIRED_MODEL_IDS,
  curatedModelsForProvider,
  successorOfRetiredModel,
} from './modelCatalog';
import type { AIProviderId } from './types';

const CLOUD_CURATED: AIProviderId[] = ['gemini', 'openai', 'anthropic', 'openrouter'];

describe('modelCatalog', () => {
  it.each<[AIProviderId, string, number]>([
    ['gemini', 'gemini-helium', 16_000],
    ['gemini', 'gemini-4-neon', 28_000],
    ['openai', 'gpt-6.2-sol', 28_000],
    ['openai', 'gpt-6.1-terra', 16_000],
    ['openai', 'gpt-6-luna', 16_000],
  ])('gives %s %s a prompt budget for its size', (provider, model, budget) => {
    expect(getInputTokenBudget(provider, model)).toBe(budget);
  });

  it('records a verification date', () => {
    expect(MODEL_CATALOG_VERIFIED_AT).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('keeps retired IDs out of curated defaults and suggestions', () => {
    for (const provider of CLOUD_CURATED) {
      const { defaultModel, modelSuggestions } = curatedModelsForProvider(provider);
      expect(RETIRED_MODEL_IDS.has(defaultModel)).toBe(false);
      for (const id of modelSuggestions) {
        expect(RETIRED_MODEL_IDS.has(id)).toBe(false);
      }
    }
  });

  it('matches AI_PROVIDERS curated fields', () => {
    for (const provider of CLOUD_CURATED) {
      const catalog = curatedModelsForProvider(provider);
      const meta = AI_PROVIDERS[provider];
      expect(meta.defaultModel).toBe(catalog.defaultModel);
      expect(meta.modelSuggestions).toEqual([...catalog.modelSuggestions]);
    }
  });

  it('blocks known retired IDs from re-entering the blocklist test set', () => {
    expect(RETIRED_MODEL_IDS.has('claude-opus-4-1')).toBe(true);
    expect(RETIRED_MODEL_IDS.has('gemini-2.0-flash')).toBe(true);
    expect(RETIRED_MODEL_IDS.has('gemini-3-pro-preview')).toBe(true);
    expect(RETIRED_MODEL_IDS.has('claude-sonnet-4')).toBe(true);
  });

  it('names an available successor for every retired model', () => {
    for (const id of RETIRED_MODEL_IDS) {
      const successor = successorOfRetiredModel(id);
      expect(successor, id).toBeTruthy();
      expect(RETIRED_MODEL_IDS.has(successor!), id).toBe(false);
    }
    expect(successorOfRetiredModel('claude-sonnet-4-5-20250929')).toBe('claude-sonnet-5-6');
    expect(successorOfRetiredModel('gpt-5-custom-preview')).toBeUndefined();
    // Google limits it to existing users but has not retired it.
    expect(successorOfRetiredModel('gemini-2.5-flash-lite')).toBeUndefined();
    expect(successorOfRetiredModel('constructor')).toBeUndefined();
    expect(successorOfRetiredModel('gpt-5', 'anthropic')).toBeUndefined();
    expect(successorOfRetiredModel('gpt-5', 'openai')).toBe('gpt-6.2-sol');
    expect(successorOfRetiredModel('gpt-4o-2024-05-13')).toBe('gpt-5.6-sol');
    expect(successorOfRetiredModel('gpt-4o-2024-08-06')).toBe('gpt-6-luna');
    // Opus 5.6 would need 30-day data retention.
    expect(successorOfRetiredModel('claude-opus-4-5-20251101')).toBe('claude-opus-5-5');
  });

  it.each([
    ['gemini', 'gemini-helium', false],
    ['gemini', 'gemini-4-neon', false],
    ['gemini', 'gemini-3.6-flash', false],
    ['gemini', 'gemini-3.5-flash-lite', false],
    ['gemini', 'gemini-3.1-flash-lite', true],
    ['anthropic', 'claude-sonnet-5-6', false],
    ['anthropic', 'claude-opus-4-7', false],
    ['anthropic', 'claude-opus-4-6', true],
    ['anthropic', 'claude-haiku-4-5-20251001', true],
    ['openai', 'gpt-6-luna', false],
    ['openai', 'openai/gpt-6.2-sol', false],
    ['openai', 'o3', false],
    ['openai', 'gpt-4o-mini', true],
    ['openai', 'gpt-oss-20b', true],
    ['ollama', 'llama3.1:8b', true],
    ['heuristic', 'local', false],
  ] as const)('%s %s accepts a temperature: %s', (provider, model, expected) => {
    expect(acceptsTemperature(provider, model)).toBe(expected);
  });
});
