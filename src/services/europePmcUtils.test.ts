import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockFetch = vi.hoisted(() => vi.fn());
vi.mock('../lib/externalFetch', () => ({ fetchWithExternalPolicy: mockFetch }));

import { resetAllCircuitBreakers } from '../lib/circuitBreaker';

import { describePreprintSearch, plainText, searchPreprints } from './europePmcUtils';

const record = (doi: string, abstractText: string) => ({
  doi,
  title: `Study ${doi}`,
  authorString: 'Doe J, Roe R.',
  abstractText,
  pubYear: '2026',
  bookOrReportDetails: { publisher: 'medRxiv' },
  keywordList: { keyword: ['sleep'] },
});

const respond = (result: unknown) =>
  mockFetch.mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ resultList: { result } }),
  });

describe('searchPreprints', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    resetAllCircuitBreakers();
  });

  it('maps a record to a citable preprint', async () => {
    respond([record('10.1101/abc', '<h4>Background</h4>Quantum <i>sleep</i> study.')]);

    const { articles, outcome } = await searchPreprints('quantum', 5);

    expect(outcome).toBe('success_with_results');
    expect(articles[0]).toMatchObject({
      pmid: 'doi:10.1101/abc',
      articleId: { type: 'doi', value: '10.1101/abc' },
      authors: 'Doe J, Roe R',
      journal: 'medRxiv (preprint)',
      summary: 'Background Quantum sleep study.',
      sourceClass: 'preprint-retrieved',
      publicationTypes: ['Preprint'],
    });
  });

  it('asks only for preprints and encodes the query', async () => {
    respond([]);

    await searchPreprints('quantum sleep', 5);

    const url = new URL(mockFetch.mock.calls[0]?.[0] as string);
    expect(url.origin).toBe('https://www.ebi.ac.uk');
    expect(url.searchParams.get('query')).toContain('AND SRC:PPR');
    expect(url.searchParams.get('pageSize')).toBe('15');
  });

  it('reports the query it sent and all matches at the source', async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ hitCount: 812, resultList: { result: [] } })),
    );

    const result = await searchPreprints('quantum sleep', 5);

    expect(result).toMatchObject({ outcome: 'success_empty', total: 812 });
    expect(describePreprintSearch(result)).toEqual([
      expect.objectContaining({ query: result.query, source: 'europepmc', hits: 812 }),
    ]);
  });

  it('reports a search without an answer as failed, not as empty', async () => {
    mockFetch.mockResolvedValue(new Response('', { status: 500 }));

    const [search] = describePreprintSearch(await searchPreprints('quantum sleep', 5));

    expect(search).toMatchObject({ source: 'europepmc', status: 'failed' });
    expect(search).not.toHaveProperty('hits');
    expect(search?.explanation).not.toMatch(/used/);
  });

  it('gives no number of matches when the source names none', async () => {
    respond([record('10.1101/abc', 'Quantum sleep study.')]);

    const [search] = describePreprintSearch(await searchPreprints('quantum sleep', 5));

    expect(search?.explanation).toContain('1 that cover');
    expect(search).not.toHaveProperty('hits');
    expect(search).not.toHaveProperty('status');
  });

  it('limits preprints to the selected period', async () => {
    respond([]);

    await searchPreprints('quantum sleep', 5, undefined, 2021);

    const url = new URL(mockFetch.mock.calls[0]?.[0] as string);
    expect(url.searchParams.get('query')).toContain(
      'AND SRC:PPR AND FIRST_PDATE:[2021-01-01 TO 3000-12-31]',
    );
  });

  it('filters by topic before cutting to the limit and drops uncitable records', async () => {
    respond([
      record('10.1/off', 'Unrelated work.'),
      { ...record('', 'Quantum work.'), doi: undefined },
      record('10.1/a', 'Quantum work.'),
      record('10.1/b', 'Quantum work.'),
    ]);

    const { articles } = await searchPreprints('quantum', 2);

    expect(articles.map((a) => a.doi)).toEqual(['10.1/a', '10.1/b']);
  });

  it('does not call the service for a topic without searchable words', async () => {
    const result = await searchPreprints('  ', 5);

    expect(result.outcome).toBe('success_empty');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('separates failures from empty results', async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 503 });
    await expect(searchPreprints('quantum', 5)).resolves.toMatchObject({
      outcome: 'http_error',
      httpStatus: 503,
    });

    mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.reject(new Error('bad')) });
    await expect(searchPreprints('quantum', 5)).resolves.toMatchObject({ outcome: 'parse_error' });

    respond(undefined);
    await expect(searchPreprints('quantum', 5)).resolves.toMatchObject({ outcome: 'parse_error' });

    mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(null) });
    await expect(searchPreprints('quantum', 5)).resolves.toMatchObject({ outcome: 'parse_error' });

    mockFetch.mockRejectedValueOnce(new TypeError('offline'));
    await expect(searchPreprints('quantum', 5)).resolves.toMatchObject({
      outcome: 'network_error',
    });
  });

  it('passes on a cancellation that arrives while the body is read', async () => {
    const controller = new AbortController();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => {
        controller.abort();
        return Promise.reject(new DOMException('Aborted', 'AbortError'));
      },
    });

    await expect(searchPreprints('quantum', 5, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('stops calling a source that keeps failing', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 503 });
    for (let run = 0; run < 5; run += 1) await searchPreprints('quantum', 5);
    mockFetch.mockClear();

    await expect(searchPreprints('quantum', 5)).resolves.toMatchObject({
      outcome: 'network_error',
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('does not count empty results against the source', async () => {
    respond([]);
    for (let run = 0; run < 6; run += 1) await searchPreprints('quantum', 5);

    expect(mockFetch).toHaveBeenCalledTimes(6);
  });

  it('does not count a cancellation against the source, whatever it rejects with', async () => {
    for (let run = 0; run < 5; run += 1) {
      const controller = new AbortController();
      mockFetch.mockImplementationOnce(() => {
        controller.abort();
        return Promise.reject(new Error('socket closed'));
      });
      await expect(searchPreprints('quantum', 5, controller.signal)).rejects.toMatchObject({
        name: 'AbortError',
      });
    }
    respond([]);

    await expect(searchPreprints('quantum', 5)).resolves.toMatchObject({
      outcome: 'success_empty',
    });
  });

  it('passes an abort on', async () => {
    const controller = new AbortController();
    controller.abort();
    mockFetch.mockRejectedValue(new DOMException('Aborted', 'AbortError'));

    await expect(searchPreprints('quantum', 5, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});

describe('plainText', () => {
  it.each([
    ['10<sup>9</sup> cells', '10^9 cells'],
    ['H<sub>2</sub>O', 'H2O'],
    ['p<0.05 and n>10', 'p<0.05 and n>10'],
    ['risk &lt; 1 &amp; falling', 'risk < 1 & falling'],
    ['<p>One.</p><p>Two.</p>', 'One. Two.'],
    ['Quantum<br/>sleep', 'Quantum sleep'],
    ['<div>Quantum</div><div>sleep</div>', 'Quantum sleep'],
    ['<jats:p>Quantum</jats:p><jats:p>sleep</jats:p>', 'Quantum sleep'],
    ['<title>Background</title>Text', 'Background Text'],
    ['holds if n<nMax and p<alpha', 'holds if n<nMax and p<alpha'],
    ['a<b and c>d', 'a<b and c>d'],
    ['<p class="abstract">Text</p>', 'Text'],
    ['<jats:italic toggle="yes">in vivo</jats:italic>', 'in vivo'],
  ])('reads %s as %s', (markup, text) => {
    expect(plainText(markup)).toBe(text);
  });
});
