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
  error: 'PROVIDER_INTERRUPTED',
};

const problem = (code: AppErrorCode, message: string): AppError =>
  new AppError({ code, message, retryable: false, context: 'openrouter' });

export const silentAnswer = (): AppError =>
  problem('PROVIDER_SILENT', 'OpenRouter stopped sending without ending the answer.');

/** A refused or cut off answer comes with an empty or incomplete text. */
export function throwIfIncomplete({ finish_reason, message, delta }: Ending = {}): void {
  const refusal = (message ?? delta)?.refusal;
  const code = refusal ? 'PROVIDER_REFUSED' : INCOMPLETE[finish_reason ?? ''];
  if (code) throw problem(code, refusal || 'The answer of the model is incomplete.');
}

export function throwIfEmpty(text: string): void {
  if (!text.trim()) throw problem('PROVIDER_EMPTY', 'The model returned an empty answer.');
}

/** A stream is only finished when it says so; a lost connection can look like its end. */
export function throwIfUnfinished(endings: readonly Ending[], text: string): void {
  for (const ending of endings) throwIfIncomplete(ending);
  if (!endings.some(({ finish_reason }) => finish_reason)) {
    throw problem('PROVIDER_INTERRUPTED', 'The stream ended without a finish reason.');
  }
  throwIfEmpty(text);
}
