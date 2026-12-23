import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resetAllCircuitBreakers } from '../../lib/circuitBreaker';
import type { RankedArticle } from '../../types';
import type { BuiltQuery } from './types';

const mockPubMed = vi.hoisted(() => ({
  searchPubMedForIds: vi.fn(),
  fetchArticleDetails: vi.fn(),
}));

vi.mock('../pubmedUtils', () => ({
  searchPubMedForIds: (...args: unknown[]) => mockPubMed.searchPubMedForIds(...args),
  searchPubMed: async (...args: unknown[]) => {
    const ids = (await mockPubMed.searchPubMedForIds(...args)) as string[];
    return { ids, total: ids.length };
  },
  fetchArticleDetails: (...args: unknown[]) => mockPubMed.fetchArticleDetails(...args),
}));

const mockPreprints = vi.hoisted(() => ({
  searchPreprints: vi.fn(),
}));

vi.mock('../europePmcUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../europePmcUtils')>()),
  searchPreprints: (...args: unknown[]) => mockPreprints.searchPreprints(...args),
  isPreprintRetrievalFailure: (outcome: string) =>
    outcome !== 'success_with_results' && outcome !== 'success_empty',
}));

vi.mock('../apiKeyService', () => ({
  getNcbiApiKey: vi.fn().mockResolvedValue(null),
}));

import { retrieveArticles } from './retriever';

function query(q: string): BuiltQuery {
  return { query: q, explanation: '', meshTerms: [], expandedTerms: [] };
}

