import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resetAllCircuitBreakers } from '../../lib/circuitBreaker';
import type { ResearchInput } from '../../types';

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

import { generateNonAiResearchReportStream } from './index';

function makeInput(overrides: Partial<ResearchInput> = {}): ResearchInput {
  return {
    researchTopic: 'aspirin cardiovascular prevention',
    dateRange: '5',
    articleTypes: [],
    synthesisFocus: 'overview',
    maxArticlesToScan: 10,
    topNToSynthesize: 5,
    includeArxiv: false,
    ...overrides,
  };
}

async function collectEvents(
  input: ResearchInput,
  signal?: AbortSignal,
  options?: { getOnline?: () => boolean },
) {
  const events = [];
  for await (const event of generateNonAiResearchReportStream(input, signal, options)) {
    events.push(event);
  }
  return events;
}

const preprint = (title: string, summary: string) => ({
  pmid: 'doi:10.1101/a',
  title,
  summary,
  authors: 'Doe J',
  journal: 'medRxiv (preprint)',
  pubYear: '2026',
  sourceClass: 'preprint-retrieved' as const,
});

describe('generateNonAiResearchReportStream', () => {
  beforeEach(() => {
    resetAllCircuitBreakers();
    vi.clearAllMocks();
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [],
      outcome: 'success_empty',
    });
  });

  it('completes a full run with real (mocked) PubMed results, streaming synthesis chunks', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1', '2']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([
      {
        pmid: '1',
        title: 'Aspirin for cardiovascular prevention',
        summary: 'Aspirin reduces cardiovascular events.',
        authors: 'Chen L',
        journal: 'The Lancet',
        pubYear: '2023',
        isOpenAccess: true,
      },
      {
        pmid: '2',
        title: 'Aspirin bleeding risk',
        summary: 'Aspirin increases bleeding risk in some populations.',
        authors: 'Patel R',
        journal: 'BMJ',
        pubYear: '2022',
        isOpenAccess: false,
      },
    ]);

    const events = await collectEvents(makeInput());

    const reportEvent = events.find((e) => e.report);
    expect(reportEvent?.report?.rankedArticles.length).toBe(2);

    const synthesisChunks = events.filter((e) => e.synthesisChunk).map((e) => e.synthesisChunk);
    expect(synthesisChunks.length).toBeGreaterThan(0);
    expect(synthesisChunks.join('')).toBe(reportEvent?.report?.synthesis);

    const finalPhase = events[events.length - 1].phase;
    expect(finalPhase).toMatch(/Finalizing report/);
  });

  it('marks partial_failure when arXiv errors but PubMed returns articles', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([
      {
        pmid: '1',
        title: 'Aspirin for cardiovascular prevention',
        summary: 'Aspirin reduces cardiovascular events.',
        authors: 'Chen L',
        journal: 'The Lancet',
        pubYear: '2023',
        isOpenAccess: true,
      },
    ]);
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [],
      outcome: 'network_error',
    });

    const events = await collectEvents(makeInput({ includeArxiv: true }));
    const reportEvent = events.find((e) => e.report);
    expect(reportEvent?.report?.rankedArticles.length).toBeGreaterThan(0);
    expect(reportEvent?.report?.retrievalOutcome).toBe('partial_failure');
    expect(events.some((e) => e.phase.includes('Partial retrieval'))).toBe(true);
  });

  it('keeps a genuine zero-result report when PubMed returns nothing (no demo substitution)', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);

    const events = await collectEvents(makeInput());

    const reportEvent = events.find((e) => e.report);
    expect(reportEvent?.report?.rankedArticles).toEqual([]);
    expect(reportEvent?.report?.corpusClass).toBe('empty-retrieval');
    expect(reportEvent?.report?.retrievalOutcome).toBe('zero_results');
    expect(reportEvent?.report?.synthesis).toMatch(/zero-result|No PubMed/i);
    expect(reportEvent?.report?.synthesis).not.toMatch(/using PubMed and arXiv sources/);
    expect(reportEvent?.synthesisChunk).toBe(reportEvent?.report?.synthesis);
  });

  it('does not substitute demo corpus when PubMed search itself fails', async () => {
    mockPubMed.searchPubMedForIds.mockRejectedValue(new Error('network down'));

    const events = await collectEvents(makeInput());

    const reportEvent = events.find((e) => e.report);
    expect(reportEvent?.report?.rankedArticles).toEqual([]);
    expect(reportEvent?.report?.retrievalOutcome).toBe('retrieval_failed');
    expect(reportEvent?.report?.corpusClass).toBe('empty-retrieval');
  });

  it('does not auto-load demo corpus when offline without educationalDemoMode', async () => {
    const events = await collectEvents(makeInput(), undefined, { getOnline: () => false });

    expect(mockPubMed.searchPubMedForIds).not.toHaveBeenCalled();
    expect(events.some((e) => e.phase.includes('Offline'))).toBe(true);
    const reportEvent = events.find((e) => e.report);
    expect(reportEvent?.report?.rankedArticles).toEqual([]);
    expect(reportEvent?.report?.corpusClass).toBe('empty-retrieval');
    expect(reportEvent?.report?.retrievalOutcome).toBe('offline_without_demo');
    expect(reportEvent?.report?.generatedQueries).toEqual([
      expect.objectContaining({ source: 'pubmed', status: 'not-sent' }),
    ]);
  });

  it('sends nothing for a German topic it cannot translate and asks for English terms', async () => {
    const events = await collectEvents(
      makeInput({ researchTopic: 'Wiedereingliederung', includeArxiv: true }),
    );

    expect(mockPubMed.searchPubMedForIds).not.toHaveBeenCalled();
    expect(mockPreprints.searchPreprints).not.toHaveBeenCalled();
    const report = events.find((e) => e.report)?.report;
    expect(report?.retrievalOutcome).toBe('retrieval_failed');
    expect(report?.synthesis).toContain('English terms');
    expect(report?.generatedQueries).toEqual([
      expect.objectContaining({ status: 'not-sent', untranslated: ['wiedereingliederung'] }),
    ]);
  });

  it('uses stamped synthetic demo corpus only when educationalDemoMode is explicit', async () => {
    const events = await collectEvents(makeInput({ educationalDemoMode: true }), undefined, {
      getOnline: () => false,
    });

    expect(mockPubMed.searchPubMedForIds).not.toHaveBeenCalled();
    const reportEvent = events.find((e) => e.report);
    expect(reportEvent?.report?.rankedArticles.length).toBeGreaterThan(0);
    expect(reportEvent?.report?.rankedArticles.every((a) => a.pmid.startsWith('demo:'))).toBe(true);
    expect(
      reportEvent?.report?.rankedArticles.every((a) => a.sourceClass === 'demo-synthetic'),
    ).toBe(true);
    expect(reportEvent?.report?.corpusClass).toBe('demo-only');
    expect(reportEvent?.report?.retrievalOutcome).toBe('educational_demo');
    expect(reportEvent?.report?.synthesis).toMatch(/EDUCATIONAL SYNTHETIC DEMO|synthetic demo/i);
    expect(reportEvent?.report?.synthesis).not.toMatch(/using PubMed and arXiv sources/);
    expect(reportEvent?.report?.groundedSynthesis?.trustLevel).toBe('narrative-draft');
  });

  it('throws STREAM_ABORTED when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(collectEvents(makeInput(), controller.signal)).rejects.toMatchObject({
      code: 'STREAM_ABORTED',
    });
  });

  it('builds the retrieval query from the user-selected date range and article types', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);

    await collectEvents(
      makeInput({ dateRange: '3', articleTypes: ['Randomized Controlled Trial'] }),
    );

    const [sentQuery] = mockPubMed.searchPubMedForIds.mock.calls[0];
    expect(sentQuery).toContain('[Publication Type]');
    expect(sentQuery).toContain('"Randomized Controlled Trial"');
    expect(sentQuery).toContain('[Date - Publication]');
  });

  it('does not filter by publication type or date when dateRange is "any" and no types are selected', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);

    await collectEvents(makeInput({ dateRange: 'any', articleTypes: [] }));

    const [sentQuery] = mockPubMed.searchPubMedForIds.mock.calls[0];
    expect(sentQuery).not.toContain('[Publication Type]');
    expect(sentQuery).not.toContain('[Date - Publication]');
  });

  it('limits the report to topNToSynthesize articles even when more were curated', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1', '2', '3']);
    mockPubMed.fetchArticleDetails.mockResolvedValue([
      { pmid: '1', title: 'Aspirin study one', summary: 'Findings one about aspirin.' },
      { pmid: '2', title: 'Aspirin study two', summary: 'Findings two about aspirin.' },
      { pmid: '3', title: 'Aspirin study three', summary: 'Findings three about aspirin.' },
    ]);

    const events = await collectEvents(makeInput({ topNToSynthesize: 2 }));

    const reportEvent = events.find((e) => e.report);
    expect(reportEvent?.report?.rankedArticles.length).toBe(2);
  });

  it('still attempts preprints when the PubMed article-detail fetch fails', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue(['1']);
    mockPubMed.fetchArticleDetails.mockRejectedValue(new Error('details fetch failed'));
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [preprint('A preprint', 'Preprint summary about the topic.')],
      outcome: 'success_with_results',
    });

    const events = await collectEvents(makeInput({ includeArxiv: true }));

    const reportEvent = events.find((e) => e.report);
    expect(reportEvent?.report?.rankedArticles.some((a) => a.pmid === 'doi:10.1101/a')).toBe(true);
  });

  it.each([
    ['5', new Date().getFullYear() - 5],
    ['any', undefined],
  ])('searches preprints in the selected date range (%s)', async (dateRange, minYear) => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);

    await collectEvents(makeInput({ includeArxiv: true, dateRange }));

    expect(mockPreprints.searchPreprints.mock.calls[0]?.[3]).toBe(minYear);
  });

  it('includes preprint results when includeArxiv is true', async () => {
    mockPubMed.searchPubMedForIds.mockResolvedValue([]);
    mockPubMed.fetchArticleDetails.mockResolvedValue([]);
    mockPreprints.searchPreprints.mockResolvedValue({
      articles: [preprint('A preprint', 'Preprint summary about the topic.')],
      outcome: 'success_with_results',
    });

    const events = await collectEvents(makeInput({ includeArxiv: true }));

    const reportEvent = events.find((e) => e.report);
    expect(reportEvent?.report?.rankedArticles.some((a) => a.pmid === 'doi:10.1101/a')).toBe(true);
  });
});
