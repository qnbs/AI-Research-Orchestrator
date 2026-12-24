/** What the app needs to know about the models of OpenRouter, and how the choice is narrowed. */
import { isFreeOpenRouterModel, OPENROUTER_FREE_ROUTER } from '../services/providers/modelCatalog';

export interface OpenRouterModel {
  id: string;
  name: string;
  contextLength: number;
  /** USD per 1M tokens, or null when OpenRouter names no fixed price. */
  price: { input: number; output: number } | null;
  /** Request parameters at least one provider of the model supports. */
  parameters: string[];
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

export const isFreeModel = ({ id, price }: OpenRouterModel): boolean =>
  isFreeOpenRouterModel(id) && price?.input === 0 && price.output === 0;

export const returnsJson = ({ parameters }: OpenRouterModel): boolean =>
  parameters.includes('response_format');

/** Shows a price only when it is one: routers report -1 because their price varies. */
function readPrice(pricing: unknown): OpenRouterModel['price'] {
  const { prompt, completion } = (pricing ?? {}) as { prompt?: unknown; completion?: unknown };
  if (typeof prompt !== 'string' || typeof completion !== 'string') return null;
  const [input, output] = [Number(prompt) * 1_000_000, Number(completion) * 1_000_000];
  return input >= 0 && output >= 0 ? { input, output } : null;
}

const isTextOnly = (architecture: unknown): boolean => {
  const { output_modalities: output } = (architecture ?? {}) as { output_modalities?: unknown };
  return !Array.isArray(output) || output.every((kind) => kind === 'text');
};

/** Reads the answer of `/api/v1/models`. Entries without the needed fields are left out. */
export function parseOpenRouterModels(body: unknown): OpenRouterModel[] {
  const data = (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  return data.flatMap((entry: Record<string, unknown> | null) => {
    if (typeof entry?.id !== 'string' || !isTextOnly(entry.architecture)) return [];
    // Batch variants answer much later, not in a conversation.
    if (entry.id.endsWith(':batch')) return [];
    const parameters = Array.isArray(entry.supported_parameters) ? entry.supported_parameters : [];
    return [
      {
        id: entry.id,
        name: typeof entry.name === 'string' ? entry.name : entry.id,
        contextLength: Number(entry.context_length) || 0,
        price: readPrice(entry.pricing),
        parameters: RELEVANT_PARAMETERS.filter((name) => parameters.includes(name)),
        ...(typeof entry.expiration_date === 'string' ? { expiresOn: entry.expiration_date } : {}),
      },
    ];
  });
}

/** The random router comes after the fixed free models, unknown prices come last. */
const rank = (model: OpenRouterModel): number => {
  if (model.id === OPENROUTER_FREE_ROUTER) return 1;
  if (isFreeModel(model)) return 0;
  return model.price ? 2 : 3;
};

export function filterOpenRouterModels(
  models: readonly OpenRouterModel[],
  { search, freeOnly, jsonOnly, minContext, maxPrice }: ModelFilter,
): OpenRouterModel[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return models
    .filter((model) => {
      const text = `${model.name} ${model.id}`.toLowerCase();
      return (
        words.every((word) => text.includes(word)) &&
        (!freeOnly || isFreeModel(model)) &&
        (!jsonOnly || returnsJson(model)) &&
        model.contextLength >= minContext &&
        (maxPrice === null || (model.price !== null && model.price.output <= maxPrice))
      );
    })
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.price?.output ?? 0) - (b.price?.output ?? 0) ||
        b.contextLength - a.contextLength,
    );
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
