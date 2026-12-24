import type { AIProviderId, ThinkingEffort } from './types';

/** Last check of all names and rules below against the vendors' own pages (ISO date). */
export const MODEL_CATALOG_VERIFIED_AT = '2026-12-23';

/**
 * Models that a vendor shut down, is about to shut down or silently serves with another model,
 * each with the successor the vendor names.
 * - https://ai.google.dev/gemini-api/docs/deprecations
 * - https://platform.claude.com/docs/en/about-claude/model-deprecations
 * - https://developers.openai.com/api/docs/deprecations
 */
const MODEL_SUCCESSORS: Readonly<Record<string, string>> = {
  'gemini-2.0-flash': 'gemini-3.6-flash',
  'gemini-2.0-flash-001': 'gemini-3.6-flash',
  'gemini-2.0-flash-lite': 'gemini-3.1-flash-lite',
  'gemini-2.0-flash-lite-001': 'gemini-3.1-flash-lite',
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-3.8-flash',
  'gemini-3-pro-preview': 'gemini-3.1-pro-preview',
  'gemini-3.1-flash-lite-preview': 'gemini-3.1-flash-lite',
  'gemini-3.5-flash': 'gemini-3.6-flash',
  'gemini-3.7-flash': 'gemini-3.8-flash',
  'gemini-4-argon': 'gemini-4-carbon',
  'claude-3-haiku': 'claude-haiku-4-5',
  'claude-3-5-haiku': 'claude-haiku-4-5',
  'claude-3-opus': 'claude-opus-4-8',
  'claude-3-5-sonnet': 'claude-sonnet-5-5',
  'claude-3-7-sonnet': 'claude-sonnet-5-5',
  'claude-opus-4': 'claude-opus-4-8',
  'claude-opus-4-1': 'claude-opus-4-8',
  // Anthropic also names Opus 5.6, but that one requires 30-day data retention.
  'claude-opus-4-5': 'claude-opus-5-5',
  'claude-sonnet-4': 'claude-sonnet-5-5',
  'claude-sonnet-4-5': 'claude-sonnet-5-6',
  'gpt-3.5-turbo': 'gpt-5.6-terra',
  'gpt-4': 'gpt-5.6-sol',
  'gpt-4-turbo': 'gpt-5.6-sol',
  'gpt-4o': 'gpt-6-luna',
  'gpt-4o-2024-05-13': 'gpt-5.6-sol',
  'gpt-4o-mini': 'gpt-6-luna',
  'gpt-4.1': 'gpt-6-luna',
  'gpt-4.1-mini': 'gpt-6-luna',
  'gpt-4.1-nano': 'gpt-5.6-luna',
  'gpt-5': 'gpt-6.2-sol',
  'gpt-5-mini': 'gpt-6.1-terra',
  'gpt-5-nano': 'gpt-6-luna',
  o1: 'gpt-5.6-sol',
  o3: 'gpt-6.2-sol',
  'o3-mini': 'gpt-5.6-sol',
  'o4-mini': 'gpt-5.6-terra',
};

export const RETIRED_MODEL_IDS: ReadonlySet<string> = new Set(Object.keys(MODEL_SUCCESSORS));

/** The model name without the date of a fixed version, as in `-20250929` or `-2025-08-07`. */
export const withoutModelDate = (model: string): string =>
  model.trim().replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, '');

const vendorOfModel = (model: string): AIProviderId => {
  if (model.startsWith('gemini-')) return 'gemini';
  return model.startsWith('claude-') ? 'anthropic' : 'openai';
};

/** The successor of a retired model, or undefined. Also knows names with a date, as in `-20250929`. */
export function successorOfRetiredModel(
  model: string,
  provider: AIProviderId = vendorOfModel(model.trim()),
): string | undefined {
  const exact = model.trim();
  const name = Object.hasOwn(MODEL_SUCCESSORS, exact) ? exact : withoutModelDate(exact);
  return Object.hasOwn(MODEL_SUCCESSORS, name) && vendorOfModel(name) === provider
    ? MODEL_SUCCESSORS[name]
    : undefined;
}

