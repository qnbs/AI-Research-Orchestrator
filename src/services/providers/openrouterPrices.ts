/** What a model of OpenRouter costs, as far as the public model list tells. */
import type { OpenRouterModel } from '../../lib/openRouterModels';
import { isFreeOpenRouterModel } from './modelCatalog';
import { isOpenRouterListFresh, knownOpenRouterModel, loadPublicList } from './openrouterCatalog';

/** USD per 1M tokens. */
type Price = OpenRouterModel['price'];

const FREE: Price = { input: 0, output: 0 };

/** The endings `:floor` and `:nitro` only sort the providers; model and price stay the same. */
const listedPrice = (model: string): Price =>
  knownOpenRouterModel(model.trim().replace(/:(?:floor|nitro)$/, ''))?.price ?? null;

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
 * The user chose this model as free. An old list counts too: a request that must not cost
 * anything is refused once the model has a price, instead of being charged.
 */
export function isChosenAsFree(model: string): boolean {
  if (isFreeOpenRouterModel(model)) return true;
  const price = listedPrice(model);
  return price?.input === 0 && price.output === 0;
}
