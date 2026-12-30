/** Credit and limits of the stored key: GET /api/v1/key (checked 2026-12-24). Costs nothing. */
import { withCircuitBreaker } from '../../lib/circuitBreaker';
import { AppError, isAbortError } from '../../lib/errors';
import { fetchWithExternalPolicy, isRetryableHttpStatus } from '../../lib/externalFetch';
import { getProviderApiKey } from '../apiKeyService';
import { mapOpenRouterError } from './openrouterErrors';

const KEY_URL = 'https://openrouter.ai/api/v1/key';

export interface OpenRouterAccount {
  /** USD left on this key, null when the key has no limit, missing when OpenRouter did not say. */
  limitRemaining?: number | null;
  /** USD spent with this key, when OpenRouter says it. */
  usage?: number;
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

interface Answer {
  status: number;
  body: Record<string, unknown> | null;
}

/** An answer that breaks off is a failure. Only a refusal may come without a readable reason. */
async function readBody(response: Response, signal?: AbortSignal): Promise<Answer['body']> {
  try {
    return (await response.json()) as Answer['body'];
  } catch (error) {
    if (response.ok || signal?.aborted) throw error;
    return null;
  }
}

async function requestAccount(key: string, signal?: AbortSignal): Promise<Answer> {
  const response = await fetchWithExternalPolicy(
    KEY_URL,
    { signal, headers: { Authorization: `Bearer ${key}` } },
    { retries: 0 },
  );
  return { status: response.status, body: await readBody(response, signal) };
}

/** A refused key is an answer, not an outage: the next key must be checked at once. */
const askOpenRouter = (key: string, signal?: AbortSignal): Promise<Answer> =>
  withCircuitBreaker('openrouter-account', () => requestAccount(key, signal), {
    isFailure: ({ status }) => isRetryableHttpStatus(status),
  });

/** The facts about the key. Without them nothing shows that the key works. */
function readData({ status, body }: Answer): Record<string, unknown> {
  const data = status === 200 ? body?.data : undefined;
  if (data === null || typeof data !== 'object') {
    throw mapOpenRouterError({ status, error: body?.error });
  }
  return data as Record<string, unknown>;
}

export async function loadOpenRouterAccount(signal?: AbortSignal): Promise<OpenRouterAccount> {
  const key = await getProviderApiKey('openrouter');
  if (!key) {
    throw new AppError({ code: 'NO_API_KEY', message: '', retryable: false });
  }
  const answer = await askOpenRouter(key, signal).catch((error: unknown) => {
    // A cancellation stays one; a timeout or a broken answer is a failure of OpenRouter.
    throw isAbortError(error) ? error : mapOpenRouterError(error);
  });
  const data = readData(answer);
  return {
    limitRemaining: data.limit_remaining === null ? null : asNumber(data.limit_remaining),
    usage: asNumber(data.usage),
    isFreeTier: data.is_free_tier === true,
    freeRequests: readFreeRequests(data.free_model_daily_requests),
  };
}
