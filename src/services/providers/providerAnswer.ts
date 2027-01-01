/**
 * Validates provider completion status for OpenAI, Anthropic, and Gemini so
 * truncated, refused, interrupted, silent, or empty answers are never presented
 * as finished research outputs (#604).
 *
 * Vendor reason lists verified 2027-01-02 against official docs and installed SDKs:
 * - OpenAI Chat Completions (`finish_reason` + `refusal`):
 *   https://platform.openai.com/docs/api-reference/chat/object
 * - Anthropic Messages (`stop_reason`):
 *   https://docs.anthropic.com/en/api/messages
 * - Gemini GenerateContent (`candidates[0].finishReason` + `promptFeedback.blockReason`):
 *   https://ai.google.dev/api/generate-content#FinishReason
 */

import { AppError, type AppErrorCode } from '../../lib/errors';

function answerProblem(context: string, code: AppErrorCode, message: string): AppError {
  return new AppError({ code, message, retryable: false, context });
}

export function silentProviderAnswer(context: string, providerLabel: string): AppError {
  return answerProblem(
    context,
    'PROVIDER_SILENT',
    `${providerLabel} stopped sending without ending the answer.`,
  );
}

export function throwIfEmptyAnswer(text: string, context: string): void {
  if (!text.trim()) {
    throw answerProblem(context, 'PROVIDER_EMPTY', 'The model returned an empty answer.');
  }
}

// --- OpenAI Chat Completions ---

interface RefusalHolder {
  refusal?: string | null;
}

export interface OpenAiEnding {
  finish_reason?: string | null;
  message?: RefusalHolder | null;
  delta?: RefusalHolder | null;
}

const OPENAI_INCOMPLETE: Partial<Record<string, AppErrorCode>> = {
  content_filter: 'PROVIDER_REFUSED',
  length: 'PROVIDER_CUT_OFF',
  error: 'PROVIDER_INTERRUPTED',
};

export function throwIfOpenAiIncomplete(ending: OpenAiEnding = {}): void {
  const refusal = (ending.message ?? ending.delta)?.refusal;
  const code = refusal ? 'PROVIDER_REFUSED' : OPENAI_INCOMPLETE[ending.finish_reason ?? ''];
  if (code) {
    throw answerProblem('openai', code, refusal || 'The OpenAI answer is incomplete.');
  }
}

export function throwIfOpenAiStreamUnfinished(
  endings: readonly OpenAiEnding[],
  text: string,
): void {
  for (const ending of endings) throwIfOpenAiIncomplete(ending);
  if (!endings.some(({ finish_reason }) => Boolean(finish_reason))) {
    throw answerProblem(
      'openai',
      'PROVIDER_INTERRUPTED',
      'The OpenAI stream ended without a finish reason.',
    );
  }
  throwIfEmptyAnswer(text, 'openai');
}

// --- Anthropic Messages ---

const ANTHROPIC_INCOMPLETE: Partial<Record<string, AppErrorCode>> = {
  max_tokens: 'PROVIDER_CUT_OFF',
  model_context_window_exceeded: 'PROVIDER_CUT_OFF',
  refusal: 'PROVIDER_REFUSED',
  pause_turn: 'PROVIDER_INTERRUPTED',
};

export function throwIfAnthropicIncomplete(stopReason?: string | null): void {
  const code = stopReason ? ANTHROPIC_INCOMPLETE[stopReason] : undefined;
  if (code) {
    throw answerProblem(
      'anthropic',
      code,
      `The Anthropic answer ended with stop_reason "${stopReason}".`,
    );
  }
}

export function throwIfAnthropicStreamUnfinished(
  stopReasons: readonly (string | null | undefined)[],
  text: string,
): void {
  for (const reason of stopReasons) throwIfAnthropicIncomplete(reason);
  if (!stopReasons.some((reason) => Boolean(reason))) {
    throw answerProblem(
      'anthropic',
      'PROVIDER_INTERRUPTED',
      'The Anthropic stream ended without a stop reason.',
    );
  }
  throwIfEmptyAnswer(text, 'anthropic');
}

// --- Gemini GenerateContent ---

export interface GeminiEnding {
  finishReason?: string | null;
  blockReason?: string | null;
}

const GEMINI_CUT_OFF = new Set(['MAX_TOKENS', 'CONTINUATION']);

const GEMINI_REFUSED = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'IMAGE_SAFETY',
  'IMAGE_PROHIBITED_CONTENT',
  'IMAGE_RECITATION',
  'MODEL_ARMOR',
  'PUP_LIMITED_DISABLED',
  'ESCALATION',
  'LANGUAGE',
]);

export function extractGeminiEnding(response: unknown): GeminiEnding {
  if (!response || typeof response !== 'object') return {};
  const obj = response as Record<string, unknown>;
  const candidates = obj.candidates as Array<Record<string, unknown>> | undefined;
  const finishReason = candidates?.[0]?.finishReason;
  const promptFeedback = obj.promptFeedback as Record<string, unknown> | undefined;
  const blockReason = promptFeedback?.blockReason;
  return {
    finishReason: typeof finishReason === 'string' ? finishReason : null,
    blockReason: typeof blockReason === 'string' ? blockReason : null,
  };
}

function isGeminiTerminalFinishReason(reason?: string | null): boolean {
  return Boolean(reason) && reason !== 'FINISH_REASON_UNSPECIFIED';
}

export function throwIfGeminiIncomplete({ finishReason, blockReason }: GeminiEnding = {}): void {
  if (blockReason && blockReason !== 'BLOCK_REASON_UNSPECIFIED') {
    throw answerProblem(
      'gemini',
      'PROVIDER_REFUSED',
      `The Gemini prompt was blocked (${blockReason}).`,
    );
  }
  if (!finishReason || finishReason === 'FINISH_REASON_UNSPECIFIED' || finishReason === 'STOP') {
    return;
  }
  if (GEMINI_CUT_OFF.has(finishReason)) {
    throw answerProblem(
      'gemini',
      'PROVIDER_CUT_OFF',
      `The Gemini answer stopped early (${finishReason}).`,
    );
  }
  if (GEMINI_REFUSED.has(finishReason)) {
    throw answerProblem(
      'gemini',
      'PROVIDER_REFUSED',
      `The Gemini answer was blocked (${finishReason}).`,
    );
  }
  throw answerProblem(
    'gemini',
    'PROVIDER_INTERRUPTED',
    `The Gemini answer ended with finishReason "${finishReason}".`,
  );
}

export function throwIfGeminiStreamUnfinished(
  endings: readonly GeminiEnding[],
  text: string,
): void {
  for (const ending of endings) throwIfGeminiIncomplete(ending);
  if (!endings.some(({ finishReason }) => isGeminiTerminalFinishReason(finishReason))) {
    throw answerProblem(
      'gemini',
      'PROVIDER_INTERRUPTED',
      'The Gemini stream ended without a finish reason.',
    );
  }
  throwIfEmptyAnswer(text, 'gemini');
}

/**
 * Links an internal silence AbortController to an optional caller AbortSignal.
 * Returns the controller and a cleanup callback to detach the abort listener.
 */
export function createLinkedAbortController(signal?: AbortSignal): {
  controller: AbortController;
  dispose: () => void;
} {
  const controller = new AbortController();
  if (!signal) return { controller, dispose: () => {} };
  if (signal.aborted) {
    controller.abort(signal.reason);
    return { controller, dispose: () => {} };
  }
  const onAbort = () => controller.abort(signal.reason);
  signal.addEventListener('abort', onAbort, { once: true });
  return {
    controller,
    dispose: () => signal.removeEventListener('abort', onAbort),
  };
}
