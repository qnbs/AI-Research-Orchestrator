/**
 * Provider-agnostic transport primitives for AI backends.
 *
 * Higher-level feature logic (query generation, ranking, synthesis, etc.) stays
 * in the feature facade (`geminiService.ts`). A provider only needs to speak
 * "plain text / JSON / streaming text" so new backends can be plugged in without
 * touching orchestration code.
 */

/** Live backends supported by the factory. */
export type AIProviderId =
  'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'ollama' | 'heuristic';

/** Value persisted in Settings; 'heuristic' is a mode, not a transport provider. */
export type AIProviderSelection = AIProviderId | 'heuristic';

/** Provider-level capability flags used by the facade to choose fallback paths. */
export interface ProviderCapabilities {
  /** Supports streaming token generation. */
  streaming: boolean;
  /**
   * Supports JSON-object output mode (provider may ignore supplied JSON schema).
   * @deprecated Prefer structuredOutput.jsonObjectMode for precise semantics.
   */
  jsonMode: boolean;
  /** Fine-grained structured output guarantees. */
  structuredOutput: {
    /** Provider can return a generic JSON object (schema may be prompt-only). */
    jsonObjectMode: boolean;
    /** Provider enforces a native JSON schema (e.g. Gemini responseSchema). */
    nativeJsonSchema: boolean;
    /** Streaming structured output is available. */
    streamingStructuredOutput: boolean;
  };
  /** Supports live web search / retrieval-augmented generation. */
  webGrounding: boolean;
  /** Supports multi-turn chat sessions. */
  chat: boolean;
  /** Requires an API key (false for local-only backends such as Ollama). */
  requiresApiKey: boolean;
  /** Honors AbortSignal on network requests. */
  supportsAbort: boolean;
  /** Settings UI may expose a custom base URL field. */
  supportsCustomBaseUrl: boolean;
}

/** Build a consistent capability object for provider adapters. */
export function providerCapabilities(
  opts: {
    streaming?: boolean;
    jsonMode?: boolean;
    webGrounding?: boolean;
    chat?: boolean;
    requiresApiKey?: boolean;
    supportsAbort?: boolean;
    supportsCustomBaseUrl?: boolean;
    structuredOutput?: Partial<ProviderCapabilities['structuredOutput']>;
  } = {},
): ProviderCapabilities {
  const structured = {
    jsonObjectMode: opts.structuredOutput?.jsonObjectMode ?? opts.jsonMode ?? true,
    nativeJsonSchema: opts.structuredOutput?.nativeJsonSchema ?? false,
    streamingStructuredOutput: opts.structuredOutput?.streamingStructuredOutput ?? false,
  };
  return {
    streaming: opts.streaming ?? true,
    jsonMode: opts.jsonMode ?? structured.jsonObjectMode,
    structuredOutput: structured,
    webGrounding: opts.webGrounding ?? false,
    chat: opts.chat ?? true,
    requiresApiKey: opts.requiresApiKey ?? true,
    supportsAbort: opts.supportsAbort ?? true,
    supportsCustomBaseUrl: opts.supportsCustomBaseUrl ?? false,
  };
}

/**
 * Typed heuristic adapter operations. Production callers must set
 * `AIContentRequest.heuristicOperation` — the adapter does not guess from
 * prompt substrings.
 */
export const HEURISTIC_OPERATIONS = [
  'tldr',
  'related-online',
  'analysis',
  'synthesis',
  'fallback',
] as const;

export type HeuristicOperation = (typeof HEURISTIC_OPERATIONS)[number];

/** Runtime guard for persisted or caller-supplied heuristic operations. */
export function isHeuristicOperation(value: unknown): value is HeuristicOperation {
  return typeof value === 'string' && (HEURISTIC_OPERATIONS as readonly string[]).includes(value);
}

/**
 * Honest heuristic capability set: local, abortable, no live web, no JSON schema.
 * Shared by the adapter instance and `AI_PROVIDERS.heuristic` so UI and runtime cannot drift.
 */