/**
 * Whether a model takes a `temperature`. Newer models think before they answer: Claude and GPT
 * reject the parameter, Gemini ignores it. They take a thinking effort instead.
 */
export function acceptsTemperature(provider: AIProviderId, model: string): boolean {
  // Gateways put the vendor in front, as in `openai/gpt-6.2-sol`.
  const name = model.trim().toLowerCase().split('/').at(-1) ?? '';
  if (provider === 'openrouter') {
    const vendor = vendorOfOpenRouterModel(model);
    return vendor === undefined || acceptsTemperature(vendor, name);
  }
  switch (provider) {
    case 'gemini':
      return /^gemini-(?:[12]\b|3-|3\.[0-4]|3\.5(?!-flash-lite))/.test(name);
    case 'anthropic':
      return /^claude-(?:3|(?:opus|sonnet|haiku)-(?:3|4(?:-[0-6])?(?:-\d{8})?$))/.test(name);
    case 'openai':
      return !/^(?:o\d|gpt-(?:[5-9]|\d{2}))/.test(name);
    // It writes its reports without a model.
    case 'heuristic':
      return false;
    default:
      return true;
  }
}

/** The vendor behind a model such as `openai/gpt-6.2-sol`, if this catalog knows its rules. */
function vendorOfOpenRouterModel(model: string): AIProviderId | undefined {
  const vendor = model.trim().toLowerCase().replace(/^~/, '').split('/')[0];
  if (vendor === 'google') return model.includes('gemini') ? 'gemini' : undefined;
  return vendor === 'openai' || vendor === 'anthropic' ? vendor : undefined;
}

/** Before Gemini 3, `thinkingLevel` is an error; those models get no thinking setting. */
export const acceptsThinkingLevel = (geminiModel: string): boolean =>
  !/^gemini-[12]\b/.test(geminiModel.trim());

export function assertCuratedModelsActive(modelIds: readonly string[], context: string): void {
  for (const id of modelIds) {
    if (RETIRED_MODEL_IDS.has(id)) {
      throw new Error(`${context}: retired model "${id}" must not be curated`);
    }
  }
}

export const GEMINI_DEFAULT_MODEL = 'gemini-helium';

export const GEMINI_MODEL_SUGGESTIONS: readonly string[] = [
  'gemini-helium',
  'gemini-4-neon',
  'gemini-3.5-flash-lite',
];

export const ANTHROPIC_DEFAULT_MODEL = 'claude-sonnet-5-6';

export const ANTHROPIC_MODEL_SUGGESTIONS: readonly string[] = [
  'claude-sonnet-5-6',
  'claude-opus-5-6',
  'claude-haiku-5-5',
];

export const OPENAI_DEFAULT_MODEL = 'gpt-6.2-sol';

export const OPENAI_MODEL_SUGGESTIONS: readonly string[] = [
  'gpt-6.2-sol',
  'gpt-6.1-terra',
  'gpt-6-luna',
];

/**
 * A fixed free model with JSON output. On 2026-12-24 it was the only general free text model in
 * OpenRouter's list of endpoints without data retention: https://openrouter.ai/api/v1/endpoints/zdr
 */
export const OPENROUTER_DEFAULT_MODEL = 'z-ai/glm-5.3:free';

/** Free models with JSON output, from https://openrouter.ai/api/v1/models (2026-12-24). */
export const OPENROUTER_MODEL_SUGGESTIONS: readonly string[] = [
  'z-ai/glm-5.3:free',
  'particle-ai/particle-1:free',
  'prime-intellect/intellect-4:free',
];

/**
 * The thinking levels of these models, weakest first, from the `reasoning.supported_efforts` field
 * of the same list (2026-12-24). Without a level GLM 5.3 and Intellect 4 think at `max`.
 */