describe('retrieveArticles', () => {
  beforeEach(() => {
    resetAllCircuitBreakers();
    vi.clearAllMocks();
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [],
      outcome: 'success_empty',
    });
  });

  it('retrieves and fills defaults for PubMed articles', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1', '2']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([
      { pmid: '1', title: 'Title 1' },
      { pmid: '2', title: 'Title 2', isOpenAccess: true },
    ]);

    const result = await retrieveArticles([query('cancer')], { topic: 't', maxPreprints: 0 });

    expect(result.pubmedCount).toBe(2);
    expect(result.pubmedArticles[0]).toMatchObject({
      pmid: '1',
      title: 'Title 1',
      authors: '',
      summary: '',
      isOpenAccess: false,
    });
    expect(result.pubmedArticles[1].isOpenAccess).toBe(true);
    expect(result.preprintCount).toBe(0);
  });

  it('keeps the provenance fields of PubMed articles', async () => {
    const provenance = {
      doi: '10.1000/x',
      publicationTypes: ['Journal Article', 'Meta-Analysis'],
      abstractStatus: 'available',
      retrievalSource: 'pubmed_efetch',
      retrievedAt: 1767225600000,
    } satisfies Partial<RankedArticle>;
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([{ pmid: '1', title: 'A', ...provenance }]);

    const result = await retrieveArticles([query('cancer')], { topic: 't', maxPreprints: 0 });

    expect(result.pubmedArticles[0]).toMatchObject(provenance);
  });

  it('logs every search with its number of matches, also when one fails', async () => {
    mockPubMed.searchPubMedForIds
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('down'));
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [],
      outcome: 'success_empty',
      query: 'TITLE:"x"',
      total: 4,
    });

    const result = await retrieveArticles([query('a'), query('b')], { topic: 't' });

    expect(result.searches).toEqual([
      { query: 'a', explanation: '', source: 'pubmed', hits: 0 },
      { query: 'b', explanation: '', source: 'pubmed', status: 'failed' },
      expect.objectContaining({ query: 'TITLE:"x"', source: 'europepmc', hits: 4 }),
    ]);
  });

  it('widens the search only until enough articles are found, narrow hits first', async () => {
    mockPubMed.searchPubMedForIds
      .mockResolvedValueOnce(['1'])
      .mockResolvedValueOnce(['2', '1', '3']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);

    const steps = [query('strict'), query('wide'), query('wider')];
    const result = await retrieveArticles(steps, { topic: 't', maxPreprints: 0, enoughPubmed: 3 });

    expect(result.searches.map((search) => [search.query, search.hits])).toEqual([
      ['strict', 1],
      ['wide', 3],
    ]);
    expect(mockPubMed.fetchArticleDetails.mock.calls[0]?.[0]).toEqual(['1', '2', '3']);
  });

  it('does not widen when the narrow search finds enough or PubMed is down', async () => {
    const steps = [query('strict'), query('wide')];
    const options = { topic: 't', maxPreprints: 0, enoughPubmed: 2 };
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);
    mockPubMed.searchPubMedForIds.mockResolvedValueOnce(['1', '2']);
    expect((await retrieveArticles(steps, options)).searches).toHaveLength(1);

    mockPubMed.searchPubMedForIds.mockRejectedValueOnce(new Error('down'));
    expect((await retrieveArticles(steps, options)).searches).toEqual([
      expect.objectContaining({ query: 'strict', status: 'failed' }),
    ]);
  });

  it('deduplicates PMIDs across multiple queries', async () => {
    mockPubMed.searchPubMedForIds
      .mockResolvedValueOnce(['1', '2'])
      .mockResolvedValueOnce(['2', '3']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([
      { pmid: '1', title: 'A' },
      { pmid: '2', title: 'B' },
      { pmid: '3', title: 'C' },
    ]);

    await retrieveArticles([query('a'), query('b')], { topic: 't', maxPreprints: 0 });

    const fetchedIds = mockPubMed.fetchArticleDetails.mock.calls[0][0];
    expect(fetchedIds).toEqual(['1', '2', '3']);
  });

  it('skips arXiv entirely when maxPreprints is 0', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);

    const result = await retrieveArticles([query('x')], { topic: 't', maxPreprints: 0 });

    expect(mockPreprints.searchPreprints).not.toHaveBeenCalled();
    expect(result.preprintCount).toBe(0);
  });

  it('keeps the preprint provenance and sets the initial score', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [
        {
          pmid: 'doi:10.1101/a',
          title: 'Preprint A',
          doi: '10.1101/a',
          sourceClass: 'preprint-retrieved',
          articleType: 'Preprint',
        },
      ],
      outcome: 'success_with_results',
    });

    const result = await retrieveArticles([query('x')], { topic: 't', maxPreprints: 5 });

    expect(result.preprintCount).toBe(1);
    expect(result.preprintArticles[0]).toMatchObject({
      relevanceScore: 50,
      relevanceExplanation: 'Preprint (initial score)',
      doi: '10.1101/a',
      sourceClass: 'preprint-retrieved',
      articleType: 'Preprint',
    });
  });

  it('throws STREAM_ABORTED when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      retrieveArticles([query('x')], { topic: 't', signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'STREAM_ABORTED' });
  });

  it('continues with remaining queries when one PubMed search fails', async () => {
    mockPubMed.searchPubMedForIds
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce(['1']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([{ pmid: '1', title: 'Recovered' }]);

    const result = await retrieveArticles([query('bad'), query('good')], {
      topic: 't',
      maxPreprints: 0,
    });

    expect(result.pubmedCount).toBe(1);
    expect(result.pubmedArticles[0].pmid).toBe('1');
  });

  it('isolates a fetchArticleDetails failure and still attempts arXiv', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1']);
    mockPubMed.fetchArticleDetails.mockRejectedValue(new Error('fetch failed'));
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [{ pmid: 'arxiv:1', title: 'Preprint' }],
      outcome: 'success_with_results',
    });

    const result = await retrieveArticles([query('x')], { topic: 't', maxPreprints: 5 });

    expect(result.pubmedArticles).toEqual([]);
    expect(result.preprintArticles).toHaveLength(1);
  });

  it('still throws when the signal aborts mid fetchArticleDetails', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1']);
    const abortError = new DOMException('Aborted', 'AbortError');
    mockPubMed.fetchArticleDetails.mockRejectedValue(abortError);

    await expect(
      retrieveArticles([query('x')], { topic: 't', maxPreprints: 0 }),
    ).rejects.toMatchObject({
      code: 'STREAM_ABORTED',
    });
  });

  it('still throws when the signal aborts mid PubMed-search', async () => {
    const abortError = new DOMException('Aborted', 'AbortError');
    mockPubMed.searchPubMedForIds.mockRejectedValue(abortError);

    await expect(
      retrieveArticles([query('x')], { topic: 't', maxPreprints: 0 }),
    ).rejects.toMatchObject({
      code: 'STREAM_ABORTED',
    });
  });

  it('still throws when the signal aborts mid arXiv search', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);
    const abortError = new DOMException('Aborted', 'AbortError');
    mockPreprints.searchPreprints.mockRejectedValue(abortError);

    await expect(
      retrieveArticles([query('x')], { topic: 't', maxPreprints: 5 }),
    ).rejects.toMatchObject({
      code: 'STREAM_ABORTED',
    });
  });

  it('counts arXiv network failure toward retrievalErrorCount without conflating empty search', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([{ pmid: '1', title: 'Pub' }]);
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [],
      outcome: 'network_error',
    });

    const result = await retrieveArticles([query('x')], { topic: 't', maxPreprints: 5 });

    expect(result.pubmedCount).toBe(1);
    expect(result.preprintCount).toBe(0);
    expect(result.retrievalErrorCount).toBe(1);
    expect(result.preprintFetchOutcome).toBe('network_error');
  });

  it('does not count arXiv zero-hit search as a retrieval error', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([{ pmid: '1', title: 'Pub' }]);
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [],
      outcome: 'success_empty',
    });

    const result = await retrieveArticles([query('x')], { topic: 't', maxPreprints: 5 });

    expect(result.retrievalErrorCount).toBe(0);
    expect(result.preprintFetchOutcome).toBe('success_empty');
  });

  it('rethrows STREAM_ABORTED when signal is aborted after a generic arXiv error', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);
    const controller = new AbortController();
    mockPreprints.searchPreprints.mockImplementation(async () => {
      controller.abort();
      throw new Error('network flake');
    });

    await expect(
      retrieveArticles([query('x')], { topic: 't', maxPreprints: 5, signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'STREAM_ABORTED' });
    expect(mockPreprints.searchPreprints).toHaveBeenCalled();
  });

  it('swallows an arXiv thrown failure and returns empty preprintArticles', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);
    mockPreprints.searchPreprints.mockRejectedValue(new Error('arxiv down'));

    const result = await retrieveArticles([query('x')], { topic: 't', maxPreprints: 5 });

    expect(result.preprintCount).toBe(0);
    expect(result.preprintArticles).toEqual([]);
    expect(result.retrievalErrorCount).toBe(1);
    expect(result.preprintFetchOutcome).toBe('network_error');
  });

  it('opens the circuit breaker after repeated pubmed-search failures and keeps degrading gracefully', async () => {
    mockPubMed.searchPubMedForIds.mockRejectedValue(new Error('down'));
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);

    const manyQueries = Array.from({ length: 6 }, (_, i) => query(`q${i}`));
    const result = await retrieveArticles(manyQueries, { topic: 't', maxPreprints: 0 });

    // The first 5 queries each fail and trip the breaker (failureThreshold defaults to 5);
    // once open, withCircuitBreaker's assertClosed() throws before ever calling the
    // underlying function again, so the 6th query never reaches the mock at all -
    // retriever.ts's per-query try/catch swallows both failure types identically either way.
    expect(mockPubMed.searchPubMedForIds).toHaveBeenCalledTimes(5);
    expect(result.pubmedCount).toBe(0);
  });

  it('continues without an NCBI key when the key lookup itself fails', async () => {
    const { getNcbiApiKey } = await import('../apiKeyService');
    vi.mocked(getNcbiApiKey).mockRejectedValueOnce(new Error('vault error'));
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);

    const result = await retrieveArticles([query('x')], { topic: 't', maxPreprints: 0 });

    expect(result.pubmedCount).toBe(0);
    expect(mockPubMed.searchPubMedForIds).toHaveBeenCalledWith(
      'x',
      expect.any(Number),
      undefined,
      undefined,
    );
  });

  it('searches arXiv with the research topic, never with the PubMed query', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);

    await retrieveArticles([query('("Hypertension"[MeSH Terms]) AND ("english"[Language])')], {
      topic: 'hypertension treatment',
      maxPreprints: 5,
    });

    expect(mockPreprints.searchPreprints).toHaveBeenCalledWith(
      'hypertension treatment',
      5,
      undefined,
      undefined,
    );
  });
});
