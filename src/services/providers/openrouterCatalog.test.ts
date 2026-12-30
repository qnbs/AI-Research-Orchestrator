import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAllCircuitBreakers } from '../../lib/circuitBreaker';
import { parseOpenRouterModels } from '../../lib/openRouterModels';
import { OPENROUTER_DEFAULT_MODEL, openRouterEffort } from './modelCatalog';
import {
  knownOpenRouterModel,
  loadOpenRouterCatalog,
  reloadOpenRouterCatalogForTests,
} from './openrouterCatalog';

const { getProviderApiKey } = vi.hoisted(() => ({ getProviderApiKey: vi.fn() }));
vi.mock('../apiKeyService', () => ({ getProviderApiKey }));

const fetchMock = vi.fn<typeof fetch>();
const list = (...names: string[]) =>
  new Response(
    JSON.stringify({
      data: names.map((id) => ({
        id,
        name: id,
        context_length: 1000,
        pricing: { prompt: '0', completion: '0' },
        supported_parameters: ['response_format'],
      })),
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
const requests = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    url: String(url),
    authorization: new Headers(init?.headers).get('Authorization'),
  }));

beforeEach(() => {
  localStorage.clear();
  resetAllCircuitBreakers();
  reloadOpenRouterCatalogForTests();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  getProviderApiKey.mockReset();
  getProviderApiKey.mockResolvedValue(null);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('loadOpenRouterCatalog', () => {
  it('loads the public list without a key and stores it for a day', async () => {
    fetchMock.mockResolvedValueOnce(list('a/b:free'));
    expect(await loadOpenRouterCatalog()).toMatchObject({ allowed: null, isUnchecked: false });
    expect(requests()).toEqual([
      { url: 'https://openrouter.ai/api/v1/models', authorization: null },
    ]);

    reloadOpenRouterCatalogForTests();
    expect((await loadOpenRouterCatalog()).models[0].id).toBe('a/b:free');
    expect(knownOpenRouterModel(' a/b:free ')?.contextLength).toBe(1000);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('tells the adapter the thinking levels of a listed model', async () => {
    const reasoning = { supported_efforts: ['high', 'medium'] };
    const model = { id: 'a/thinks', supported_parameters: ['reasoning'], reasoning };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: [model] })));
    await loadOpenRouterCatalog();
    // It has no low level, so the weakest it has.
    expect(openRouterEffort('a/thinks', 'low', knownOpenRouterModel('a/thinks'))).toBe('medium');
  });

  it('believes the list when a suggested model offers no levels any more', () => {
    const [listed] = parseOpenRouterModels({ data: [{ id: OPENROUTER_DEFAULT_MODEL }] });
    expect(openRouterEffort(OPENROUTER_DEFAULT_MODEL, 'high', listed)).toBeUndefined();
    expect(openRouterEffort(OPENROUTER_DEFAULT_MODEL, 'high')).toBe('high');
  });

  it('does not take an empty stored list for a loaded one', async () => {
    const empty = JSON.stringify({ loadedAt: Date.now(), models: [] });
    localStorage.setItem('aro-openrouter-models', empty);
    fetchMock.mockResolvedValueOnce(list('a/b:free'));
    expect((await loadOpenRouterCatalog()).models).toHaveLength(1);
  });

  it('asks with the key what the account allows, and stores neither key nor answer', async () => {
    getProviderApiKey.mockResolvedValue('sk-or-first');
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('/user') ? list('a/b:free') : list('a/b:free', 'c/d:free'),
    );
    const { models, allowed } = await loadOpenRouterCatalog();
    expect(models).toHaveLength(2);
    expect([...(allowed ?? [])]).toEqual(['a/b:free']);
    expect(requests()[0].authorization).toBeNull();
    expect(requests()[1].authorization).toBe('Bearer sk-or-first');
    const stored = JSON.stringify({ ...localStorage });
    expect(stored).not.toContain('sk-or-first');
    expect(stored).not.toContain('allowed');
  });

  it('uses the answer for exactly that key', async () => {
    getProviderApiKey.mockResolvedValue('sk-or-first');
    fetchMock.mockImplementation(async () => list('a/b:free'));
    await loadOpenRouterCatalog();
    await loadOpenRouterCatalog();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    getProviderApiKey.mockResolvedValue('sk-or-second');
    await loadOpenRouterCatalog();
    expect(requests().at(-1)?.authorization).toBe('Bearer sk-or-second');

    getProviderApiKey.mockResolvedValue(null);
    expect((await loadOpenRouterCatalog()).allowed).toBeNull();
  });

  it('still shows the public list when the account cannot be asked', async () => {
    getProviderApiKey.mockResolvedValue('sk-or-bad');
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('/user') ? new Response('{}', { status: 401 }) : list('a/b:free'),
    );
    expect(await loadOpenRouterCatalog()).toMatchObject({
      allowed: null,
      isUnchecked: true,
      models: [{}],
    });
  });

  it('takes an empty account list for what it says: no model is allowed', async () => {
    getProviderApiKey.mockResolvedValue('sk-or-strict');
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('/user') ? list() : list('a/b:free'),
    );
    const { allowed, isUnchecked } = await loadOpenRouterCatalog();
    expect(allowed?.size).toBe(0);
    expect(isUnchecked).toBe(false);
  });

  it('does not take an answer without a list for an empty one', async () => {
    getProviderApiKey.mockResolvedValue('sk-or-odd');
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('/user') ? new Response('{}') : list('a/b:free'),
    );
    expect(await loadOpenRouterCatalog()).toMatchObject({ allowed: null, isUnchecked: true });
  });

  const oldList = () =>
    JSON.stringify({ loadedAt: 1, models: [{ id: 'old/one', parameters: [] }] });

  it.each([
    ['the public list', 'models'],
    ['the account', 'user'],
  ])('ends with the cancellation while it asks for %s', async (_what, path) => {
    localStorage.setItem('aro-openrouter-models', oldList());
    getProviderApiKey.mockResolvedValue('sk-or-first');
    const controller = new AbortController();
    fetchMock.mockImplementation(async (url) => {
      if (!String(url).endsWith(`/${path}`)) return list('a/b:free');
      controller.abort();
      throw new DOMException('Cancelled', 'AbortError');
    });
    await expect(loadOpenRouterCatalog(controller.signal)).rejects.toThrow();
  });

  it('stops asking for a while when the list keeps failing', async () => {
    fetchMock.mockImplementation(async () => new Response('{}', { status: 404 }));
    for (let i = 0; i < 5; i += 1) await expect(loadOpenRouterCatalog()).rejects.toThrow('404');
    await expect(loadOpenRouterCatalog()).rejects.toThrow('Circuit open');
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('checks a corrected key at once, however often the wrong one was refused', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      const isRefused = new Headers(init?.headers).get('Authorization') === 'Bearer sk-or-wrong';
      return isRefused ? new Response('{}', { status: 401 }) : list('a/b:free');
    });
    getProviderApiKey.mockResolvedValue('sk-or-wrong');
    for (let i = 0; i < 6; i += 1) await loadOpenRouterCatalog();
    getProviderApiKey.mockResolvedValue('sk-or-right');
    expect((await loadOpenRouterCatalog()).allowed?.size).toBe(1);
  });

  it('falls back to an old list, but fails without any', async () => {
    fetchMock.mockImplementation(async () => new Response('{}', { status: 404 }));
    await expect(loadOpenRouterCatalog()).rejects.toThrow('HTTP 404');

    const loadedAt = Date.now() - 48 * 3_600_000;
    localStorage.setItem(
      'aro-openrouter-models',
      JSON.stringify({ loadedAt, models: [{ id: 'old/one', parameters: [] }] }),
    );
    expect(await loadOpenRouterCatalog()).toMatchObject({ loadedAt, models: [{ id: 'old/one' }] });
  });

  it('ignores a damaged stored list', async () => {
    localStorage.setItem('aro-openrouter-models', '{"loadedAt":1,"models":[null]}');
    expect(knownOpenRouterModel('a/b')).toBeUndefined();
  });
});
