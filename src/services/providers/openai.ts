/**
 * OpenAI-compatible provider adapter.
 *
 * Supports the official OpenAI API and OpenRouter-compatible endpoints via the
 * configurable `baseURL`. Streaming uses the SDK async iterator; JSON mode is
 * requested through `response_format: { type: 'json_object' }`.
 */

import type { ChatCompletionChunk } from 'openai/resources';
import { isAbortLikeError } from '../../lib/abortUtils';
import { AppError } from '../../lib/errors';
import { limitSilence, withinFirstPartLimit, type ClosableStream } from '../../lib/streamSilence';
import { getProviderApiKey } from '../apiKeyService';
import { acceptsTemperature, CONNECTION_TEST_MODELS } from './modelCatalog';
import { isTextModel, sortModelList } from './modelLists';
import type { AIProvider } from './provider';
import {
  assertOpenAiSingle,
  assertOpenAiStream,
  createLinkedAbortController,
  PROVIDER_IDENTITIES,
  silentProviderAnswer,
  type OpenAiEnding,
} from './providerAnswer';
import type {
  AIChatSessionRequest,
  AIContentRequest,
  AIContentResponse,
  AIStreamChunk,
  ProviderChatSession,
  ThinkingEffort,
} from './types';
import { providerCapabilities } from './types';

let client: import('openai').OpenAI | null = null;
let clientKey: string | null = null;
let clientBaseUrl: string | null = null;

/** Also the regional addresses, such as `eu.api.openai.com`. */
const isOpenAIAddress = (baseURL: string | undefined): boolean =>
  !baseURL || /(?:^|\.)openai\.com\.?$/.test(new URL(baseURL).hostname);

/** A key of OpenRouter in this slot belongs to a custom address and must never reach OpenAI. */
function refuseForeignKey(apiKey: string, baseURL: string | undefined): void {
  if (!apiKey.startsWith('sk-or-') || !isOpenAIAddress(baseURL)) return;
  throw new AppError({
    code: 'PROVIDER_AUTH',
    message: 'The stored key belongs to OpenRouter and was not sent to OpenAI.',
    retryable: false,
  });
}

async function getClient(requestBaseURL?: string): Promise<import('openai').OpenAI> {
  const apiKey = (await getProviderApiKey('openai')) ?? '';
  if (apiKey === '') {
    throw new AppError({
      code: 'NO_API_KEY',
      message: 'Please configure your OpenAI API key in Settings.',
      retryable: false,
    });
  }
  const baseURL = requestBaseURL || undefined;
  refuseForeignKey(apiKey, baseURL);
  if (client === null || clientKey !== apiKey || clientBaseUrl !== baseURL) {
    const { default: OpenAI } = await import('openai');
    client = new OpenAI({ apiKey, baseURL, dangerouslyAllowBrowser: true });
    clientKey = apiKey;
    clientBaseUrl = baseURL ?? null;
  }
  return client;
}

function resetClient(): void {
  client = null;
  clientKey = null;
  clientBaseUrl = null;
}

/** Thinking models reject `temperature` and `max_tokens`; `gpt-4o` rejects only the latter. */
function generationParams(request: {
  model: string;
  temperature?: number;
  effort?: ThinkingEffort;
  maxOutputTokens?: number;
}): {
  temperature?: number;
  reasoning_effort?: ThinkingEffort;
  max_tokens?: number;
  max_completion_tokens?: number;
} {
  const { model, maxOutputTokens } = request;
  const withTemperature = acceptsTemperature('openai', model);
  const limitName =
    !withTemperature || /(?:^|\/)(?:chat)?gpt-4o/i.test(model)
      ? 'max_completion_tokens'
      : 'max_tokens';
  return {
    ...(withTemperature
      ? { temperature: request.temperature ?? 0.7 }
      : { reasoning_effort: request.effort ?? 'low' }),
    ...(maxOutputTokens === undefined ? {} : { [limitName]: maxOutputTokens }),
  };
}

function mapOpenAIError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  // AbortError / SDK APIUserAbortError must never be retried — user cancelled.
  if (isAbortLikeError(error)) {
    return new AppError({
      code: 'PROVIDER_UNAVAILABLE',
      message: error instanceof Error ? error.message : 'Aborted',
      retryable: false,
      cause: error,
    });
  }

  let message = 'An OpenAI API error occurred.';
  let status: number | undefined;
  let errorCode: string | undefined;
  let code:
    | 'PROVIDER_RATE_LIMIT'
    | 'PROVIDER_QUOTA'
    | 'PROVIDER_AUTH'
    | 'PROVIDER_MODEL_UNAVAILABLE'
    | 'PROVIDER_UNAVAILABLE'
    | 'PROVIDER_PARSE_FAILURE' = 'PROVIDER_UNAVAILABLE';

  if (error && typeof error === 'object') {
    const err = error as Record<string, unknown>;
    if (typeof err.message === 'string') message = err.message;
    if (typeof err.status === 'number') status = err.status;
    if (typeof err.code === 'string') errorCode = err.code;
    if (err.error && typeof err.error === 'object') {
      const inner = err.error as Record<string, unknown>;
      if (typeof inner.message === 'string') message = inner.message;
      if (typeof inner.code === 'string') {
        errorCode = inner.code;
        if (inner.code === 'insufficient_quota') code = 'PROVIDER_QUOTA';
        if (inner.code === 'rate_limit_exceeded') code = 'PROVIDER_RATE_LIMIT';
      }
    }
  }

  if (status === 404 || errorCode === 'model_not_found') code = 'PROVIDER_MODEL_UNAVAILABLE';
  else if (status === 401 || status === 403) code = 'PROVIDER_AUTH';
  else if (status === 429) code = 'PROVIDER_RATE_LIMIT';
  else if (message.toLowerCase().includes('quota')) code = 'PROVIDER_QUOTA';
  else if (/rate.?limit/i.test(message)) code = 'PROVIDER_RATE_LIMIT';

  return new AppError({
    code,
    message,
    retryable: code === 'PROVIDER_RATE_LIMIT' || code === 'PROVIDER_UNAVAILABLE',
    cause: error,
    status,
  });
}

