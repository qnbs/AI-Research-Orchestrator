/** Finds problems inside a response that OpenRouter sent as a success. */
import type { ChatCompletionChunk } from 'openai/resources';
import type { AppError } from '../../lib/errors';
import { mapOpenRouterError } from './openrouterErrors';
import {
  assertNonEmptyAnswer,
  assertOpenAiCompatStream,
  classifyOpenAiEnding,
  silentProviderAnswer,
  type OpenAiEnding,
  type ProviderIdentity,
} from './providerAnswer';

const OPENROUTER_ID: ProviderIdentity = { context: 'openrouter', label: 'OpenRouter' };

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

export type Ending = OpenAiEnding;

export const silentAnswer = (): AppError => silentProviderAnswer(OPENROUTER_ID);

/** A refused or cut off answer comes with an empty or incomplete text. */
export function throwIfIncomplete(ending: Ending = {}): void {
  const failure = classifyOpenAiEnding(OPENROUTER_ID, ending);
  if (failure) throw failure;
}

export function throwIfEmpty(text: string): void {
  assertNonEmptyAnswer({ identity: OPENROUTER_ID, text });
}

/** A stream is only finished when it says so; a lost connection can look like its end. */
export function throwIfUnfinished(endings: readonly Ending[], text: string): void {
  assertOpenAiCompatStream(OPENROUTER_ID, { endings, text });
}
