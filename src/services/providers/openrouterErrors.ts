/**
 * Tells the errors of OpenRouter apart. Codes and fields:
 * https://openrouter.ai/docs/api-reference/errors (checked 2026-12-24).
 */
import { isAbortLikeError } from '../../lib/abortUtils';
import { AppError, type AppErrorCode } from '../../lib/errors';

/** Longer waits are a daily limit and not worth waiting for. */
export const LONGEST_WAIT_MS = 60_000;

interface ErrorDetails {
  status?: number;
  message: string;
  metadata: Record<string, unknown>;
  headers?: Headers;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};

/** Reads an SDK error as well as the `error` object that can arrive inside a 200 response. */
function readDetails(error: unknown): ErrorDetails {
  const outer = asRecord(error);
  const inner = asRecord(outer.error);
  const code = [outer.status, inner.code, outer.code].find((value) => typeof value === 'number');
  const message = [inner.message, outer.message].find((value) => typeof value === 'string');
  return {
    status: code as number | undefined,
    message: (message as string | undefined) ?? 'OpenRouter reported an error.',
    metadata: asRecord(inner.metadata ?? outer.metadata),
    headers: outer.headers instanceof Headers ? outer.headers : undefined,
  };
}

/** How long OpenRouter asks to wait (ms), or undefined when it does not say. */
function requestedWait({ headers }: ErrorDetails, now: number): number | undefined {
  const seconds = Number(headers?.get('Retry-After') || NaN);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  // Free models send no `Retry-After`, but the time of the reset in ms since the epoch.
  const reset = Number(headers?.get('X-RateLimit-Reset') || NaN);
  return Number.isFinite(reset) ? Math.max(0, reset - now) : undefined;
}

export const isRateLimit = (error: unknown): boolean => readDetails(error).status === 429;

/** Routing left nobody: privacy, price or JSON output. The model itself exists. */
const NO_MATCHING_PROVIDER =
  /data polic|privacy|zero data|\bzdr\b|training|parameter|requirement|max.?price|support/i;

type Classifier = (details: ErrorDetails, now: number) => AppErrorCode;

const REFUSALS: unknown[] = ['content_policy_violation', 'refusal'];

function classifyForbidden({ metadata }: ErrorDetails): AppErrorCode {
  if (metadata.limit_source) return 'PROVIDER_QUOTA';
  const isRefusal = Boolean(metadata.reasons) || REFUSALS.includes(metadata.error_type);
  return isRefusal ? 'PROVIDER_REFUSED' : 'PROVIDER_AUTH';
}

const BY_STATUS: Partial<Record<number, Classifier>> = {
  400: ({ message }) =>
    /valid model|model .*not (?:found|exist)/i.test(message)
      ? 'PROVIDER_MODEL_UNAVAILABLE'
      : 'PROVIDER_UNAVAILABLE',
  401: () => 'PROVIDER_AUTH',
  402: () => 'PROVIDER_QUOTA',
  403: classifyForbidden,
  404: ({ message }) =>
    NO_MATCHING_PROVIDER.test(message) ? 'PROVIDER_NO_MATCH' : 'PROVIDER_MODEL_UNAVAILABLE',
  429: (details, now) =>
    (requestedWait(details, now) ?? 0) > LONGEST_WAIT_MS
      ? 'PROVIDER_DAILY_LIMIT'
      : 'PROVIDER_RATE_LIMIT',
  503: ({ message, metadata }) =>
    metadata.error_type !== 'provider_overloaded' && NO_MATCHING_PROVIDER.test(message)
      ? 'PROVIDER_NO_MATCH'
      : 'PROVIDER_UNAVAILABLE',
};

const classify: Classifier = (details, now) =>
  BY_STATUS[details.status ?? 0]?.(details, now) ?? 'PROVIDER_UNAVAILABLE';

/** Short disturbances that often pass without OpenRouter naming a time. */
const TRANSIENT: unknown[] = [408, 502, 503];
const FIRST_WAIT_MS = 1_000;

/** The wait before one more try, or undefined when trying again is pointless. */
export function waitBeforeRetry(
  error: unknown,
  attempt: number,
  now = Date.now(),
): number | undefined {
  const details = readDetails(error);
  const mayRetry = [402, 429].includes(details.status ?? 0) || TRANSIENT.includes(details.status);
  if (!mayRetry || details.headers?.get('X-Should-Retry') === 'false') return undefined;
  const wait = requestedWait(details, now);
  if (wait !== undefined) return wait <= LONGEST_WAIT_MS ? wait : undefined;
  const mayPass =
    TRANSIENT.includes(details.status) && classify(details, now) === 'PROVIDER_UNAVAILABLE';
  return mayPass ? FIRST_WAIT_MS * 2 ** attempt * (1 + Math.random() / 5) : undefined;
}

/** The request itself was rejected, so the same one fails again. */
const PERMANENT: unknown[] = [400, 413, 422];

export function mapOpenRouterError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  // The user cancelled: never retried.
  if (isAbortLikeError(error)) {
    return new AppError({
      code: 'PROVIDER_UNAVAILABLE',
      message: error instanceof Error ? error.message : 'Aborted',
      retryable: false,
      cause: error,
    });
  }
  const details = readDetails(error);
  const code = classify(details, Date.now());
  return new AppError({
    code,
    message: details.message,
    retryable:
      code === 'PROVIDER_RATE_LIMIT' ||
      (code === 'PROVIDER_UNAVAILABLE' && !PERMANENT.includes(details.status)),
    cause: error,
    status: details.status,
    context: 'openrouter',
  });
}
