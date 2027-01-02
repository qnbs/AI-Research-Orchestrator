/**
 * Validates provider completion status across OpenAI, OpenRouter, Anthropic, and
 * Gemini so cut-off, refused, interrupted, silent, or empty answers are never
 * presented as finished outputs (#604).
 *
 * Vendor completion reasons verified 2027-01-02 against official docs and installed SDKs:
 * - OpenAI Chat Completions (`finish_reason` + `refusal`):
 *   https://platform.openai.com/docs/api-reference/chat/object
 * - Anthropic Messages (`stop_reason`):
 *   https://docs.anthropic.com/en/api/messages
 * - Gemini GenerateContent (`candidates[0].finishReason` + `promptFeedback.blockReason`):
 *   https://ai.google.dev/api/generate-content#FinishReason
 */

import { AppError, type AppErrorCode } from '../../lib/errors';

export interface ProviderIdentity {
  context: string;
  label: string;
}

interface RefusalHolder {
  refusal?: string | null;
}

export interface OpenAiEnding {
  finish_reason?: string | null;
  message?: RefusalHolder | null;
  delta?: RefusalHolder | null;
}

export interface GeminiEnding {
  finishReason?: string | null;
  blockReason?: string | null;
}

export interface AnthropicEnding {
  stopReason?: string | null;
}

interface CompletionPolicy<TEnding> {
  identity: ProviderIdentity;
  classify: (ending: TEnding) => AppError | null;
  isAccepted: (ending: TEnding) => boolean;
}

interface AnswerCheck<TEnding> {
  endings: readonly TEnding[];
  text: string;
}

const OPENAI_ID: ProviderIdentity = { context: 'openai', label: 'OpenAI' };
const ANTHROPIC_ID: ProviderIdentity = { context: 'anthropic', label: 'Anthropic' };
const GEMINI_ID: ProviderIdentity = { context: 'gemini', label: 'Gemini' };

const OPENAI_FAILURE_CODES = new Map<string, AppErrorCode>([
  ['content_filter', 'PROVIDER_REFUSED'],
  ['length', 'PROVIDER_CUT_OFF'],
  ['error', 'PROVIDER_INTERRUPTED'],
]);

const ANTHROPIC_ACCEPTED = new Set(['end_turn', 'stop_sequence']);
const ANTHROPIC_FAILURE_CODES = new Map<string, AppErrorCode>([
  ['max_tokens', 'PROVIDER_CUT_OFF'],
  ['model_context_window_exceeded', 'PROVIDER_CUT_OFF'],
  ['refusal', 'PROVIDER_REFUSED'],
  ['pause_turn', 'PROVIDER_INTERRUPTED'],
]);

const GEMINI_IGNORED = new Set(['FINISH_REASON_UNSPECIFIED', 'STOP']);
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

function answerError(spec: {
  identity: ProviderIdentity;
  code: AppErrorCode;
  message: string;
}): AppError {
  return new AppError({
    code: spec.code,
    message: spec.message,
    retryable: false,
    context: spec.identity.context,
  });
}

export function silentProviderAnswer(identity: ProviderIdentity): AppError {
  return answerError({
    identity,
    code: 'PROVIDER_SILENT',
    message: `${identity.label} stopped sending without ending the answer.`,
  });
}

export function assertNonEmptyAnswer(input: { identity: ProviderIdentity; text: string }): void {
  if (!input.text.trim()) {
    throw answerError({
      identity: input.identity,
      code: 'PROVIDER_EMPTY',
      message: 'The model returned an empty answer.',
    });
  }
}

export function classifyOpenAiEnding(
  identity: ProviderIdentity,
  ending: OpenAiEnding = {},
): AppError | null {
  const refusal = (ending.message ?? ending.delta)?.refusal;
  if (refusal) return answerError({ identity, code: 'PROVIDER_REFUSED', message: refusal });
  const reason = ending.finish_reason;
  if (!reason || reason === 'stop') return null;
  const code = OPENAI_FAILURE_CODES.get(reason) ?? 'PROVIDER_INTERRUPTED';
  return answerError({
    identity,
    code,
    message: `The ${identity.label} answer ended with "${reason}".`,
  });
}

function classifyAnthropicEnding(ending: AnthropicEnding): AppError | null {
  const reason = ending.stopReason;
  if (!reason || ANTHROPIC_ACCEPTED.has(reason)) return null;
  const code = ANTHROPIC_FAILURE_CODES.get(reason) ?? 'PROVIDER_INTERRUPTED';
  return answerError({
    identity: ANTHROPIC_ID,
    code,
    message: `The Anthropic answer ended with "${reason}".`,
  });
}