const openAiSilent = (): AppError => silentProviderAnswer(PROVIDER_IDENTITIES.openai);

async function* readOpenAiStream(
  stream: ClosableStream<ChatCompletionChunk>,
  controller: AbortController,
  callerSignal?: AbortSignal,
): AsyncGenerator<string, string> {
  const endings: OpenAiEnding[] = [];
  let answer = '';
  for await (const chunk of limitSilence(
    stream,
    openAiSilent,
    stream.controller ?? controller,
    callerSignal,
  )) {
    endings.push(...chunk.choices);
    const text = chunk.choices[0]?.delta?.content;
    if (text) {
      answer += text;
      yield text;
    }
  }
  assertOpenAiStream({ endings, text: answer });
  return answer;
}

export function createOpenAIProvider(): AIProvider {
  return {
    id: 'openai',
    capabilities: providerCapabilities({
      supportsCustomBaseUrl: true,
      structuredOutput: { jsonObjectMode: true, nativeJsonSchema: false },
    }),

    async generateContent(request: AIContentRequest): Promise<AIContentResponse> {
      const openai = await getClient(request.baseURL);
      const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
      if (request.system) messages.push({ role: 'system', content: request.system });
      messages.push({ role: 'user', content: request.prompt });

      const completion = await openai.chat.completions.create(
        {
          model: request.model,
          messages,
          ...generationParams(request),
          response_format: request.json ? { type: 'json_object' } : undefined,
        },
        { signal: request.signal },
      );

      const choice = completion.choices[0];
      const text = choice?.message?.content ?? '';
      assertOpenAiSingle({ choice, text });
      return {
        text,
        usage: completion.usage
          ? {
              promptTokens: completion.usage.prompt_tokens,
              completionTokens: completion.usage.completion_tokens,
              totalTokens: completion.usage.total_tokens,
            }
          : undefined,
      };
    },

    async *generateContentStream(request: AIContentRequest): AsyncGenerator<AIStreamChunk> {
      const openai = await getClient(request.baseURL);
      const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
      if (request.system) messages.push({ role: 'system', content: request.system });
      messages.push({ role: 'user', content: request.prompt });

      const { controller, dispose } = createLinkedAbortController(request.signal);
      try {
        const stream = await withinFirstPartLimit(
          openai.chat.completions.create(
            {
              model: request.model,
              messages,
              ...generationParams(request),
              stream: true,
            },
            { signal: controller.signal },
          ),
          openAiSilent,
          () => controller.abort(),
        );
        for await (const text of readOpenAiStream(stream, controller, request.signal)) {
          yield { text };
        }
        yield { done: true };
      } finally {
        controller.abort();
        dispose();
      }
    },

    async createChatSession(request: AIChatSessionRequest): Promise<ProviderChatSession> {
      const openai = await getClient(request.baseURL);
      const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
      if (request.system) messages.push({ role: 'system', content: request.system });
      for (const m of request.history ?? []) {
        messages.push({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text });
      }

      return {
        async sendMessageStream({ message }) {
          const turnMessages = [...messages, { role: 'user' as const, content: message }];
          const { controller, dispose } = createLinkedAbortController(request.signal);
          let stream: ClosableStream<ChatCompletionChunk>;
          try {
            stream = await withinFirstPartLimit(
              openai.chat.completions.create(
                {
                  model: request.model,
                  messages: turnMessages,
                  ...generationParams(request),
                  stream: true,
                },
                { signal: controller.signal },
              ),
              openAiSilent,
              () => controller.abort(),
            );
          } catch (error) {
            dispose();
            throw error;
          }
          return (async function* () {
            const reader = readOpenAiStream(stream, controller, request.signal);
            try {
              let next = await reader.next();
              while (!next.done) {
                yield { text: next.value };
                next = await reader.next();
              }
              // Commit the completed turn so subsequent sends keep multi-turn context.
              messages.push({ role: 'user', content: message });
              messages.push({ role: 'assistant', content: next.value });
            } finally {
              try {
                await reader.return(undefined as never);
              } finally {
                controller.abort();
                dispose();
              }
            }
          })();
        },
      };
    },

    mapError: mapOpenAIError,

    async testConnection(baseURL?: string): Promise<boolean> {
      const openai = await getClient(baseURL);
      await openai.chat.completions.create(
        {
          model: CONNECTION_TEST_MODELS.openai,
          messages: [{ role: 'user', content: 'ping' }],
          // Thinking counts as output, so a limit of 1 would be too small for an answer.
          ...generationParams({ model: CONNECTION_TEST_MODELS.openai, maxOutputTokens: 256 }),
        },
        { signal: AbortSignal.timeout(15_000) },
      );
      return true;
    },

    async listModels({ baseURL, signal }): Promise<string[]> {
      const openai = await getClient(baseURL);
      // A gateway names its models in its own way, so its list is shown as it is.
      const isVendor = isOpenAIAddress(baseURL);
      const models: { id: string; created: number }[] = [];
      for await (const model of openai.models.list({ signal })) {
        if (!isVendor || isTextModel('openai', model.id)) models.push(model);
      }
      if (isVendor) models.sort((a, b) => b.created - a.created);
      return sortModelList(
        'openai',
        models.map(({ id }) => id),
      );
    },

    reset: resetClient,
  };
}
