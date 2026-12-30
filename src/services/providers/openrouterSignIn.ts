/**
 * Sign-in with OpenRouter: OAuth with PKCE (S256) and state, without a server.
 * https://openrouter.ai/docs/guides/overview/auth/oauth (checked 2026-12-24).
 *
 * The verifier waits in `sessionStorage`, so only the tab that started can finish. It is deleted
 * before the exchange: a code works once.
 */
import { withCircuitBreaker } from '../../lib/circuitBreaker';
import { AppError } from '../../lib/errors';
import { fetchWithExternalPolicy, isRetryableHttpStatus } from '../../lib/externalFetch';
import { SIGN_IN_STORAGE_KEY, takeOpenRouterReturn } from '../../openRouterReturn';
import { saveProviderApiKey, validateApiKeyFormat } from '../apiKeyService';

const AUTH_URL = 'https://openrouter.ai/auth';
const EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys';
/** OpenRouter accepts a code for ten minutes; signing in itself may take a while. */
const EXPIRES_AFTER_MS = 30 * 60_000;

interface PendingSignIn {
  verifier: string;
  state: string;
  startedAt: number;
}

const base64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const randomText = (): string => base64Url(crypto.getRandomValues(new Uint8Array(32)));

/** The app itself, in the root as well as in the GitHub Pages subfolder. */
const callbackUrl = (): string =>
  new URL(import.meta.env.BASE_URL, window.location.origin).toString();

/** Prepares a sign-in and returns the address to open. */
export async function startOpenRouterSignIn(): Promise<string> {
  const pending: PendingSignIn = {
    verifier: randomText(),
    state: randomText(),
    startedAt: Date.now(),
  };
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pending.verifier));
  sessionStorage.setItem(SIGN_IN_STORAGE_KEY, JSON.stringify(pending));
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    callback_url: callbackUrl(),
    code_challenge: base64Url(new Uint8Array(hash)),
    code_challenge_method: 'S256',
    state: pending.state,
    key_label: 'AI Research Orchestrator',
  }).toString();
  return url.toString();
}

function takePending(): PendingSignIn | null {
  const stored = sessionStorage.getItem(SIGN_IN_STORAGE_KEY);
  sessionStorage.removeItem(SIGN_IN_STORAGE_KEY);
  try {
    const pending = JSON.parse(stored ?? 'null') as PendingSignIn | null;
    const age = Date.now() - (pending?.startedAt ?? 0);
    return pending && age >= 0 && age < EXPIRES_AFTER_MS ? pending : null;
  } catch {
    return null;
  }
}

const isKey = (key: unknown): key is string =>
  typeof key === 'string' && validateApiKeyFormat(key, 'openrouter');

const sendCode = (code: string, verifier: string): Promise<Response> =>
  fetchWithExternalPolicy(
    EXCHANGE_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    },
    // A second try would send a code that is already used up.
    { retries: 0 },
  );

async function exchange(code: string, verifier: string): Promise<string> {
  // A refused code is an answer, not an outage: the next sign-in must work at once.
  const response = await withCircuitBreaker('openrouter-sign-in', () => sendCode(code, verifier), {
    isFailure: ({ status }) => isRetryableHttpStatus(status),
  });
  const body = (await response.json().catch(() => null)) as { key?: unknown } | null;
  const key = body?.key;
  if (!response.ok || !isKey(key)) {
    throw new AppError({
      code: 'PROVIDER_AUTH',
      message: `OpenRouter sign-in failed (HTTP ${response.status}).`,
      retryable: false,
      context: 'openrouter',
    });
  }
  return key;
}

export type SignInResult = 'none' | 'saved' | 'cancelled' | 'mismatch' | 'failed';

/** Finishes a sign-in after the return to the app. Stores the key encrypted like a typed one. */
export async function finishOpenRouterSignIn(): Promise<SignInResult> {
  const returned = takeOpenRouterReturn();
  if (!returned) return 'none';
  try {
    const pending = takePending();
    if (returned.code === null) return 'cancelled';
    // Another tab, an old link or a foreign request: the code is not used.
    if (!pending || returned.state !== pending.state) return 'mismatch';
    await saveProviderApiKey('openrouter', await exchange(returned.code, pending.verifier));
    return 'saved';
  } catch {
    return 'failed';
  }
}
