import { AppError } from '../../lib/errors';
import type { Settings } from '../../types';
import type { AIProvider } from './provider';
import type { AIProviderId } from './types';

const providerCache = new Map<AIProviderId, AIProvider>();

/**
 * Dynamic imports keep the SDKs in separate chunks and out of the initial bundle. The heuristic
 * adapter is local and has no external dependencies.
 */
const PROVIDER_LOADERS: Record<AIProviderId, () => Promise<AIProvider>> = {
  gemini: async () => (await import('./gemini')).createGeminiProvider(),
  openai: async () => (await import('./openai')).createOpenAIProvider(),
  anthropic: async () => (await import('./anthropic')).createAnthropicProvider(),
  openrouter: async () => (await import('./openrouter')).createOpenRouterProvider(),
  ollama: async () => (await import('./ollama')).createOllamaProvider(),
  heuristic: async () => (await import('./heuristic')).createHeuristicProvider(),
};

/** Lazily loads and caches a live AI provider implementation. */
export async function getProvider(id: AIProviderId): Promise<AIProvider> {
  const cached = providerCache.get(id);
  if (cached) return cached;

  // Stored settings can hold an id that this version does not know.
  if (!Object.hasOwn(PROVIDER_LOADERS, id)) {
    throw new AppError({
      code: 'VALIDATION',
      message: `Unknown AI provider: ${String(id)}`,
      retryable: false,
    });
  }
  const provider = await PROVIDER_LOADERS[id]();
  providerCache.set(id, provider);
  return provider;
}

/** Clears cached provider instances. Called when keys/settings change or in tests. */
export function resetProviderInstances(): void {
  for (const provider of providerCache.values()) {
    provider.reset?.();
  }
  providerCache.clear();
}

/**
 * Resolves the active provider for a settings object.
 * 'heuristic' reaches the transport layer only when explicitly selected as a
 * provider; normally the facade's heuristic fork handles heuristic mode before
 * calling the provider.
 */
export async function getProviderForSettings(
  aiSettings: Pick<Settings['ai'], 'provider' | 'openRouter'>,
): Promise<AIProvider> {
  const id = aiSettings.provider ?? 'gemini';
  const provider = await getProvider(id);
  // Binds the user's rules here, so that no call site can forget them.
  return provider.forSettings?.(aiSettings) ?? provider;
}
