import { GoogleGenAI, type ThinkingLevel } from '@google/genai';
import { isAbortLikeError } from '../../lib/abortUtils';
import { AppError } from '../../lib/errors';
import { limitSilence, withinFirstPartLimit } from '../../lib/streamSilence';
import { getProviderApiKey } from '../apiKeyService';
import { acceptsTemperature, acceptsThinkingLevel, CONNECTION_TEST_MODELS } from './modelCatalog';
import { isTextModel, sortModelList } from './modelLists';
import type { AIProvider } from './provider';
import {
  assertGeminiSingle,
  assertGeminiStream,
  createLinkedAbortController,
  extractGeminiEnding,
  PROVIDER_IDENTITIES,
  silentProviderAnswer,
  type GeminiEnding,
} from './providerAnswer';
import type {
  AIChatSessionRequest,
  AIContentRequest,
  AIContentResponse,
  AIJsonSchema,
  AIStreamChunk,
  ProviderChatSession,
  ThinkingEffort,
} from './types';
import { providerCapabilities } from './types';

/**
 * SDK 3 calls `v1` unless told otherwise. Some `-preview` models and the `-latest` aliases
 * exist only on `v1beta`, and a stored setting may still name one of them.
 */
const GEMINI_API_VERSION = 'v1beta';

let client: GoogleGenAI | null = null;
let clientKey: string | null = null;

async function getClient(): Promise<GoogleGenAI> {
  const apiKey = await getProviderApiKey('gemini');
  if (!apiKey) {
    throw new AppError({
      code: 'NO_API_KEY',
      message:
        'Please configure your Gemini API key in Settings. You can get a free key at https://aistudio.google.com.',
      retryable: false,
    });
  }
  if (client === null || clientKey !== apiKey) {
    client = new GoogleGenAI({ apiKey, apiVersion: GEMINI_API_VERSION });
    clientKey = apiKey;
  }
  return client;
}

function resetClient(): void {
  client = null;
  clientKey = null;
}

/**
 * Recursively convert lowercase JSON Schema types into Gemini's uppercase Type
 * enum values (STRING, OBJECT, ARRAY, NUMBER, INTEGER, BOOLEAN).
 */
function toGeminiSchema(schema: AIJsonSchema): Record<string, unknown> {
  if (!schema || typeof schema !== 'object') return schema as Record<string, unknown>;

  const typeMap: Record<string, string> = {
    string: 'STRING',
    object: 'OBJECT',
    array: 'ARRAY',
    number: 'NUMBER',
    integer: 'INTEGER',
    boolean: 'BOOLEAN',
  };

  const converted: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'type' && typeof value === 'string' && value in typeMap) {
      converted[key] = typeMap[value];
    } else if (key === 'properties' && value && typeof value === 'object') {
      converted[key] = Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([k, v]) => [
          k,
          toGeminiSchema(v as AIJsonSchema),
        ]),
      );
    } else if (key === 'items' && value && typeof value === 'object') {
      converted[key] = toGeminiSchema(value as AIJsonSchema);
    } else {
      converted[key] = value;
    }
  }
  return converted;
}

/**
 * Keeps requests out of the logs of the user's Google project. Goes before the project setting:
 * https://ai.google.dev/gemini-api/docs/logs-datasets
 */
const NOT_STORED = { store: false };

function generationParams(request: {
  model: string;
  temperature?: number;
  effort?: ThinkingEffort;
}): Record<string, unknown> {
  const thinkingLevel = (request.effort ?? 'low').toUpperCase() as ThinkingLevel;
  return {
    ...NOT_STORED,
    ...(request.temperature !== undefined && acceptsTemperature('gemini', request.model)
      ? { temperature: request.temperature }
      : {}),
    ...(acceptsThinkingLevel(request.model) ? { thinkingConfig: { thinkingLevel } } : {}),
  };
}

function buildConfig(request: AIContentRequest): Record<string, unknown> {
  const config: Record<string, unknown> = generationParams(request);
  if (request.system !== undefined) config.systemInstruction = request.system;
  if (request.maxOutputTokens !== undefined) config.maxOutputTokens = request.maxOutputTokens;
  if (request.json) config.responseMimeType = 'application/json';
  if (request.jsonSchema) config.responseSchema = toGeminiSchema(request.jsonSchema);
  if (request.webGrounding) config.tools = [{ googleSearch: {} }];
  return config;
}

