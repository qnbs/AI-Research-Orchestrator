import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  captureOpenRouterReturn,
  SIGN_IN_STORAGE_KEY,
  takeOpenRouterReturn,
} from '../../openRouterReturn';
import { finishOpenRouterSignIn, startOpenRouterSignIn } from './openrouterSignIn';

const { saveProviderApiKey } = vi.hoisted(() => ({ saveProviderApiKey: vi.fn() }));
vi.mock('../apiKeyService', () => ({
  saveProviderApiKey,
  validateApiKeyFormat: (key: string) => key.startsWith('sk-or-'),
}));
const fetchMock = vi.fn<typeof fetch>();
const digest = vi.fn(async (_name: string, _data: BufferSource) => new Uint8Array(32).buffer);

/** Comes back from OpenRouter with these parameters. */
const comeBack = (parameters: Record<string, string>) => {
  window.history.replaceState(null, '', `/?${new URLSearchParams(parameters)}`);
  captureOpenRouterReturn();
};
const start = async () => new URL(await startOpenRouterSignIn()).searchParams;

beforeEach(() => {
  sessionStorage.clear();
  takeOpenRouterReturn();
  saveProviderApiKey.mockReset();
  digest.mockClear();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response('{"key":"sk-or-v1-new"}'));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(crypto.subtle, 'digest').mockImplementation(digest as never);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('sign-in with OpenRouter', () => {
  it('sends a hashed challenge and a state, never the verifier', async () => {
    const sent = await start();
    const { verifier, state } = JSON.parse(sessionStorage.getItem(SIGN_IN_STORAGE_KEY) ?? '{}');
    expect(sent.get('code_challenge_method')).toBe('S256');
    expect(sent.get('code_challenge')).toBe('A'.repeat(43));
    expect(sent.get('state')).toBe(state);
    expect(sent.get('callback_url')).toBe(`${window.location.origin}/`);
    expect(verifier).toMatch(/^[\w-]{43}$/);
    expect(sent.toString()).not.toContain(verifier);
    expect(digest.mock.calls[0][0]).toBe('SHA-256');
  });

  it('exchanges the code once and stores the key', async () => {
    const state = (await start()).get('state') ?? '';
    const { verifier } = JSON.parse(sessionStorage.getItem(SIGN_IN_STORAGE_KEY) ?? '{}');
    comeBack({ code: 'one-time', state });
    expect(await finishOpenRouterSignIn()).toBe('saved');
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://openrouter.ai/api/v1/auth/keys');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      code: 'one-time',
      code_verifier: verifier,
      code_challenge_method: 'S256',
    });
    expect(saveProviderApiKey).toHaveBeenCalledWith('openrouter', 'sk-or-v1-new');
    expect(sessionStorage.getItem(SIGN_IN_STORAGE_KEY)).toBeNull();
    expect(await finishOpenRouterSignIn()).toBe('none');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('does not use a code with a foreign state, or one that this tab did not ask for', async () => {
    await start();
    comeBack({ code: 'x', state: 'foreign' });
    expect(await finishOpenRouterSignIn()).toBe('mismatch');
    comeBack({ code: 'x', state: 'any' });
    expect(await finishOpenRouterSignIn()).toBe('mismatch');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not use an old sign-in', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const state = (await start()).get('state') ?? '';
    vi.setSystemTime(Date.now() + 31 * 60_000);
    comeBack({ code: 'x', state });
    expect(await finishOpenRouterSignIn()).toBe('mismatch');
  });

  it('reports a cancelled and a failed sign-in and stores nothing', async () => {
    await start();
    comeBack({ error: 'access_denied' });
    expect(await finishOpenRouterSignIn()).toBe('cancelled');

    const state = (await start()).get('state') ?? '';
    fetchMock.mockImplementation(async () => new Response('{}', { status: 403 }));
    comeBack({ code: 'x', state });
    expect(await finishOpenRouterSignIn()).toBe('failed');
    expect(saveProviderApiKey).not.toHaveBeenCalled();
  });
});
