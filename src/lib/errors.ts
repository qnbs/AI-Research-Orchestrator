/**
 * Typed application / agent error taxonomy for resilience and UX recovery.
 * Prefer throwing `AppError` (or subclasses) from services instead of bare `Error`.
 */

import { translateSync } from '../i18n/translate';
import type { TranslationKey } from '../i18n/translations';
import { isAbortLikeError } from './abortUtils';

export type AppErrorCode =
  | 'NO_API_KEY'
  // Legacy Gemini-specific codes — kept for backward compatibility with
  // message-based error classification in `toAppError`.
  | 'GEMINI_QUOTA'
  | 'GEMINI_RATE_LIMIT'
  | 'GEMINI_PARSE_FAILURE'
  // Provider-agnostic AI backend codes (preferred for new provider code).
  | 'PROVIDER_QUOTA'
  | 'PROVIDER_RATE_LIMIT'
  | 'PROVIDER_PARSE_FAILURE'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_AUTH'
  | 'PROVIDER_MODEL_UNAVAILABLE'
  // The model exists, but no provider meets the privacy setting, the price limit or JSON output.
  | 'PROVIDER_NO_MATCH'
  | 'PROVIDER_DAILY_LIMIT'
  | 'PROVIDER_REFUSED'
  | 'PROVIDER_PAUSED'
  | 'RUN_COST_LIMIT'
  | 'RUN_PRICE_UNKNOWN'
  | 'PROVIDER_CUT_OFF'
  | 'PROVIDER_INTERRUPTED'
  | 'PROVIDER_SILENT'
  | 'PROVIDER_EMPTY'
  | 'NCBI_RATE_LIMIT'
  | 'NCBI_NETWORK'
  | 'ARXIV_NETWORK'
  | 'STREAM_ABORTED'
  | 'CIRCUIT_OPEN'
  | 'VALIDATION'
  | 'STORAGE'
  | 'UNKNOWN';

export interface AppErrorOptions {
  code: AppErrorCode;
  message: string;
  /** Transient failures may be retried with backoff. */
  retryable?: boolean;
  cause?: unknown;
  /** Optional phase or subsystem label (e.g. "query_generation", "pubmed"). */
  context?: string;
  /** HTTP status when applicable. */
  status?: number;
}

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly retryable: boolean;
  readonly context?: string;
  readonly status?: number;
  override readonly cause?: unknown;

  constructor(options: AppErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = options.code;
    this.retryable = options.retryable ?? false;
    this.context = options.context;
    this.status = options.status;
    this.cause = options.cause;
  }

  /** User-facing short message (no stack / internal details). */
  toUserMessage(): string {
    if (this.code === 'NO_API_KEY') return this.message || translateSync('errors.code.noApiKey');
    if (this.code === 'VALIDATION') return this.message;
    const key = ERROR_CODE_KEYS[this.code] ?? 'errors.code.unknown';
    return translateSync(key);
  }
}