function extractSources(response: unknown): Array<{ uri: string; title?: string }> | undefined {
  if (!response || typeof response !== 'object') return undefined;
  const candidates = (response as Record<string, unknown>).candidates as unknown[] | undefined;
  if (!Array.isArray(candidates) || candidates.length === 0) return undefined;
  const first = candidates[0] as Record<string, unknown>;
  const meta = first.groundingMetadata as Record<string, unknown> | undefined;
  const chunks = meta?.groundingChunks as unknown[] | undefined;
  if (!Array.isArray(chunks)) return undefined;
  const sources: Array<{ uri: string; title?: string }> = [];
  for (const chunk of chunks) {
    const web = (chunk as Record<string, unknown>)?.web as Record<string, string> | undefined;
    if (web?.uri) {
      sources.push({ uri: web.uri, title: web.title });
    }
  }
  return sources.length > 0 ? sources : undefined;
}

function getGeminiErrorMessage(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return 'An unknown AI error occurred. Please check your network connection.';
  }

  if ('response' in error) {
    const response = (error as Record<string, unknown>).response as Record<string, unknown>;
    const candidates = response?.candidates as Array<Record<string, unknown>> | undefined;
    const candidate = candidates?.[0];
    const finishReason = candidate?.finishReason;
    if (finishReason && finishReason !== 'STOP') {
      switch (finishReason) {
        case 'SAFETY':
          return "The AI's response was blocked due to safety settings. Please modify your query and try again.";
        case 'RECITATION':
          return "The AI's response was blocked because it was too similar to a known source. Please try a different query.";
        case 'MAX_TOKENS':
          return 'The request exceeded the token limit. Please try a more focused query or reduce the number of articles to analyze.';
        default:
          return `The AI's response was blocked for an unknown reason (${String(finishReason)}).`;
      }
    }
  }

  if ('status' in error) {
    const status = (error as Record<string, unknown>).status;
    if (status === 429)
      return 'You have exceeded the API rate limit. Please wait a moment before trying again.';
    if (status === 503) return 'The AI service is currently overloaded. Please try again later.';
    if (status === 401 || status === 403)
      return 'Your Gemini API key is invalid or has been revoked. Please check it in Settings.';
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'An unknown AI error occurred. Please check your network connection.';
}

/** Google answers an invalid key with status 400 and this text. */
const isKeyRejected = (status: unknown, message: string): boolean =>
  status === 401 || status === 403 || /api key (?:is invalid|not valid)/.test(message);

function mapGeminiError(error: unknown): AppError {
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

  const message = getGeminiErrorMessage(error);
  let code:
    | 'PROVIDER_RATE_LIMIT'
    | 'PROVIDER_QUOTA'
    | 'PROVIDER_AUTH'
    | 'PROVIDER_MODEL_UNAVAILABLE'
    | 'PROVIDER_UNAVAILABLE'
    | 'PROVIDER_PARSE_FAILURE' = 'PROVIDER_UNAVAILABLE';
  let retryable = true;

  if (!error || typeof error !== 'object') {
    return new AppError({ code, message, retryable });
  }

  const status = 'status' in error ? (error as Record<string, unknown>).status : undefined;
  const msg = String(message).toLowerCase();

  if (status === 429 || msg.includes('rate limit')) {
    code = 'PROVIDER_RATE_LIMIT';
    retryable = true;
  } else if (status === 404) {
    code = 'PROVIDER_MODEL_UNAVAILABLE';
    retryable = false;
  } else if (isKeyRejected(status, msg)) {
    code = 'PROVIDER_AUTH';
    retryable = false;
  } else if (msg.includes('quota') || msg.includes('billing') || msg.includes('exhausted')) {
    code = 'PROVIDER_QUOTA';
    retryable = false;
  } else if (msg.includes('blocked') || msg.includes('safety') || msg.includes('recitation')) {
    code = 'PROVIDER_PARSE_FAILURE';
    retryable = false;
  }

  return new AppError({
    code,
    message,
    retryable,
    cause: error,
    status: typeof status === 'number' ? status : undefined,
  });
}

