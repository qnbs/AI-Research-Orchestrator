/**
 * OpenRouter adapter (ADR 0010): a fixed address, its own key and strict routing.
 *
 * Every request asks for providers that do not collect prompts. A free model also carries a price
 * limit of zero, so a request is refused rather than charged. There is no list of fallback models.
 */
import type { ChatCompletionChunk, ChatCompletionMessageParam } from 'openai/resources';
import { isAbortLikeError } from '../../lib/abortUtils';
import { AppError } from '../../lib/errors';
import { sleepAbortable } from '../../lib/resilience';
import { limitSilence, type ClosableStream } from '../../lib/streamSilence';
import { getProviderApiKey } from '../apiKeyService';
import { acceptsTemperature, isFreeOpenRouterModel, openRouterEffort } from './modelCatalog';
import {
  silentAnswer,
  textOf,
  throwIfEmpty,
  throwIfFailed,
  throwIfIncomplete,
  throwIfUnfinished,
  type Ending,
  type WithError,
} from './openrouterAnswer';
import { knownOpenRouterModel } from './openrouterCatalog';
import { isRateLimit, mapOpenRouterError } from './openrouterErrors';
import { openRouterBreaker } from './openrouterPause';
import { waitBeforeRetry } from './openrouterRetry';
import type { AIProvider } from './provider';
import type {
  AIChatSessionRequest,
  AIContentRequest,
  AIContentResponse,
  AIStreamChunk,
  ProviderChatSession,
  ThinkingEffort,
} from './types';
import { openRouterCapabilities } from './types';

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const MAX_RETRIES = 2;

type Client = import('openai').OpenAI;
type Stream = ClosableStream<ChatCompletionChunk>;

let client: Client | null = null;
let clientKey: string | null = null;

async function getClient(): Promise<Client> {
  const apiKey = (await getProviderApiKey('openrouter')) ?? '';
  if (apiKey === '') {
    throw new AppError({
      code: 'NO_API_KEY',
      // Empty: the app then shows its translated text.
      message: '',
      retryable: false,
    });
  }
  if (client === null || clientKey !== apiKey) {
    const { default: OpenAI } = await import('openai');
    client = new OpenAI({
      apiKey,
      baseURL: OPENROUTER_BASE_URL,
      dangerouslyAllowBrowser: true,
      // The adapter waits as OpenRouter asks and counts every rate limit.
      maxRetries: 0,
    });
    clientKey = apiKey;
  }
  return client;
}

function resetClient(): void {
  client = null;
  clientKey = null;
}

const routing = (model: string, json: boolean) => ({
  data_collection: 'deny',
  ...(isFreeOpenRouterModel(model) ? { max_price: { prompt: 0, completion: 0 } } : {}),
  // Otherwise a provider may ignore the request for JSON.
  ...(json ? { require_parameters: true } : {}),
});

interface BodyOptions {
  model: string;
  messages: ChatCompletionMessageParam[];
  temperature?: number;
  maxOutputTokens?: number;
  json?: boolean;
  effort?: ThinkingEffort;
}

/** JSON requests go only to providers that know every parameter, so an unknown one would fail. */
const takesTemperature = (model: string): boolean =>
  knownOpenRouterModel(model)?.parameters.includes('temperature') ??
  acceptsTemperature('openrouter', model);

function requestBody(options: BodyOptions) {
  const { model, messages, temperature, maxOutputTokens, json } = options;
  const effort = openRouterEffort(model, options.effort, knownOpenRouterModel(model)?.efforts);
  return {
    model,
    messages,
    ...(takesTemperature(model) ? { temperature: temperature ?? 0.7 } : {}),
    ...(maxOutputTokens === undefined ? {} : { max_tokens: maxOutputTokens }),
    ...(json ? { response_format: { type: 'json_object' as const } } : {}),
    // Not part of the OpenAI types; the SDK sends both as they are.
    ...(effort ? { reasoning: { effort } } : {}),
    provider: routing(model, json ?? false),
  };
}

const paused = (): AppError =>
  new AppError({
    code: 'PROVIDER_PAUSED',
    message: 'OpenRouter is paused after repeated rate limits.',
    retryable: false,
    context: 'openrouter',
  });

/** The chat gets an error as it is thrown, so it needs its code here. A cancellation stays one. */
const readable = (error: unknown): unknown =>
  isAbortLikeError(error) ? error : mapOpenRouterError(error);

