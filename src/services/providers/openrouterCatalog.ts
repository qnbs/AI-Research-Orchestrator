/**
 * The live model list of OpenRouter (ADR 0010, decision 6). The list is public, so it is loaded
 * without the key and only this version is stored. With a key OpenRouter also says which models
 * the account may use; that answer stays in memory and is only used for exactly that key.
 */
import { fetchWithExternalPolicy } from '../../lib/externalFetch';
import { parseOpenRouterModels, type OpenRouterModel } from '../../lib/openRouterModels';
import { getProviderApiKey } from '../apiKeyService';

const MODELS_URL = 'https://openrouter.ai/api/v1/models';
const STORAGE_KEY = 'aro-openrouter-models';
const FRESH_FOR_MS = 24 * 60 * 60_000;
const TIMEOUT_MS = 20_000;

interface PublicList {
  loadedAt: number;
  models: OpenRouterModel[];
}

export interface OpenRouterCatalog extends PublicList {
  /** Models the account behind the stored key may use, or null when that is not known. */
  allowed: ReadonlySet<string> | null;
}

let publicList: PublicList | null = null;
let accountList: { key: string; loadedAt: number; allowed: ReadonlySet<string> } | null = null;

const isFresh = (list: { loadedAt: number } | null): boolean => {
  const age = list ? Date.now() - list.loadedAt : -1;
  return age >= 0 && age < FRESH_FOR_MS;
};

const isModel = (model: Partial<OpenRouterModel> | null): boolean =>
  typeof model?.id === 'string' && Array.isArray(model.parameters);

const isFilled = (models: unknown): boolean =>
  Array.isArray(models) && models.length > 0 && models.every(isModel);

function readStored(): PublicList | null {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as PublicList | null;
    return typeof stored?.loadedAt === 'number' && isFilled(stored.models) ? stored : null;
  } catch {
    return null;
  }
}

function store(list: PublicList): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Without storage the list is loaded again after a restart.
  }
}

async function requestModels(
  url: string,
  signal: AbortSignal | undefined,
  key?: string,
): Promise<OpenRouterModel[]> {
  const response = await fetchWithExternalPolicy(
    url,
    { signal, ...(key ? { headers: { Authorization: `Bearer ${key}` } } : {}) },
    { timeoutMs: TIMEOUT_MS },
  );
  if (!response.ok) throw new Error(`OpenRouter model list: HTTP ${response.status}`);
  const models = parseOpenRouterModels(await response.json());
  if (models.length === 0) throw new Error('OpenRouter model list: no models');
  return models;
}

async function loadPublicList(signal?: AbortSignal): Promise<PublicList> {
  publicList ??= readStored();
  if (publicList && isFresh(publicList)) return publicList;
  try {
    publicList = { loadedAt: Date.now(), models: await requestModels(MODELS_URL, signal) };
    store(publicList);
  } catch (error) {
    // An old list is still better than none; the caller sees its date.
    if (!publicList || signal?.aborted) throw error;
  }
  return publicList;
}

/**
 * What the privacy settings and guardrails of the account leave (checked 2026-12-24):
 * https://openrouter.ai/docs/api/api-reference/models/list-models-filtered-by-user-provider-preferences-privacy-settings-and-guardrails
 */
async function requestAllowed(key: string, signal?: AbortSignal): Promise<typeof accountList> {
  try {
    const models = await requestModels(`${MODELS_URL}/user`, signal, key);
    return { key, loadedAt: Date.now(), allowed: new Set(models.map(({ id }) => id)) };
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

async function loadAllowed(signal?: AbortSignal): Promise<ReadonlySet<string> | null> {
  const key = await getProviderApiKey('openrouter');
  if (accountList?.key !== key || !isFresh(accountList)) {
    accountList = null;
    accountList = key ? await requestAllowed(key, signal) : null;
  }
  return accountList?.allowed ?? null;
}

export async function loadOpenRouterCatalog(signal?: AbortSignal): Promise<OpenRouterCatalog> {
  const list = await loadPublicList(signal);
  return { ...list, allowed: await loadAllowed(signal) };
}

/** What the public list last said about a model. Sends nothing. */
export function knownOpenRouterModel(id: string): OpenRouterModel | undefined {
  publicList ??= readStored();
  return publicList?.models.find((model) => model.id === id.trim());
}

/** ISO date of the list that `knownOpenRouterModel` reads. */
export const openRouterListDate = (): string | undefined =>
  publicList ? new Date(publicList.loadedAt).toISOString().slice(0, 10) : undefined;

/** Test helper: forgets what is in memory, as after a restart. */
export function reloadOpenRouterCatalogForTests(): void {
  publicList = null;
  accountList = null;
}