const OPENROUTER_EFFORTS: Partial<Record<string, readonly ThinkingEffort[]>> = {
  'z-ai/glm-5.3:free': ['low', 'high'],
  'particle-ai/particle-1:free': ['low', 'medium', 'high'],
  'prime-intellect/intellect-4:free': ['low', 'high'],
};

/** The level to send, or undefined for a model whose levels are unknown. The live list wins. */
export function openRouterEffort(
  model: string,
  wanted: ThinkingEffort = 'low',
  listed?: { efforts?: readonly ThinkingEffort[] },
): ThinkingEffort | undefined {
  const levels = listed ? listed.efforts : OPENROUTER_EFFORTS[model.trim().toLowerCase()];
  return levels?.includes(wanted) ? wanted : levels?.[0];
}

/** Picks a free model at random, so it is never preselected. */
export const OPENROUTER_FREE_ROUTER = 'openrouter/free';

export const isFreeOpenRouterModel = (model: string): boolean => {
  const name = model.trim().toLowerCase();
  return name.endsWith(':free') || name === OPENROUTER_FREE_ROUTER;
};

export const OLLAMA_DEFAULT_MODEL = 'llama3.1:8b';

/** Sizes for ordinary computers, from https://ollama.com/library. */
export const OLLAMA_MODEL_SUGGESTIONS: readonly string[] = [
  'llama3.1:8b',
  'qwen3.5:9b',
  'gemma4:12b',
  'gpt-oss:20b',
  'mistral:7b',
];

/** The cheapest model of each vendor, for the connection test in Settings. */
export const CONNECTION_TEST_MODELS = {
  gemini: 'gemini-3.5-flash-lite',
  anthropic: 'claude-haiku-5-5',
  openai: 'gpt-6-luna',
} as const;

export function curatedModelsForProvider(provider: AIProviderId): {
  defaultModel: string;
  modelSuggestions: readonly string[];
} {
  switch (provider) {
    case 'gemini':
      return { defaultModel: GEMINI_DEFAULT_MODEL, modelSuggestions: GEMINI_MODEL_SUGGESTIONS };
    case 'anthropic':
      return {
        defaultModel: ANTHROPIC_DEFAULT_MODEL,
        modelSuggestions: ANTHROPIC_MODEL_SUGGESTIONS,
      };
    case 'openai':
      return { defaultModel: OPENAI_DEFAULT_MODEL, modelSuggestions: OPENAI_MODEL_SUGGESTIONS };
    case 'openrouter':
      return {
        defaultModel: OPENROUTER_DEFAULT_MODEL,
        modelSuggestions: OPENROUTER_MODEL_SUGGESTIONS,
      };
    case 'ollama':
      return {
        defaultModel: OLLAMA_DEFAULT_MODEL,
        modelSuggestions: OLLAMA_MODEL_SUGGESTIONS,
      };
    case 'heuristic':
      return { defaultModel: 'local', modelSuggestions: ['local'] };
    default: {
      const _exhaustive: never = provider;
      return _exhaustive;
    }
  }
}

assertCuratedModelsActive(GEMINI_MODEL_SUGGESTIONS, 'GEMINI_MODEL_SUGGESTIONS');
assertCuratedModelsActive([GEMINI_DEFAULT_MODEL], 'GEMINI_DEFAULT_MODEL');
assertCuratedModelsActive(ANTHROPIC_MODEL_SUGGESTIONS, 'ANTHROPIC_MODEL_SUGGESTIONS');
assertCuratedModelsActive([ANTHROPIC_DEFAULT_MODEL], 'ANTHROPIC_DEFAULT_MODEL');
assertCuratedModelsActive(OPENAI_MODEL_SUGGESTIONS, 'OPENAI_MODEL_SUGGESTIONS');
assertCuratedModelsActive([OPENAI_DEFAULT_MODEL], 'OPENAI_DEFAULT_MODEL');
assertCuratedModelsActive(Object.values(MODEL_SUCCESSORS), 'MODEL_SUCCESSORS');
assertCuratedModelsActive(Object.values(CONNECTION_TEST_MODELS), 'CONNECTION_TEST_MODELS');
