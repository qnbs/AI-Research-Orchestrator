import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '../store/slices/settingsSlice';
import type { ResearchInput, Settings } from '../types';
import type { ResearchStreamEvent } from '../types/pipelineEvents';
import { generateLiveResearchReportStream } from './liveResearchReportStream';
import type { AIContentRequest } from './providers/types';
import { providerCapabilities } from './providers/types';

const { generateContent, generateContentStream } = vi.hoisted(() => ({
  generateContent: vi.fn(),
  generateContentStream: vi.fn(),
}));
vi.mock('./providers/factory', () => ({
  getProviderForSettings: async () => ({
    capabilities: providerCapabilities(),
    generateContent,
    generateContentStream,
    mapError: (error: unknown) => error,
  }),
}));
vi.mock('./apiKeyService', () => ({ getNcbiApiKey: async () => null }));
vi.mock('./providers/openrouterCatalog', () => ({
  knownOpenRouterModel: () => ({ price: { input: 1, output: 10 } }),
  openRouterListDate: () => '2026-12-24',
}));
vi.mock('./pubmedUtils', () => ({
  searchPubMed: async () => ({ ids: ['1'], total: 1 }),
  fetchArticleDetails: async () => [
    { pmid: '1', title: 'Statins', summary: 'An abstract.', authors: 'A', journal: 'J' },
  ],
}));

const INPUT: ResearchInput = {
  researchTopic: 'statins',
  dateRange: 'any',
  articleTypes: [],
  synthesisFocus: 'overview',
  maxArticlesToScan: 5,
  topNToSynthesize: 1,
};
const settings = (maxRunUsd: number | null): Settings['ai'] => ({
  ...defaultSettings.ai,
  provider: 'openrouter',
  model: 'a/paid',
  openRouter: { dataCollection: 'deny', zdr: false, maxRunUsd },
});

const ranking = {
  rankedArticles: [{ pmid: '1', relevanceScore: 90, relevanceExplanation: '', keywords: [] }],
  aiGeneratedInsights: [],
  overallKeywords: [],
};

/** Runs until the end or the first error and keeps every event. */
async function run(ai: Settings['ai']) {
  const events: ResearchStreamEvent[] = [];
  let error: unknown;
  try {
    for await (const event of generateLiveResearchReportStream(INPUT, ai)) events.push(event);
  } catch (reason) {
    error = reason;
  }
  return { events, error };
}

beforeEach(() => {
  generateContent.mockReset();
  generateContentStream.mockReset();
  const answers = [{ generatedQueries: [{ query: 'statins', explanation: '' }] }, ranking];
  generateContent.mockImplementation(async (request: AIContentRequest) => {
    request.onAnswer?.({ model: 'a/paid', costUsd: 0.04 });
    return { text: JSON.stringify(answers.shift()) };
  });
  generateContentStream.mockImplementation(async function* (request: AIContentRequest) {
    request.onAnswer?.({ model: 'b/other' });
    yield { text: 'Text [1]' };
    request.onAnswer?.({ model: 'b/other', costUsd: 0.02 });
  });
});

describe('generateLiveResearchReportStream', () => {
  it('reports every model that answered and the whole cost', async () => {
    const { events, error } = await run(settings(null));
    expect(error).toBeUndefined();
    const usage = events.at(-1)?.runUsage;
    expect(usage?.models).toEqual(['a/paid', 'b/other']);
    expect(usage?.costUsd).toBeCloseTo(0.1);
    expect(generateContent.mock.calls[0][0].maxOutputTokens).toBeUndefined();
  });

  it('stops before the first request when the limit does not even pay for that', async () => {
    const { error } = await run(settings(0.0001));
    expect(error).toMatchObject({ code: 'RUN_COST_LIMIT' });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('keeps the ranked articles when the limit does not pay for the synthesis', async () => {
    const { events, error } = await run(settings(0.085));
    expect(error).toMatchObject({ code: 'RUN_COST_LIMIT' });
    expect(generateContentStream).not.toHaveBeenCalled();
    const { report, runUsage } = events.filter((event) => event.report).at(-1) ?? {};
    expect(report?.rankedArticles).toHaveLength(1);
    expect(runUsage?.costUsd).toBeCloseTo(0.08);
  });

  it('hands over the searches and the unrated articles before the ranking can fail', async () => {
    const limit = new Error('rate limit');
    generateContent.mockImplementation(async (request: AIContentRequest) => {
      if (generateContent.mock.calls.length > 1) throw limit;
      request.onAnswer?.({ model: 'a/paid' });
      return {
        text: JSON.stringify({ generatedQueries: [{ query: 'statins', explanation: '' }] }),
      };
    });
    const { events, error } = await run(settings(null));
    expect(error).toBe(limit);
    expect(events.at(-1)?.collected).toMatchObject({
      generatedQueries: [{ query: 'statins', hits: 1 }],
      rankedArticles: [{ pmid: '1', relevanceScale: 'none' }],
      synthesis: '',
    });
  });
});