export function heuristicProviderCapabilities(): ProviderCapabilities {
  return providerCapabilities({
    requiresApiKey: false,
    streaming: true,
    chat: true,
    webGrounding: false,
    supportsAbort: true,
    supportsCustomBaseUrl: false,
    jsonMode: false,
    structuredOutput: {
      jsonObjectMode: false,
      nativeJsonSchema: false,
      streamingStructuredOutput: false,
    },
  });
}

/** Shared by the adapter and `AI_PROVIDERS.openrouter`. The address is fixed. */
export const openRouterCapabilities = (): ProviderCapabilities =>
  providerCapabilities({
    structuredOutput: { jsonObjectMode: true, nativeJsonSchema: false },
  });

/** JSON Schema subset used for structured responses. */
export type AIJsonSchema = Record<string, unknown>;

/** Levels that every thinking model of every vendor supports. */
export type ThinkingEffort = 'low' | 'medium' | 'high';

/** What a response says about itself. A stream may report twice: the model first, then the cost. */
export interface AIAnswerInfo {
  /** The model that answered; a router can pick another one than requested. */
  model?: string;
  costUsd?: number;
}

export interface AIContentRequest {
  /** Told who answered and what it cost. Only OpenRouter reports this. */
  onAnswer?: (answer: AIAnswerInfo) => void;
  /** Highest price in USD per 1M tokens. Only OpenRouter can keep it. */
  maxPrice?: { input: number; output: number };
  /** Provider-specific model identifier. */
  model: string;
  /** User / assistant prompt text. */
  prompt: string;
  /** Optional system instruction. */
  system?: string;
  /** Sampling temperature. */
  temperature?: number;
  /** Optional max output tokens. */
  maxOutputTokens?: number;
  /** Request JSON-only output. */
  json?: boolean;
  /** Optional JSON schema for structured output. */
  jsonSchema?: AIJsonSchema;
  /** Enable native web-grounding when the provider supports it. */
  webGrounding?: boolean;
  /** How much a thinking model may think; `low` when unset. Ignored by models that do not think. */
  effort?: ThinkingEffort;
  /** Optional custom base URL for OpenAI-compatible or Ollama backends. */
  baseURL?: string;
  /** Abort signal. */
  signal?: AbortSignal;
  /**
   * Heuristic adapter only. Ignored by live providers.
   * Missing or unknown values dispatch to the deterministic fallback envelope.
   */
  heuristicOperation?: HeuristicOperation;
}

/** Generic web source extracted by providers that support grounding. */
export interface OnlineSource {
  uri: string;
  title?: string;
}

export interface AIContentResponse {
  text: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  /** Populated when webGrounding was requested and the backend returned sources. */
  sources?: OnlineSource[];
}

export interface AIStreamChunk {
  text?: string;
  done?: boolean;
}

export interface AIChatHistoryMessage {
  role: 'user' | 'model';
  text: string;
}

export interface AIChatSessionRequest {
  onAnswer?: AIContentRequest['onAnswer'];
  model: string;
  system?: string;
  history?: AIChatHistoryMessage[];
  temperature?: number;
  /** Optional custom base URL for OpenAI-compatible or Ollama backends. */
  baseURL?: string;
  /** Abort signal. */
  signal?: AbortSignal;
}

/**
 * Minimal chat session shape shared by live and heuristic adapters.
 * Matches the heuristic `ReportChatSession` interface so the facade can return
 * provider sessions directly.
 */
export interface ProviderChatSession {
  sendMessageStream(params: {
    message: string;
  }): Promise<AsyncGenerator<{ text?: string }, void, unknown>>;
}

/** UI metadata for a selectable provider / heuristic mode. */
export interface ProviderMeta {
  id: AIProviderSelection;
  label: string;
  /** Default model identifier for this provider. */
  defaultModel: string;
  /** Suggested models shown as a datalist; users may still enter free text. */
  modelSuggestions: string[];
  capabilities: ProviderCapabilities;
  /** Short hint shown in the API key input (e.g., "sk-..."). */
  keyHint?: string;
  /** Placeholder for the API key input. */
  keyPlaceholder?: string;
  /** Docs URL for obtaining a key. */
  keyDocsUrl?: string;
  /** Whether the settings UI should show a custom base URL field. */
  supportsBaseUrl?: boolean;
  /** Default base URL when supportsBaseUrl is true. */
  defaultBaseUrl?: string;
}
