/**
 * OpenRouter adapter (ADR 0010): a fixed address, its own key and strict routing.
 *
 * Every request asks for providers that do not collect prompts. A free model also carries a price
 * limit of zero, so a request is refused rather than charged. There is no list of fallback models.
 */
import type { ChatCompletionChunk, ChatCompletionMessageParam } from 'openai/resources';
import { isAbortLikeError } from '../../lib/abortUtils';
import { AppError } from '../../lib/errors';
import { openRouterSettings, type OpenRouterPrivacy } from '../../lib/openRouterPolicy';
import { sleepAbortable } from '../../lib/resilience';
import { getProviderApiKey } from '../apiKeyService';
import { acceptsTemperature, isFreeOpenRouterModel } from './modelCatalog';
import { knownOpenRouterModel } from './openrouterCatalog';
import { isRateLimit, mapOpenRouterError, waitBeforeRetry } from './openrouterErrors';
import { openRouterBreaker } from './openrouterPause';
import type { AIProvider } from './provider';
import type {
  AIAnswerInfo,
  AIChatSessionRequest,
  AIContentRequest,
  AIContentResponse,
  AIStreamChunk,
  ProviderChatSession,
} from './types';
import { openRouterCapabilities } from './types';

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const MAX_RETRIES = 2;

type Client = import('openai').OpenAI;
type Stream = AsyncIterable<ChatCompletionChunk>;

/** Parts of a response that OpenRouter adds to the OpenAI format. */
interface WithError {
  error?: unknown;
}
interface Answer {
  model?: string;
  usage?: object | null;
}

function readAnswer({ model, usage }: Answer): AIAnswerInfo {
  const { cost } = (usage ?? {}) as { cost?: unknown };
  return { model, ...(typeof cost === 'number' ? { costUsd: cost } : {}) };
}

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

const routing = (model: string, json: boolean, { dataCollection, zdr }: OpenRouterPrivacy) => ({
  data_collection: dataCollection,
  ...(zdr ? { zdr } : {}),
  ...(isFreeOpenRouterModel(model) ? { max_price: { prompt: 0, completion: 0 } } : {}),
  // Otherwise a provider may ignore the request for JSON.
  ...(json ? { require_parameters: true } : {}),
});

interface BodyOptions {
  privacy: OpenRouterPrivacy;
  onAnswer?: AIContentRequest['onAnswer'];
  model: string;
  messages: ChatCompletionMessageParam[];
  temperature?: number;
  maxOutputTokens?: number;
  json?: boolean;
}

/** JSON requests go only to providers that know every parameter, so an unknown one would fail. */
const takesTemperature = (model: string): boolean =>
  knownOpenRouterModel(model)?.parameters.includes('temperature') ??
  acceptsTemperature('openrouter', model);

function requestBody(options: BodyOptions) {
  const { model, messages, temperature, maxOutputTokens, json, privacy } = options;
  return {
    model,
    messages,
    ...(takesTemperature(model) ? { temperature: temperature ?? 0.7 } : {}),
    ...(maxOutputTokens === undefined ? {} : { max_tokens: maxOutputTokens }),
    ...(json ? { response_format: { type: 'json_object' as const } } : {}),
    // Not part of the OpenAI types; the SDK sends it as it is.
    provider: routing(model, json ?? false, privacy),
  };
}

const paused = (): AppError =>
  new AppError({
    code: 'PROVIDER_PAUSED',
    message: 'OpenRouter is paused after repeated rate limits.',
    retryable: false,
    context: 'openrouter',
  });

/** The chat shows an error as it is thrown, so it must be translated here. */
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
 * Sends a request unless OpenRouter is paused. Waits and tries again only when OpenRouter names a
 * short time. The caller reports success, because an answer can still break off.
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

/** Errors can arrive inside a successful response, next to an incomplete text. */
function throwIfFailed(part: WithError | undefined): void {
  if (part?.error) throw mapOpenRouterError({ error: part.error });
}

interface Ending {
  finish_reason?: string | null;
  message?: { refusal?: string | null };
  delta?: { refusal?: string | null };
}

/** A refused or cut off answer also arrives as a success, with an empty or incomplete text. */
function throwIfIncomplete(choice: Ending | undefined): void {
  const refusal = choice?.message?.refusal ?? choice?.delta?.refusal;
  const isRefused = Boolean(refusal) || choice?.finish_reason === 'content_filter';
  if (!isRefused && choice?.finish_reason !== 'length') return;
  throw new AppError({
    code: isRefused ? 'PROVIDER_REFUSED' : 'PROVIDER_CUT_OFF',
    message: refusal || `The answer ended with "${choice?.finish_reason}".`,
    retryable: false,
    context: 'openrouter',
  });
}

async function* readText(
  stream: Stream,
  onAnswer?: AIContentRequest['onAnswer'],
): AsyncGenerator<string> {
  let isFirst = true;
  const endings: Ending[] = [];
  try {
    for await (const chunk of stream) {
      throwIfFailed(chunk as WithError);
      // The model is known at once, the cost only with the last part.
      if (isFirst || chunk.usage) onAnswer?.(readAnswer(chunk));
      isFirst = false;
      const choice = chunk.choices[0];
      throwIfFailed(choice as WithError | undefined);
      if (choice?.delta?.content) yield choice.delta.content;
      if (choice?.finish_reason || (choice?.delta as Ending['delta'])?.refusal)
        endings.push(choice);
    }
    // Only now, because the cost arrives after the part that ends the answer.
    endings.forEach(throwIfIncomplete);
  } catch (error) {
    const mapped = mapOpenRouterError(error);
    if (mapped.status === 429) openRouterBreaker().recordFailure();
    throw readable(error);
  }
  openRouterBreaker().recordSuccess();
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
  options.onAnswer?.(readAnswer(completion));
  throwIfIncomplete(completion.choices?.[0]);
  const { usage } = completion;
  return {
    text: completion.choices?.[0]?.message?.content ?? '',
    usage: usage && {
      promptTokens: usage.prompt_tokens,
      completionTokens: usage.completion_tokens,
      totalTokens: usage.total_tokens,
    },
  };
}

const contentOptions = (request: AIContentRequest, privacy: OpenRouterPrivacy): BodyOptions => ({
  ...request,
  privacy,
  messages: [...systemMessage(request.system), { role: 'user', content: request.prompt }],
});

async function createChatSession(
  request: AIChatSessionRequest,
  privacy: OpenRouterPrivacy,
): Promise<ProviderChatSession> {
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
        { ...request, privacy, messages: [...messages, question] },
        request.signal,
      );
      return (async function* () {
        let answer = '';
        for await (const text of readText(stream, request.onAnswer)) {
          answer += text;
          yield { text };
        }
        // Only a complete turn becomes part of the conversation.
        messages.push(question, { role: 'assistant', content: answer });
      })();
    },
  };
}

/** Without settings the strict rules apply. */
export function createOpenRouterProvider(
  privacy: OpenRouterPrivacy = openRouterSettings(undefined),
): AIProvider {
  return {
    id: 'openrouter',
    capabilities: openRouterCapabilities(),
    generateContent: (request) => complete(contentOptions(request, privacy), request.signal),
    async *generateContentStream(request): AsyncGenerator<AIStreamChunk> {
      const stream = await openStream(contentOptions(request, privacy), request.signal);
      for await (const text of readText(stream, request.onAnswer)) yield { text };
      yield { done: true };
    },
    createChatSession: (request) => createChatSession(request, privacy),
    forSettings: (aiSettings) =>
      createOpenRouterProvider(openRouterSettings(aiSettings.openRouter)),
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