const ERROR_CODE_KEYS: Partial<Record<AppErrorCode, TranslationKey>> = {
  GEMINI_QUOTA: 'errors.code.quota',
  PROVIDER_QUOTA: 'errors.code.quota',
  GEMINI_RATE_LIMIT: 'errors.code.rateLimit',
  PROVIDER_RATE_LIMIT: 'errors.code.rateLimit',
  GEMINI_PARSE_FAILURE: 'errors.code.parseFailure',
  PROVIDER_PARSE_FAILURE: 'errors.code.parseFailure',
  PROVIDER_UNAVAILABLE: 'errors.code.providerUnavailable',
  PROVIDER_AUTH: 'errors.code.providerAuth',
  PROVIDER_MODEL_UNAVAILABLE: 'errors.code.modelUnavailable',
  PROVIDER_NO_MATCH: 'errors.code.noMatchingProvider',
  PROVIDER_DAILY_LIMIT: 'errors.code.dailyLimit',
  PROVIDER_REFUSED: 'errors.code.providerRefused',
  PROVIDER_PAUSED: 'errors.code.providerPaused',
  RUN_COST_LIMIT: 'errors.code.runCostLimit',
  RUN_PRICE_UNKNOWN: 'errors.code.runPriceUnknown',
  PROVIDER_CUT_OFF: 'errors.code.answerCutOff',
  PROVIDER_INTERRUPTED: 'errors.code.answerInterrupted',
  PROVIDER_SILENT: 'errors.code.answerSilent',
  PROVIDER_EMPTY: 'errors.code.answerEmpty',
  NCBI_RATE_LIMIT: 'errors.code.ncbiRateLimit',
  NCBI_NETWORK: 'errors.code.ncbiNetwork',
  ARXIV_NETWORK: 'errors.code.arxivNetwork',
  STREAM_ABORTED: 'errors.code.streamAborted',
  CIRCUIT_OPEN: 'errors.code.circuitOpen',
  STORAGE: 'errors.code.storage',
};

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function isAbortError(error: unknown): boolean {
  if (isAbortLikeError(error)) return true;
  if (isAppError(error) && error.code === 'STREAM_ABORTED') return true;
  return false;
}

/** Throw STREAM_ABORTED when the optional AbortSignal is already aborted. */
export function throwIfAborted(signal?: AbortSignal, message = 'Aborted'): void {
  if (signal?.aborted) {
    throw new AppError({
      code: 'STREAM_ABORTED',
      message,
      retryable: false,
      cause: new DOMException('Aborted', 'AbortError'),
    });
  }
}

/** Normalize unknown thrown values into AppError (preserves AbortError identity). */
export function toAppError(error: unknown, fallbackContext?: string): AppError {
  if (isAbortError(error)) {
    return new AppError({
      code: 'STREAM_ABORTED',
      message: 'Operation aborted',
      retryable: false,
      context: fallbackContext,
      cause: error,
    });
  }

  if (isAppError(error)) return error;

  if (error instanceof Error) {
    const msg = error.message;
    if (msg.includes('NO_API_KEY')) {
      return new AppError({
        code: 'NO_API_KEY',
        message: msg,
        retryable: false,
        context: fallbackContext,
        cause: error,
      });
    }
    if (/429|rate.?limit|RESOURCE_EXHAUSTED/i.test(msg)) {
      const isNcbi = /pubmed|ncbi|eutils/i.test(msg) || fallbackContext === 'pubmed';
      return new AppError({
        code: isNcbi ? 'NCBI_RATE_LIMIT' : 'GEMINI_RATE_LIMIT',
        message: msg,
        retryable: true,
        context: fallbackContext,
        status: 429,
        cause: error,
      });
    }
    if (/quota|billing|exhausted/i.test(msg)) {
      return new AppError({
        code: 'GEMINI_QUOTA',
        message: msg,
        retryable: false,
        context: fallbackContext,
        cause: error,
      });
    }
    if (/JSON|parse|Empty response/i.test(msg)) {
      return new AppError({
        code: 'GEMINI_PARSE_FAILURE',
        message: msg,
        retryable: true,
        context: fallbackContext,
        cause: error,
      });
    }
    if (/PubMed|NCBI|eutils/i.test(msg)) {
      return new AppError({
        code: 'NCBI_NETWORK',
        message: msg,
        retryable: true,
        context: fallbackContext ?? 'pubmed',
        cause: error,
      });
    }
    if (/arxiv/i.test(msg)) {
      return new AppError({
        code: 'ARXIV_NETWORK',
        message: msg,
        retryable: true,
        context: fallbackContext ?? 'arxiv',
        cause: error,
      });
    }
    return new AppError({
      code: 'UNKNOWN',
      message: msg,
      retryable: false,
      context: fallbackContext,
      cause: error,
    });
  }

  return new AppError({
    code: 'UNKNOWN',
    message: String(error),
    retryable: false,
    context: fallbackContext,
    cause: error,
  });
}
