import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sleepAbortableMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock('../lib/resilience', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/resilience')>();
  return {
    ...actual,
    sleepAbortable: sleepAbortableMock,
  };
});

import { searchAndFetchArxiv, searchAndFetchArxivDetailed } from './arxivUtils';

const atom = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>http://arxiv.org/abs/2301.99999v1</id>
    <title> Test Title </title>
    <summary> Quantum abstract here. </summary>
    <published>2023-01-15T12:00:00Z</published>
    <author><name>Jane Doe</name></author>
    <category term="cs.AI"/>
  </entry>
</feed>`;

describe('arxivUtils', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    sleepAbortableMock.mockReset();
    sleepAbortableMock.mockResolvedValue(undefined);
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => new AbortController().signal);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('searches arXiv for the topic terms only, without stopwords or field syntax', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, text: async () => atom });
    globalThis.fetch = fetchMock;

    await searchAndFetchArxivDetailed('effects of quantum "annealing" (2024)', 5);

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get('search_query')).toBe(
      'all:"quantum" OR all:"annealing" OR all:"2024"',
    );
  });

  it('over-fetches so that filtering does not underfill the result', async () => {
    const onTopic = atom.slice(atom.indexOf('<entry>'), atom.indexOf('</feed>'));
    // Off-topic entries come first: cutting before filtering would return none.
    const offTopic = onTopic.replace('Quantum abstract here.', 'Unrelated abstract.');
    const feed = atom.replace(onTopic, offTopic.repeat(2) + onTopic.repeat(2));
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, text: async () => feed });
    globalThis.fetch = fetchMock;

    const result = await searchAndFetchArxivDetailed('quantum', 2);

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get('max_results')).toBe('6');
    expect(result.articles).toHaveLength(2);
  });

  it('drops preprints that do not cover the topic', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, text: async () => atom });

    await expect(searchAndFetchArxivDetailed('hypertension treatment', 5)).resolves.toMatchObject({
      articles: [],
      outcome: 'success_empty',
    });
  });

  it('searchAndFetchArxiv maps Atom entries', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => atom,
    });

    const rows = await searchAndFetchArxiv('quantum', 5);
    expect(rows).toHaveLength(1);
    expect(rows[0].pmid).toBe('arxiv:2301.99999');
    expect(rows[0].title).toContain('Test Title');
  });

  it('returns parse_error when the response is not an Atom feed', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => '<?xml version="1.0"?><error><message>rate limit</message></error>',
    });
    await expect(searchAndFetchArxivDetailed('x', 1)).resolves.toMatchObject({
      articles: [],
      outcome: 'parse_error',
    });
  });

  it('returns http_error outcome on non-OK HTTP without long retry', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    await expect(searchAndFetchArxivDetailed('x', 1)).resolves.toMatchObject({
      articles: [],
      outcome: 'http_error',
      httpStatus: 404,
    });
  });

  it('searchAndFetchArxiv wrapper returns articles only', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    await expect(searchAndFetchArxiv('x', 1)).resolves.toEqual([]);
  });

  it('returns parse_error for a foreign-namespace feed element', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        '<?xml version="1.0"?><feed xmlns="http://example.com/not-atom"><entry><title>x</title></entry></feed>',
    });
    await expect(searchAndFetchArxivDetailed('x', 1)).resolves.toMatchObject({
      outcome: 'parse_error',
    });
  });

  it('propagates abort when signal aborts inside fetch after call starts', async () => {
    const ac = new AbortController();
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      ac.abort();
      throw new Error('network');
    });
    await expect(searchAndFetchArxivDetailed('topic', 1, ac.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('aborts during backoff without swallowing AbortError', async () => {
    const ac = new AbortController();
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('network'));
    sleepAbortableMock.mockImplementation(() => new Promise<void>(() => {}));

    const promise = searchAndFetchArxiv('topic', 1, ac.signal);
    await Promise.resolve();
    ac.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });
});
