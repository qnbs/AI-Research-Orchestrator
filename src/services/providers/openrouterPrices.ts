/** What a model of OpenRouter costs, as far as the public model list tells. */
import type { OpenRouterModel } from '../../lib/openRouterModels';
import { LONGEST_ANSWER_TOKENS } from '../../lib/runMeter';
import { isFreeOpenRouterModel } from './modelCatalog';
import { isOpenRouterListFresh, knownOpenRouterModel, loadPublicList } from './openrouterCatalog';

/** USD per 1M tokens. */
type Price = OpenRouterModel['price'];

const FREE: Price = { input: 0, output: 0 };

/** The endings `:floor` and `:nitro` only sort the providers; model and price stay the same. */
const listed = (model: string): OpenRouterModel | undefined =>
  knownOpenRouterModel(model.trim().replace(/:(?:floor|nitro)$/, ''));

const listedPrice = (model: string): Price => listed(model)?.price ?? null;

const SHORT_ANSWER_TOKENS = 1_500;

/**
 * The longest answer to ask for after `input` tokens. OpenRouter only asks providers that
 * support an answer of the requested length, and input and answer share the context:
 * https://openrouter.ai/docs/guides/routing/provider-selection (checked 2026-12-30).
 * The input is an estimate, so a quarter more is kept free for it. When that leaves no room, a
 * short answer is asked for and OpenRouter decides.
 */
export function longestOpenRouterAnswer(model: string, input: number): number {
  const { contextLength = 0, maxOutput = Infinity } = listed(model) ?? {};
  const room = contextLength > 0 ? contextLength - Math.ceil(input * 1.25) : Infinity;
  return Math.min(LONGEST_ANSWER_TOKENS, maxOutput, Math.max(SHORT_ANSWER_TOKENS, room));
}

/** Null without a list of today. Sends nothing. */
export function currentOpenRouterPrice(model: string): Price {
  if (isFreeOpenRouterModel(model)) return FREE;
  const price = listedPrice(model);
  return isOpenRouterListFresh() ? price : null;
}

/** Loads the list first when it is missing or old. */
export async function loadOpenRouterPrice(model: string, signal?: AbortSignal): Promise<Price> {
  if (!isFreeOpenRouterModel(model)) {
    await loadPublicList(signal).catch((error: unknown) => {
      if (signal?.aborted) throw error;
    });
  }
  return currentOpenRouterPrice(model);
}

/**
 * The model is free by its name or in the last known list, also in an old one: a request that
 * must not cost anything is refused rather than charged. The choice itself is `freeModel` in
 * the settings, because a newer list may already have a price.
 */
export function isChosenAsFree(model: string): boolean {
  if (isFreeOpenRouterModel(model)) return true;
  const price = listedPrice(model);
  return price?.input === 0 && price.output === 0;
}
