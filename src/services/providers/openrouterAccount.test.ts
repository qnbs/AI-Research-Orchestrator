import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadOpenRouterAccount } from './openrouterAccount';

const { getProviderApiKey } = vi.hoisted(() => ({ getProviderApiKey: vi.fn() }));
vi.mock('../apiKeyService', () => ({ getProviderApiKey }));
const fetchMock = vi.fn<typeof fetch>();
const respond = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  fetchMock.mockReset();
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
      usage: 0,
      isFreeTier: true,
      freeRequests: undefined,
    });
  });

  it('reports a rejected key, and sends nothing without one', async () => {
    respond({ error: { code: 401, message: 'No auth credentials found' } }, 401);
    await expect(loadOpenRouterAccount()).rejects.toMatchObject({ code: 'PROVIDER_AUTH' });
    getProviderApiKey.mockResolvedValue(null);
    await expect(loadOpenRouterAccount()).rejects.toMatchObject({ code: 'NO_API_KEY' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
