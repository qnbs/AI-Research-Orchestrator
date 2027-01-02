/**
 * Anthropic provider adapter using the Messages API.
 *
 * The SDK is loaded lazily and configured with `dangerouslyAllowBrowser: true`
 * because this is a client-only PWA. Streaming is supported via the SDK async
 * iterator. JSON output is enforced through prompt discipline and the shared
 * parser in the feature facade.
 */

import type { RawMessageStreamEvent } from '@anthropic-ai/sdk/resources/messages';
import { isAbortLikeError } from '../../lib/abortUtils';
import { AppError } from '../../lib/errors';
import { limitSilence, withinFirstPartLimit, type ClosableStream } from '../../lib/streamSilence';
import { getProviderApiKey } from '../apiKeyService';
import { acceptsTemperature, CONNECTION_TEST_MODELS } from './modelCatalog';
import { isTextModel, sortModelList } from './modelLists';
import type { AIProvider } from './provider';
import {
  assertAnthropicSingle,
  assertAnthropicStream,
  createLinkedAbortController,
  PROVIDER_IDENTITIES,
  silentProviderAnswer,
  type AnthropicEnding,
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

let client: import('@anthropic-ai/sdk').Anthropic | null = null;
let clientKey: string | null = null;
let clientBaseUrl: string | null = null;

async function getClient(requestBaseURL?: string): Promise<import('@anthropic-ai/sdk').Anthropic> {
  const apiKey = (await getProviderApiKey('anthropic')) ?? '';
  if (apiKey === '') {
    throw new AppError({
      code: 'NO_API_KEY',
      message: 'Please configure your Anthropic API key in Settings.',
      retryable: false,
    });
  }
  const baseURL = requestBaseURL || undefined;
  if (client === null || clientKey !== apiKey || clientBaseUrl !== baseURL) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    client = new Anthropic({ apiKey, baseURL, dangerouslyAllowBrowser: true });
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

const CODE_OF_STATUS: Partial<
  Record<number, 'PROVIDER_AUTH' | 'PROVIDER_MODEL_UNAVAILABLE' | 'PROVIDER_RATE_LIMIT'>
> = {
  401: 'PROVIDER_AUTH',
  404: 'PROVIDER_MODEL_UNAVAILABLE',
  429: 'PROVIDER_RATE_LIMIT',
};

function mapAnthropicError(error: unknown): AppError {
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

  let message = 'An Anthropic API error occurred.';
  let status: number | undefined;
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
    if (err.error && typeof err.error === 'object') {
      const inner = err.error as Record<string, unknown>;
      if (typeof inner.message === 'string') message = inner.message;
      if (inner.type === 'rate_limit_error') code = 'PROVIDER_RATE_LIMIT';
    }
  }

  const codeOfStatus = status === undefined ? undefined : CODE_OF_STATUS[status];
  if (codeOfStatus) code = codeOfStatus;
  else if (message.toLowerCase().includes('quota')) code = 'PROVIDER_QUOTA';

  return new AppError({
    code,
    message,
    retryable: code === 'PROVIDER_RATE_LIMIT' || code === 'PROVIDER_UNAVAILABLE',
    cause: error,
    status,
  });
}

/** Room for thinking and answer together. Single answers stay below the SDK's limit for streaming. */
const MAX_TOKENS = { single: 16_000, stream: 32_000 };

function generationParams(request: {
  model: string;
  temperature?: number;
  effort?: ThinkingEffort;
}): { temperature: number } | { output_config: { effort: ThinkingEffort } } {
  return acceptsTemperature('anthropic', request.model)
    ? { temperature: request.temperature ?? 0.7 }
    : { output_config: { effort: request.effort ?? 'low' } };
}

function buildSystemPrompt(request: AIContentRequest): string {
  const parts: string[] = [];
  if (request.system) parts.push(request.system);
  if (request.json) {
    parts.push('You must respond with valid JSON only, no markdown fences, no explanatory prose.');
  }
  return parts.join('\n\n');
}

const anthropicSilent = (): AppError => silentProviderAnswer(PROVIDER_IDENTITIES.anthropic);

async function* readAnthropicStream(
  stream: ClosableStream<RawMessageStreamEvent>,
  controller: AbortController,
  callerSignal?: AbortSignal,
): AsyncGenerator<string, string> {
  const endings: AnthropicEnding[] = [];
  let answer = '';
  for await (const event of limitSilence(
    stream,
    anthropicSilent,
    stream.controller ?? controller,
    callerSignal,
  )) {
    if (event.type === 'message_delta') {
      endings.push({ stopReason: event.delta?.stop_reason });
    }
    if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
      answer += event.delta.text;
      yield event.delta.text;
    }
  }
  assertAnthropicStream({ endings, text: answer });
  return answer;
}

