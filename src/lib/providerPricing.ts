/** List prices of the vendors, for the cost estimate before a run. Not billing data. */

import { isFreeOpenRouterModel, withoutModelDate } from '../services/providers/modelCatalog';
import { knownOpenRouterModel, openRouterListDate } from '../services/providers/openrouterCatalog';
import type { AIProviderSelection } from '../services/providers/types';

export type PricingConfidence = 'known' | 'unknown';

export type ProviderRateQuote = {
  inputPer1M: number;
  outputPer1M: number;
  source: string;
  asOf: string;
};

/** Last check of all prices against the vendors' own pages (ISO date). */
const PRICES_VERIFIED_AT = '2026-12-23';

const SOURCES = {
  gemini: 'https://ai.google.dev/gemini-api/docs/pricing',
  openai: 'https://developers.openai.com/api/docs/pricing',
  anthropic: 'https://platform.claude.com/docs/en/about-claude/pricing',
} as const;

/**
 * USD per 1M input and output tokens. Standard tier and short prompts: the prompts of the app
 * stay far below the limits (100k to 272k tokens) above which some models cost more.
 */
const PRICES: Readonly<Record<keyof typeof SOURCES, Readonly<Record<string, [number, number]>>>> = {
  gemini: {
    'gemini-4-carbon': [4, 20],
    'gemini-4-neon': [3, 15],
    'gemini-4-hydrogen': [1.5, 7.5],
    'gemini-helium': [1.5, 7.5],
    // Half of this until 2026-12-31.
    'gemini-3.8-flash': [1.5, 7.5],
    'gemini-3.6-flash': [1.5, 7.5],
    'gemini-3.5-flash-lite': [0.3, 2.5],
    'gemini-3.1-pro-preview': [2, 12],
    'gemini-3.1-flash-lite': [0.25, 1.5],
    'gemini-3-flash-preview': [0.5, 3],
    'gemini-2.5-flash-lite': [0.1, 0.4],
  },
  openai: {
    'gpt-6.3-astra': [8, 40],
    'gpt-6.2-astra': [8, 40],
    'gpt-6.2-sol': [2, 10],
    'gpt-6.1-sol': [2, 10],
    'gpt-6.1-terra': [1, 5],
    'gpt-6-astra': [10, 50],
    'gpt-6-sol': [2, 10],
    'gpt-6-luna': [0.1, 0.5],
    'gpt-5.6-sol': [5, 30],
    'gpt-5.6-terra': [2, 12],
    'gpt-5.6-luna': [0.2, 1.2],
    'gpt-5.5': [5, 30],
    'gpt-5.4': [2.5, 15],
    'gpt-5.4-mini': [0.75, 4.5],
    'gpt-5.4-nano': [0.2, 1.25],
  },
  anthropic: {
    'claude-fable-5-2': [8, 40],
    'claude-fable-5-1': [10, 50],
    'claude-fable-5': [10, 50],
    'claude-opus-5-6': [4, 20],
    'claude-opus-5-5': [4, 20],
    'claude-opus-5': [5, 25],
    'claude-opus-4-8': [5, 25],
    'claude-opus-4-7': [5, 25],
    'claude-opus-4-6': [5, 25],
    'claude-sonnet-5-6': [2, 10],
    'claude-sonnet-5-5': [2, 10],
    'claude-sonnet-5': [2, 10],
    'claude-sonnet-4-6': [3, 15],
    'claude-haiku-5-5': [0.1, 0.5],
    'claude-haiku-4-5': [1, 5],
  },
};

/** The list price of a model, or null when it is not known. */
export function resolveProviderRateQuote(
  provider: AIProviderSelection,
  model: string,
): ProviderRateQuote | null {
  if (provider === 'heuristic' || provider === 'ollama') {
    return {
      inputPer1M: 0,
      outputPer1M: 0,
      source: 'Local inference — no vendor API billing',
      asOf: PRICES_VERIFIED_AT,
    };
  }
  if (provider === 'openrouter') {
    // Free models are sent with a price limit of zero. All others need the list of the day.
    const price = isFreeOpenRouterModel(model)
      ? { input: 0, output: 0 }
      : knownOpenRouterModel(model)?.price;
    if (!price) return null;
    return {
      inputPer1M: price.input,
      outputPer1M: price.output,
      source: 'https://openrouter.ai/api/v1/models',
      asOf: openRouterListDate() ?? PRICES_VERIFIED_AT,
    };
  }
  const name = withoutModelDate(model);
  const prices = PRICES[provider];
  if (!Object.hasOwn(prices, name)) return null;
  const [inputPer1M, outputPer1M] = prices[name];
  return { inputPer1M, outputPer1M, source: SOURCES[provider], asOf: PRICES_VERIFIED_AT };
}

export function computeUsdFromRates(
  inputTokens: number,
  outputTokens: number,
  rate: ProviderRateQuote,
): number {
  return (
    (inputTokens / 1_000_000) * rate.inputPer1M + (outputTokens / 1_000_000) * rate.outputPer1M
  );
}
