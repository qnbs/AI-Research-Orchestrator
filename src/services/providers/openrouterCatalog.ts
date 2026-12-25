/**
 * The live model list of OpenRouter (ADR 0010, decision 6). The list is public, so it is loaded
 * without the key and only this version is stored. With a key OpenRouter also says which models
 * the account may use; that answer stays in memory and is only used for exactly that key.
 */
import { withCircuitBreaker } from '../../lib/circuitBreaker';
import { fetchWithExternalPolicy } from '../../lib/externalFetch';
import { parseOpenRouterModels, type OpenRouterModel } from '../../lib/openRouterModels';
import { getProviderApiKey } from '../apiKeyService';
import { acceptsTemperature } from './modelCatalog';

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
  /** There is a key, but OpenRouter did not say what its account may use. */
  isUnchecked: boolean;
}

let publicList: PublicList | null = null;
const listeners = new Set<() => void>();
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

async function fetchList(url: string, signal?: AbortSignal, key?: string) {
  const headers = key ? { Authorization: `Bearer ${key}` } : undefined;
  const response = await fetchWithExternalPolicy(
    url,
    { signal, headers },
    { timeoutMs: TIMEOUT_MS },
  );
  return { status: response.status, body: response.ok ? await response.json() : null };
}

/** Each address has a breaker of its own, so a refused key never blocks the public list. */
async function requestModels(
  url: string,
  signal: AbortSignal | undefined,
  key?: string,
): Promise<OpenRouterModel[]> {
  const { status, body } = await withCircuitBreaker(
    key ? 'openrouter-account-models' : 'openrouter-models',
    () => fetchList(url, signal, key),
    // A refused key is an answer, not an outage: the next key must be checked at once.
    { isFailure: (result) => result.body === null && result.status !== 401 },
  );
  if (!Array.isArray(body?.data)) throw new Error(`OpenRouter model list: HTTP ${status}, no list`);
  return parseOpenRouterModels(body);
}

async function requestPublicList(signal?: AbortSignal): Promise<PublicList> {
  const models = await requestModels(MODELS_URL, signal);
  if (models.length === 0) throw new Error('OpenRouter model list: no models');
  return { loadedAt: Date.now(), models };
}

/** Fails only without any list; an old one is returned with its date. */
export async function loadPublicList(signal?: AbortSignal): Promise<PublicList> {
  publicList ??= readStored();
  if (publicList && isFresh(publicList)) return publicList;
  try {
    publicList = await requestPublicList(signal);
    store(publicList);
    listeners.forEach((listener) => listener());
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

async function loadAllowed(
  signal?: AbortSignal,
): Promise<Pick<OpenRouterCatalog, 'allowed' | 'isUnchecked'>> {
  const key = await getProviderApiKey('openrouter');
  if (accountList?.key !== key || !isFresh(accountList)) {
    accountList = null;
    accountList = key ? await requestAllowed(key, signal) : null;
  }
  return { allowed: accountList?.allowed ?? null, isUnchecked: Boolean(key) && !accountList };
}

export async function loadOpenRouterCatalog(signal?: AbortSignal): Promise<OpenRouterCatalog> {
  const list = await loadPublicList(signal);
  return { ...list, ...(await loadAllowed(signal)) };
}

/** What the public list last said about a model. Sends nothing. */
export function knownOpenRouterModel(id: string): OpenRouterModel | undefined {
  publicList ??= readStored();
  return publicList?.models.find((model) => model.id === id.trim());
}

/** Prices change, so they only count from a list of today. */
export const isOpenRouterListFresh = (): boolean => isFresh(publicList);

/** ISO date of the list that `knownOpenRouterModel` reads. */
export const openRouterListDate = (): string | undefined =>
  publicList ? new Date(publicList.loadedAt).toISOString().slice(0, 10) : undefined;

/** Calls back when a new public list has arrived. */
export function subscribeToOpenRouterModels(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * JSON requests go only to providers that know every parameter, so an unknown one would fail.
 * The list knows best; the rules by name are for models that it does not name.
 */
export const openRouterAcceptsTemperature = (model: string): boolean =>
  knownOpenRouterModel(model)?.parameters.includes('temperature') ??
  acceptsTemperature('openrouter', model);

/** Test helper: forgets what is in memory, as after a restart. */
export function reloadOpenRouterCatalogForTests(): void {
  publicList = null;
  accountList = null;
}
