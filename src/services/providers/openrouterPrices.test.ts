import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAllCircuitBreakers } from '../../lib/circuitBreaker';
import { reloadOpenRouterCatalogForTests } from './openrouterCatalog';
import { loadOpenRouterPrice, longestOpenRouterAnswer } from './openrouterPrices';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  localStorage.clear();
  resetAllCircuitBreakers();
  reloadOpenRouterCatalogForTests();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('loadOpenRouterPrice', () => {
  const priced = (prompt: string, completion: string) =>
    new Response(JSON.stringify({ data: [{ id: 'a/paid', pricing: { prompt, completion } }] }), {
      headers: { 'Content-Type': 'application/json' },
    });

  it('loads the list when there is none, also for a routing variant', async () => {
    fetchMock.mockResolvedValueOnce(priced('0.00000015', '0.0000006'));
    // Rounded, so that the highest price sent is not a hair below the real one.
    expect(await loadOpenRouterPrice('a/paid:floor')).toEqual({ input: 0.15, output: 0.6 });
    expect(await loadOpenRouterPrice('a/paid:nitro')).toEqual({ input: 0.15, output: 0.6 });
    expect(await loadOpenRouterPrice('a/paid:online')).toBeNull();
    expect(await loadOpenRouterPrice('a/unknown')).toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('needs no list for a free model', async () => {
    expect(await loadOpenRouterPrice('a/b:free')).toEqual({ input: 0, output: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not calculate with the prices of an old list', async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 20), toFake: ['Date'] });
    fetchMock.mockResolvedValueOnce(priced('0', '0'));
    expect(await loadOpenRouterPrice('a/paid')).toEqual({ input: 0, output: 0 });
    vi.setSystemTime(Date.UTC(2026, 11, 22));
    fetchMock.mockRejectedValue(new TypeError('offline'));
    expect(await loadOpenRouterPrice('a/paid')).toBeNull();
  });

  it('knows no price without any list, and passes a cancellation on', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    expect(await loadOpenRouterPrice('a/paid')).toBeNull();
    await expect(loadOpenRouterPrice('a/paid', AbortSignal.abort())).rejects.toThrow();
  });
});

describe('longestOpenRouterAnswer', () => {
  it('stays within the length of the model and the room that the question leaves', async () => {
    const limits = { context_length: 40_000, top_provider: { max_completion_tokens: 8_192 } };
    const pricing = { prompt: '0.000001', completion: '0.000001' };
    const data = [
      { id: 'a/short', pricing, ...limits },
      { id: 'a/open', pricing, context_length: 40_000, top_provider: null },
    ];
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data })));
    expect(longestOpenRouterAnswer('a/short', 0)).toBe(32_000);
    await loadOpenRouterPrice('a/short');
    expect(longestOpenRouterAnswer('a/short:floor', 1_000)).toBe(8_192);
    // The input is only an estimate, so a quarter more is kept free for it.
    expect(longestOpenRouterAnswer('a/short', 30_000)).toBe(2_500);
    expect(longestOpenRouterAnswer('a/open', 1_000)).toBe(32_000);
    // No room can only be a wrong estimate, and must not send a limit of zero or less.
    expect(longestOpenRouterAnswer('a/open', 40_000)).toBe(1_500);
  });
});
