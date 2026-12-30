/** What the app needs to know about the models of OpenRouter, and how the choice is narrowed. */
import { isFreeOpenRouterModel, OPENROUTER_FREE_ROUTER } from '../services/providers/modelCatalog';
import type { ThinkingEffort } from '../services/providers/types';

export interface OpenRouterModel {
  id: string;
  name: string;
  contextLength: number;
  /** Longest answer in tokens, when OpenRouter names it. */
  maxOutput?: number;
  /** USD per 1M tokens, or null when OpenRouter names no fixed price. */
  price: { input: number; output: number } | null;
  /** Request parameters at least one provider of the model supports. */
  parameters: string[];
  /** Thinking levels the app can ask for, weakest first; missing when there is no choice. */
  efforts?: ThinkingEffort[];
  /** ISO date on which OpenRouter removes the model. */
  expiresOn?: string;
}

export interface ModelFilter {
  search: string;
  freeOnly: boolean;
  /** Searches, ranking and insights need JSON. */
  jsonOnly: boolean;
  minContext: number;
  /** USD per 1M output tokens. */
  maxPrice: number | null;
}

const RELEVANT_PARAMETERS = ['response_format', 'structured_outputs', 'temperature', 'reasoning'];

export const costsNothing = ({ price }: OpenRouterModel): boolean =>
  price?.input === 0 && price.output === 0;

export const isFreeModel = (model: OpenRouterModel): boolean =>
  isFreeOpenRouterModel(model.id) && costsNothing(model);

export const returnsJson = ({ parameters }: OpenRouterModel): boolean =>
  parameters.includes('response_format');

/** Whole micro-dollars: 0.00000015 USD per token are 0.15 USD per million, not 0.149999. */
const perMillion = (perToken: string): number =>
  Math.round(Number(perToken) * 1_000_000 * 1_000_000) / 1_000_000;

/** Shows a price only when it is one: routers report -1 because their price varies. */
function readPrice(pricing: unknown): OpenRouterModel['price'] {
  const { prompt, completion } = (pricing ?? {}) as { prompt?: unknown; completion?: unknown };
  if (typeof prompt !== 'string' || typeof completion !== 'string') return null;
  const [input, output] = [perMillion(prompt), perMillion(completion)];
  return input >= 0 && output >= 0 ? { input, output } : null;
}

const EFFORTS: readonly ThinkingEffort[] = ['low', 'medium', 'high'];

/** `supported_efforts: null` means every level; without the field there is no choice. */
function readEfforts(reasoning: unknown): Pick<OpenRouterModel, 'efforts'> {
  const { supported_efforts: supported } = (reasoning ?? {}) as { supported_efforts?: unknown };
  if (supported === null) return { efforts: [...EFFORTS] };
  if (!Array.isArray(supported)) return {};
  return { efforts: EFFORTS.filter((level) => supported.includes(level)) };
}

function readMaxOutput(provider: unknown): Pick<OpenRouterModel, 'maxOutput'> {
  const { max_completion_tokens: maxOutput } = (provider ?? {}) as {
    max_completion_tokens?: unknown;
  };
  return typeof maxOutput === 'number' && maxOutput > 0 ? { maxOutput } : {};
}

const isTextOnly = (architecture: unknown): boolean => {
  const { output_modalities: output } = (architecture ?? {}) as { output_modalities?: unknown };
  return !Array.isArray(output) || output.every((kind) => kind === 'text');
};

/** Batch variants answer much later, not in a conversation. */
const isUsable = (entry: Record<string, unknown> | null): entry is { id: string } =>
  typeof entry?.id === 'string' && !entry.id.endsWith(':batch') && isTextOnly(entry.architecture);

const readParameters = (supported: unknown): string[] =>
  Array.isArray(supported) ? RELEVANT_PARAMETERS.filter((name) => supported.includes(name)) : [];

function readModel(entry: { id: string } & Record<string, unknown>): OpenRouterModel {
  const { id, name, expiration_date: expiresOn } = entry;
  return {
    id,
    name: typeof name === 'string' ? name : id,
    contextLength: Number(entry.context_length) || 0,
    price: readPrice(entry.pricing),
    parameters: readParameters(entry.supported_parameters),
    ...readEfforts(entry.reasoning),
    ...readMaxOutput(entry.top_provider),
    ...(typeof expiresOn === 'string' ? { expiresOn } : {}),
  };
}

/** Reads the answer of `/api/v1/models`. Entries without the needed fields are left out. */
export function parseOpenRouterModels(body: unknown): OpenRouterModel[] {
  const data = (body as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? data.filter(isUsable).map(readModel) : [];
}

/** The random router comes after the fixed free models, unknown prices come last. */
const rank = (model: OpenRouterModel): number => {
  if (model.id === OPENROUTER_FREE_ROUTER) return 1;
  if (isFreeModel(model)) return 0;
  return model.price ? 2 : 3;
};

/** Free first, then the cheapest, then the longest context. */
const byPrice = (a: OpenRouterModel, b: OpenRouterModel): number =>
  rank(a) - rank(b) ||
  (a.price?.output ?? 0) - (b.price?.output ?? 0) ||
  b.contextLength - a.contextLength;

const costsAtMost = ({ price }: OpenRouterModel, limit: number | null): boolean =>
  limit === null || (price !== null && price.output <= limit);

export function filterOpenRouterModels(
  models: readonly OpenRouterModel[],
  { search, freeOnly, jsonOnly, minContext, maxPrice }: ModelFilter,
): OpenRouterModel[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const isFound = ({ name, id }: OpenRouterModel) => {
    const text = `${name} ${id}`.toLowerCase();
    return words.every((word) => text.includes(word));
  };
  const conditions: ((model: OpenRouterModel) => boolean)[] = [
    isFound,
    (model) => !freeOnly || isFreeModel(model),
    (model) => !jsonOnly || returnsJson(model),
    ({ contextLength }) => contextLength >= minContext,
    (model) => costsAtMost(model, maxPrice),
  ];
  return models.filter((model) => conditions.every((fits) => fits(model))).sort(byPrice);
}

/** Fixed free models with JSON output that can take the place of a missing one. */
export const freeAlternatives = (
  models: readonly OpenRouterModel[],
  current: string,
  recommended: readonly string[],
): OpenRouterModel[] => {
  const usable = models.filter(
    (model) =>
      isFreeModel(model) &&
      returnsJson(model) &&
      model.id !== current &&
      model.id !== OPENROUTER_FREE_ROUTER &&
      !model.id.startsWith('~'),
  );
  const position = ({ id }: OpenRouterModel) => {
    const index = recommended.indexOf(id);
    return index < 0 ? recommended.length : index;
  };
  return usable
    .sort((a, b) => position(a) - position(b) || b.contextLength - a.contextLength)
    .slice(0, 3);
};