function isGeminiBlocked(ending: GeminiEnding): boolean {
  const block = ending.blockReason;
  return Boolean(block) && block !== 'BLOCK_REASON_UNSPECIFIED';
}

function classifyGeminiReason(reason: string): AppErrorCode {
  if (GEMINI_CUT_OFF.has(reason)) return 'PROVIDER_CUT_OFF';
  if (GEMINI_REFUSED.has(reason)) return 'PROVIDER_REFUSED';
  return 'PROVIDER_INTERRUPTED';
}

function classifyGeminiEnding(ending: GeminiEnding = {}): AppError | null {
  if (isGeminiBlocked(ending)) {
    return answerError({
      identity: GEMINI_ID,
      code: 'PROVIDER_REFUSED',
      message: `Prompt blocked (${ending.blockReason}).`,
    });
  }
  const reason = ending.finishReason;
  if (!reason || GEMINI_IGNORED.has(reason)) return null;
  return answerError({
    identity: GEMINI_ID,
    code: classifyGeminiReason(reason),
    message: `Gemini ended with "${reason}".`,
  });
}

function makeOpenAiPolicy(identity: ProviderIdentity): CompletionPolicy<OpenAiEnding> {
  return {
    identity,
    classify: (ending) => classifyOpenAiEnding(identity, ending),
    isAccepted: (ending) => ending.finish_reason === 'stop',
  };
}

const OPENAI_POLICY = makeOpenAiPolicy(OPENAI_ID);

const ANTHROPIC_POLICY: CompletionPolicy<AnthropicEnding> = {
  identity: ANTHROPIC_ID,
  classify: classifyAnthropicEnding,
  isAccepted: (ending) =>
    typeof ending.stopReason === 'string' && ANTHROPIC_ACCEPTED.has(ending.stopReason),
};

const GEMINI_POLICY: CompletionPolicy<GeminiEnding> = {
  identity: GEMINI_ID,
  classify: classifyGeminiEnding,
  isAccepted: (ending) => ending.finishReason === 'STOP',
};

function assertCompletedAnswer<TEnding>(
  policy: CompletionPolicy<TEnding>,
  check: AnswerCheck<TEnding>,
): void {
  for (const ending of check.endings) {
    const failure = policy.classify(ending);
    if (failure) throw failure;
  }
  if (!check.endings.some(policy.isAccepted)) {
    throw answerError({
      identity: policy.identity,
      code: 'PROVIDER_INTERRUPTED',
      message: `${policy.identity.label} ended without a completed finish reason.`,
    });
  }
  assertNonEmptyAnswer({ identity: policy.identity, text: check.text });
}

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

export const PROVIDER_IDENTITIES = {
  openai: OPENAI_ID,
  anthropic: ANTHROPIC_ID,
  gemini: GEMINI_ID,
} as const;

export function assertOpenAiSingle(check: {
  choice: OpenAiEnding | undefined;
  text: string;
}): void {
  assertCompletedAnswer(OPENAI_POLICY, {
    endings: check.choice ? [check.choice] : [],
    text: check.text,
  });
}

export function assertOpenAiStream(check: AnswerCheck<OpenAiEnding>): void {
  assertCompletedAnswer(OPENAI_POLICY, check);
}

export function assertAnthropicSingle(check: {
  stopReason: string | null | undefined;
  text: string;
}): void {
  assertCompletedAnswer(ANTHROPIC_POLICY, {
    endings: [{ stopReason: check.stopReason }],
    text: check.text,
  });
}

export function assertAnthropicStream(check: AnswerCheck<AnthropicEnding>): void {
  assertCompletedAnswer(ANTHROPIC_POLICY, check);
}

export function assertGeminiSingle(check: { response: unknown; text: string }): void {
  assertCompletedAnswer(GEMINI_POLICY, {
    endings: [extractGeminiEnding(check.response)],
    text: check.text,
  });
}

export function assertGeminiStream(check: AnswerCheck<GeminiEnding>): void {
  assertCompletedAnswer(GEMINI_POLICY, check);
}

export function assertOpenAiCompatStream(
  identity: ProviderIdentity,
  check: AnswerCheck<OpenAiEnding>,
): void {
  assertCompletedAnswer(makeOpenAiPolicy(identity), check);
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
