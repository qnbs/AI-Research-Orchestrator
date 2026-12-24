/** Finds problems inside a response that OpenRouter sent as a success. */
import type { ChatCompletionChunk } from 'openai/resources';
import { AppError, type AppErrorCode } from '../../lib/errors';
import { mapOpenRouterError } from './openrouterErrors';

/** Parts of a response that OpenRouter adds to the OpenAI format. */
export interface WithError {
  error?: unknown;
}

/** An error can stand next to an incomplete text. */
export function throwIfFailed(part: WithError | undefined): void {
  if (part?.error) throw mapOpenRouterError({ error: part.error });
}

/** The text in one part of a streamed answer. */
export function textOf(chunk: ChatCompletionChunk): string {
  throwIfFailed(chunk as WithError);
  const choice = chunk.choices[0];
  throwIfFailed(choice as WithError | undefined);
  return choice?.delta?.content ?? '';
}

interface Text {
  refusal?: string | null;
}

export interface Ending {
  finish_reason?: string | null;
  message?: Text;
  delta?: Text;
}

const INCOMPLETE: Partial<Record<string, AppErrorCode>> = {
  content_filter: 'PROVIDER_REFUSED',
  length: 'PROVIDER_CUT_OFF',
};

/** A refused or cut off answer comes with an empty or incomplete text. */
export function throwIfIncomplete({ finish_reason, message, delta }: Ending = {}): void {
  const refusal = (message ?? delta)?.refusal;
  const code = refusal ? 'PROVIDER_REFUSED' : INCOMPLETE[finish_reason ?? ''];
  if (!code) return;
  throw new AppError({
    code,
    message: refusal || 'The answer of the model is incomplete.',
    retryable: false,
    context: 'openrouter',
  });
}
