/** Credit and limits of the stored key: GET /api/v1/key (checked 2026-12-24). Costs nothing. */
import { fetchWithExternalPolicy } from '../../lib/externalFetch';
import { AppError } from '../../lib/errors';
import { getProviderApiKey } from '../apiKeyService';
import { mapOpenRouterError } from './openrouterErrors';

const KEY_URL = 'https://openrouter.ai/api/v1/key';

export interface OpenRouterAccount {
  /** USD left on this key, or null when the key has no limit. */
  limitRemaining: number | null;
  /** USD spent with this key. */
  usage: number;
  isFreeTier: boolean;
  /** Requests to free models today, when OpenRouter reports them. */
  freeRequests?: { limit: number; remaining: number };
}

const asNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

function readFreeRequests(value: unknown): OpenRouterAccount['freeRequests'] {
  const { limit, remaining } = (value ?? {}) as Record<string, unknown>;
  const [max, left] = [asNumber(limit), asNumber(remaining)];
  return max === undefined || left === undefined ? undefined : { limit: max, remaining: left };
}

export async function loadOpenRouterAccount(signal?: AbortSignal): Promise<OpenRouterAccount> {
  const key = await getProviderApiKey('openrouter');
  if (!key) {
    throw new AppError({ code: 'NO_API_KEY', message: '', retryable: false });
  }
  const response = await fetchWithExternalPolicy(
    KEY_URL,
    { signal, headers: { Authorization: `Bearer ${key}` } },
    { retries: 0 },
  );
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok) {
    throw mapOpenRouterError({ status: response.status, error: body?.error });
  }
  const data = (body?.data ?? {}) as Record<string, unknown>;
  return {
    limitRemaining: asNumber(data.limit_remaining) ?? null,
    usage: asNumber(data.usage) ?? 0,
    isFreeTier: data.is_free_tier === true,
    freeRequests: readFreeRequests(data.free_model_daily_requests),
  };
}