/** Counts a rate limit. Returns the wait before the next try, or undefined to give up. */
function noteFailure(error: unknown, attempt: number): number | undefined {
  const breaker = openRouterBreaker();
  if (isRateLimit(error)) breaker.recordFailure();
  return attempt < MAX_RETRIES && breaker.getState() !== 'open'
    ? waitBeforeRetry(error, attempt)
    : undefined;
}

/**
 * Sends a request unless OpenRouter is paused. Waits and tries again when the failure may
 * pass within a short time. The caller reports success, because an answer can still break off.
 */
async function send<T>(request: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    if (openRouterBreaker().getState() === 'open') throw paused();
    try {
      return await request();
    } catch (error) {
      const wait = noteFailure(error, attempt);
      if (wait === undefined) throw readable(error);
      await sleepAbortable(wait, signal);
    }
  }
}

async function* readText(stream: Stream): AsyncGenerator<string> {
  const endings: Ending[] = [];
  let answer = '';
  try {
    for await (const chunk of limitSilence(stream, silentAnswer)) {
      const text = textOf(chunk);
      endings.push(...chunk.choices);
      answer += text;
      if (text) yield text;
    }
  } catch (error) {
    if (isRateLimit(error)) openRouterBreaker().recordFailure();
    throw readable(error);
  }
  openRouterBreaker().recordSuccess();
  // Only now: OpenRouter answered, and the cost arrives after the part that ends the text.
  throwIfUnfinished(endings, answer);
}

const systemMessage = (system?: string): ChatCompletionMessageParam[] =>
  system ? [{ role: 'system', content: system }] : [];

async function openStream(options: BodyOptions, signal?: AbortSignal): Promise<Stream> {
  const openRouter = await getClient();
  return send(
    () => openRouter.chat.completions.create({ ...requestBody(options), stream: true }, { signal }),
    signal,
  );
}

async function complete(options: BodyOptions, signal?: AbortSignal): Promise<AIContentResponse> {
  const openRouter = await getClient();
  const completion = await send(async () => {
    const response = await openRouter.chat.completions.create(requestBody(options), { signal });
    throwIfFailed(response as WithError);
    throwIfFailed(response.choices?.[0] as WithError | undefined);
    return response;
  }, signal);
  openRouterBreaker().recordSuccess();
  const choice = completion.choices?.[0];
  throwIfIncomplete(choice);
  const text = choice?.message?.content ?? '';
  throwIfEmpty(text);
  const { usage } = completion;
  return {
    text,
    usage: usage && {
      promptTokens: usage.prompt_tokens,
      completionTokens: usage.completion_tokens,
      totalTokens: usage.total_tokens,
    },
  };
}

const contentOptions = (request: AIContentRequest): BodyOptions => ({
  ...request,
  messages: [...systemMessage(request.system), { role: 'user', content: request.prompt }],
});

async function createChatSession(request: AIChatSessionRequest): Promise<ProviderChatSession> {
  // Fails now and not at the first question when there is no key.
  await getClient();
  const messages: ChatCompletionMessageParam[] = [
    ...systemMessage(request.system),
    ...(request.history ?? []).map(({ role, text }) => ({
      role: role === 'model' ? ('assistant' as const) : ('user' as const),
      content: text,
    })),
  ];
  return {
    async sendMessageStream({ message }) {
      const question = { role: 'user' as const, content: message };
      const stream = await openStream(
        { ...request, messages: [...messages, question] },
        request.signal,
      );
      return (async function* () {
        let answer = '';
        for await (const text of readText(stream)) {
          answer += text;
          yield { text };
        }
        // Only a complete turn becomes part of the conversation.
        messages.push(question, { role: 'assistant', content: answer });
      })();
    },
  };
}

export function createOpenRouterProvider(): AIProvider {
  return {
    id: 'openrouter',
    capabilities: openRouterCapabilities(),
    generateContent: (request) => complete(contentOptions(request), request.signal),
    async *generateContentStream(request): AsyncGenerator<AIStreamChunk> {
      const stream = await openStream(contentOptions(request), request.signal);
      for await (const text of readText(stream)) yield { text };
      yield { done: true };
    },
    createChatSession,
    mapError: mapOpenRouterError,
    async testConnection(): Promise<boolean> {
      // Checks the key without using up one of the few free requests of the day.
      const openRouter = await getClient();
      await openRouter.get('/key', { signal: AbortSignal.timeout(15_000) });
      return true;
    },
    reset: resetClient,
  };
}
