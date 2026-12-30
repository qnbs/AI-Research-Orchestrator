import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAllCircuitBreakers } from '../../lib/circuitBreaker';
import { isAbortError } from '../../lib/errors';
import { loadOpenRouterAccount } from './openrouterAccount';

const { getProviderApiKey } = vi.hoisted(() => ({ getProviderApiKey: vi.fn() }));
vi.mock('../apiKeyService', () => ({ getProviderApiKey }));
const fetchMock = vi.fn<typeof fetch>();
const respond = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  fetchMock.mockReset();
  resetAllCircuitBreakers();
  vi.stubGlobal('fetch', fetchMock);
  getProviderApiKey.mockResolvedValue('sk-or-v1-test');
});
afterEach(() => vi.unstubAllGlobals());

describe('loadOpenRouterAccount', () => {
  it('reads limits, spending and the free requests of the day', async () => {
    respond({
      data: {
        limit_remaining: 4.5,
        usage: 0.5,
        is_free_tier: false,
        free_model_daily_requests: { used: 8, limit: 50, remaining: 42 },
      },
    });
    expect(await loadOpenRouterAccount()).toEqual({
      limitRemaining: 4.5,
      usage: 0.5,
      isFreeTier: false,
      freeRequests: { limit: 50, remaining: 42 },
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://openrouter.ai/api/v1/key');
  });

  it('does not invent values that are missing', async () => {
    respond({ data: { limit_remaining: null, is_free_tier: true } });
    expect(await loadOpenRouterAccount()).toEqual({
      limitRemaining: null,
      usage: undefined,
      isFreeTier: true,
      freeRequests: undefined,
    });
    // No limit and an unknown limit are not the same.
    respond({ data: { limit_remaining: 'much', usage: '3' } });
    const { limitRemaining, usage } = await loadOpenRouterAccount();
    expect([limitRemaining, usage]).toEqual([undefined, undefined]);
  });

  it.each([{}, { data: null }, { data: 'ok' }, null])(
    'does not call the answer %j a working key',
    async (body) => {
      respond(body);
      await expect(loadOpenRouterAccount()).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    },
  );

  it('does not call an answer that breaks off a working key', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"data": {"usa'));
    await expect(loadOpenRouterAccount()).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  });

  /** Waits, as a slow server does, until the request is cancelled. */
  const untilCancelled = (signal?: AbortSignal | null) =>
    new Promise<never>((_, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason as Error));
    });

  it.each([
    ['before the answer', (init?: RequestInit) => untilCancelled(init?.signal)],
    [
      'while the answer is read',
      async (init?: RequestInit) =>
        Object.assign(new Response('{}'), { json: () => untilCancelled(init?.signal) }),
    ],
    [
      'while a refusal is read',
      async (init?: RequestInit) =>
        Object.assign(new Response('{}', { status: 401 }), {
          json: () => untilCancelled(init?.signal),
        }),
    ],
  ])('stays cancelled %s and does not ask again', async (_moment, answer) => {
    fetchMock.mockImplementation((_url, init) => answer(init));
    const controller = new AbortController();
    const result = loadOpenRouterAccount(controller.signal);
    const check = expect(result).rejects.toSatisfy(isAbortError);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    controller.abort();
    await check;
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('stops asking during an outage, but not after a refused key', async () => {
    const ask = () => loadOpenRouterAccount().catch((error: unknown) => error);
    fetchMock.mockImplementation(async () => new Response('{}', { status: 401 }));
    for (let i = 0; i < 6; i += 1) await ask();
    expect(fetchMock).toHaveBeenCalledTimes(6);
    fetchMock.mockImplementation(async () => new Response('{}', { status: 503 }));
    for (let i = 0; i < 6; i += 1) await ask();
    expect(fetchMock).toHaveBeenCalledTimes(11);
    expect(await ask()).toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  });

  it('reports a rejected key, and sends nothing without one', async () => {
    respond({ error: { code: 401, message: 'No auth credentials found' } }, 401);
    await expect(loadOpenRouterAccount()).rejects.toMatchObject({ code: 'PROVIDER_AUTH' });
    getProviderApiKey.mockResolvedValue(null);
    await expect(loadOpenRouterAccount()).rejects.toMatchObject({ code: 'NO_API_KEY' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