export function createAnthropicProvider(): AIProvider {
  return {
    id: 'anthropic',
    capabilities: providerCapabilities({
      supportsCustomBaseUrl: true,
      structuredOutput: { jsonObjectMode: true, nativeJsonSchema: false },
    }),

    async generateContent(request: AIContentRequest): Promise<AIContentResponse> {
      const anthropic = await getClient(request.baseURL);
      const response = await anthropic.messages.create(
        {
          model: request.model,
          max_tokens: request.maxOutputTokens ?? MAX_TOKENS.single,
          ...generationParams(request),
          system: buildSystemPrompt(request) || undefined,
          messages: [{ role: 'user', content: request.prompt }],
        },
        { signal: request.signal },
      );

      const text = extractText(response.content);
      assertAnthropicSingle({ stopReason: response.stop_reason, text });
      return { text };
    },

    async *generateContentStream(request: AIContentRequest): AsyncGenerator<AIStreamChunk> {
      const anthropic = await getClient(request.baseURL);
      const { controller, dispose } = createLinkedAbortController(request.signal);
      try {
        const stream = await withinFirstPartLimit(
          anthropic.messages.create(
            {
              model: request.model,
              max_tokens: request.maxOutputTokens ?? MAX_TOKENS.stream,
              ...generationParams(request),
              system: buildSystemPrompt(request) || undefined,
              messages: [{ role: 'user', content: request.prompt }],
              stream: true,
            },
            { signal: controller.signal },
          ),
          anthropicSilent,
          () => controller.abort(),
        );
        for await (const text of readAnthropicStream(stream, controller, request.signal)) {
          yield { text };
        }
        yield { done: true };
      } finally {
        controller.abort();
        dispose();
      }
    },

    async createChatSession(request: AIChatSessionRequest): Promise<ProviderChatSession> {
      const anthropic = await getClient(request.baseURL);
      const system = request.system;
      const history = (request.history ?? []).map((m) => ({
        role: m.role === 'model' ? ('assistant' as const) : ('user' as const),
        content: m.text,
      }));

      return {
        async sendMessageStream({ message }) {
          const messages = [...history, { role: 'user' as const, content: message }];
          const { controller, dispose } = createLinkedAbortController(request.signal);
          let stream: ClosableStream<RawMessageStreamEvent>;
          try {
            stream = await withinFirstPartLimit(
              anthropic.messages.create(
                {
                  model: request.model,
                  max_tokens: MAX_TOKENS.stream,
                  ...generationParams(request),
                  system,
                  messages,
                  stream: true,
                },
                { signal: controller.signal },
              ),
              anthropicSilent,
              () => controller.abort(),
            );
          } catch (error) {
            dispose();
            throw error;
          }
          return (async function* () {
            const reader = readAnthropicStream(stream, controller, request.signal);
            try {
              let next = await reader.next();
              while (!next.done) {
                yield { text: next.value };
                next = await reader.next();
              }
              // Commit the completed turn so subsequent sends keep multi-turn context.
              history.push({ role: 'user', content: message });
              history.push({ role: 'assistant', content: next.value });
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

    mapError: mapAnthropicError,

    async testConnection(baseURL?: string): Promise<boolean> {
      const anthropic = await getClient(baseURL);
      await anthropic.messages.create(
        {
          model: CONNECTION_TEST_MODELS.anthropic,
          max_tokens: 1,
          messages: [{ role: 'user', content: 'ping' }],
        },
        { signal: AbortSignal.timeout(15_000) },
      );
      return true;
    },

    async listModels({ baseURL, signal }): Promise<string[]> {
      const anthropic = await getClient(baseURL);
      const models: string[] = [];
      for await (const { id } of anthropic.models.list({ limit: 1000 }, { signal })) {
        if (isTextModel('anthropic', id)) models.push(id);
      }
      return sortModelList('anthropic', models);
    },

    reset: resetClient,
  };
}

function extractText(content: unknown): string {
  if (!Array.isArray(content)) return '';
  return content
    .map((block) => {
      if (
        block &&
        typeof block === 'object' &&
        'type' in block &&
        block.type === 'text' &&
        'text' in block
      ) {
        return String(block.text);
      }
      return '';
    })
    .join('');
}