export function createGeminiProvider(): AIProvider {
  return {
    id: 'gemini',
    capabilities: providerCapabilities({
      webGrounding: true,
      structuredOutput: { nativeJsonSchema: true },
    }),

    async generateContent(request: AIContentRequest): Promise<AIContentResponse> {
      const ai = await getClient();
      const response = await ai.models.generateContent({
        model: request.model,
        contents: request.prompt,
        config: {
          ...buildConfig(request),
          abortSignal: request.signal,
        },
      });
      const text = response.text ?? '';
      assertGeminiSingle({ response, text });
      return {
        text,
        sources: extractSources(response),
      };
    },

    async *generateContentStream(request: AIContentRequest): AsyncGenerator<AIStreamChunk> {
      const ai = await getClient();
      const { controller, dispose } = createLinkedAbortController(request.signal);
      const silent = () => silentProviderAnswer(PROVIDER_IDENTITIES.gemini);
      try {
        const stream = await withinFirstPartLimit(
          ai.models.generateContentStream({
            model: request.model,
            contents: request.prompt,
            config: {
              ...buildConfig(request),
              abortSignal: controller.signal,
            },
          }),
          silent,
          () => controller.abort(),
        );
        const endings: GeminiEnding[] = [];
        let answer = '';
        for await (const chunk of limitSilence(stream, silent, controller, request.signal)) {
          endings.push(extractGeminiEnding(chunk));
          if (chunk.text) {
            answer += chunk.text;
            yield { text: chunk.text };
          }
        }
        assertGeminiStream({ endings, text: answer });
      } finally {
        controller.abort();
        dispose();
      }
    },

    async createChatSession(request: AIChatSessionRequest): Promise<ProviderChatSession> {
      const ai = await getClient();
      // Keep accepted turns in adapter-owned history so a rejected or cut-off turn
      // cannot remain in the SDK's internal chat history for subsequent requests.
      const acceptedHistory = (request.history ?? []).map((m) => ({
        role: m.role === 'model' ? ('model' as const) : ('user' as const),
        parts: [{ text: m.text }],
      }));
      const baseConfig = {
        systemInstruction: request.system,
        ...generationParams(request),
      };

      return {
        async sendMessageStream({ message }) {
          const { controller, dispose } = createLinkedAbortController(request.signal);
          const silent = () => silentProviderAnswer(PROVIDER_IDENTITIES.gemini);
          const turnConfig = { ...baseConfig, abortSignal: controller.signal };
          let stream: AsyncIterable<{ text?: string }>;
          try {
            const chat = ai.chats.create({
              model: request.model,
              config: turnConfig,
              history: acceptedHistory.map((turn) => ({
                role: turn.role,
                parts: turn.parts.map((part) => ({ ...part })),
              })),
            });
            stream = await withinFirstPartLimit(
              chat.sendMessageStream({ message, config: turnConfig }),
              silent,
              () => controller.abort(),
            );
          } catch (error) {
            dispose();
            throw error;
          }
          return (async function* () {
            try {
              const endings: GeminiEnding[] = [];
              let answer = '';
              for await (const chunk of limitSilence(stream, silent, controller, request.signal)) {
                endings.push(extractGeminiEnding(chunk));
                if (chunk.text) {
                  answer += chunk.text;
                  yield { text: chunk.text };
                }
              }
              assertGeminiStream({ endings, text: answer });
              acceptedHistory.push(
                { role: 'user', parts: [{ text: message }] },
                { role: 'model', parts: [{ text: answer }] },
              );
            } finally {
              controller.abort();
              dispose();
            }
          })();
        },
      };
    },

    mapError: mapGeminiError,

    async testConnection(): Promise<boolean> {
      const ai = await getClient();
      await ai.models.generateContent({
        model: CONNECTION_TEST_MODELS.gemini,
        contents: 'ping',
        config: {
          ...NOT_STORED,
          maxOutputTokens: 1,
          abortSignal: AbortSignal.timeout(15_000),
        },
      });
      return true;
    },

    async listModels({ signal }): Promise<string[]> {
      const ai = await getClient();
      const models: string[] = [];
      const pager = await ai.models.list({ config: { pageSize: 1000, abortSignal: signal } });
      for await (const { name = '', supportedActions } of pager) {
        const model = name.replace(/^models\//, '');
        const generatesContent = supportedActions?.includes('generateContent') ?? true;
        if (generatesContent && isTextModel('gemini', model)) models.push(model);
      }
      return sortModelList('gemini', models);
    },

    reset: resetClient,
  };
}
