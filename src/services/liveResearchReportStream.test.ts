import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '../store/slices/settingsSlice';
import type { ResearchInput, Settings } from '../types';
import type { ResearchStreamEvent } from '../types/pipelineEvents';
import { estimateTokensFromText } from '../lib/resilience';
import { generateLiveResearchReportStream } from './liveResearchReportStream';
import type { AIContentRequest } from './providers/types';
import { providerCapabilities } from './providers/types';

const { generateContent, generateContentStream, loadOpenRouterPrice } = vi.hoisted(() => ({
  loadOpenRouterPrice: vi.fn(),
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
vi.mock('./providers/openrouterPrices', async (original) => ({
  ...(await original<typeof import('./providers/openrouterPrices')>()),
  loadOpenRouterPrice,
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
async function run(ai: Settings['ai'], signal?: AbortSignal) {
  const events: ResearchStreamEvent[] = [];
  let error: unknown;
  try {
    for await (const event of generateLiveResearchReportStream(INPUT, ai, signal))
      events.push(event);
  } catch (reason) {
    error = reason;
  }
  return { events, error };
}

beforeEach(() => {
  loadOpenRouterPrice.mockReset().mockResolvedValue({ input: 1, output: 10 });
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
    expect(events.find(({ collected }) => collected)?.collected).toMatchObject({
      generatedQueries: [{ query: 'statins', hits: 1 }],
      rankedArticles: [{ pmid: '1', relevanceScale: 'none' }],
      synthesis: '',
    });
  });
  it('sends the price it calculates with as the highest price of every request', async () => {
    await run(settings(1));
    const requests = [...generateContent.mock.calls, ...generateContentStream.mock.calls];
    expect(requests).toHaveLength(3);
    for (const [request] of requests) expect(request.maxPrice).toEqual({ input: 1, output: 10 });
  });

  it('counts everything that is sent, also the JSON schema and the safety rule', async () => {
    await run(settings(0.1));
    const { system, prompt, maxOutputTokens } = generateContent.mock.calls[0][0];
    const costOfRequest =
      estimateTokensFromText(system + prompt) * 1 + (maxOutputTokens ?? Infinity) * 10;
    expect(costOfRequest).toBeLessThanOrEqual(0.1 * 1_000_000);
  });

  it('counts a long personal instruction in every request of the run', async () => {
    const ai = { ...settings(0.3), customPreamble: 'Write plainly. '.repeat(3_000) };
    await run(ai);
    const requests = [...generateContent.mock.calls, ...generateContentStream.mock.calls];
    expect(requests).toHaveLength(3);
    const spentBefore = [0, 0.04, 0.08];
    requests.forEach(([{ system, prompt, maxOutputTokens }], step) => {
      const cost = estimateTokensFromText(system + prompt) + (maxOutputTokens ?? Infinity) * 10;
      expect(cost / 1_000_000 + spentBefore[step]).toBeLessThanOrEqual(0.3);
    });
  });

  it('starts nothing with a limit of zero when the price is unknown', async () => {
    loadOpenRouterPrice.mockResolvedValue(null);
    const { error } = await run(settings(0));
    expect(error).toMatchObject({ code: 'RUN_PRICE_UNKNOWN' });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('says before the first request that a varying price cannot be calculated', async () => {
    loadOpenRouterPrice.mockResolvedValue(null);
    const { events } = await run(settings(0.5));
    expect(events[0]).toMatchObject({ phaseId: 'query-generation', isPriceUnknown: true });
    loadOpenRouterPrice.mockResolvedValue({ input: 1, output: 10 });
    expect((await run(settings(0.5))).events[0].isPriceUnknown).toBeUndefined();
  });

  it('reports the cost of an answer that turned out to be unusable', async () => {
    generateContent.mockReset().mockImplementation(async (request: AIContentRequest) => {
      request.onAnswer?.({ model: 'a/paid', costUsd: 0.03 });
      throw new Error('cut off');
    });
    const { events, error } = await run(settings(null));
    expect(error).toMatchObject({ message: 'cut off' });
    expect(events.at(-1)).toMatchObject({
      phaseId: 'execution-provenance',
      runUsage: { models: ['a/paid'], costUsd: 0.03 },
    });
  });

  it('reports the cost so far when the user cancels during the synthesis', async () => {
    const controller = new AbortController();
    generateContentStream.mockImplementation(async function* (request: AIContentRequest) {
      request.onAnswer?.({ model: 'b/other' });
      yield { text: 'Text' };
      controller.abort();
      yield { text: 'late' };
    });
    const { events, error } = await run(settings(null), controller.signal);
    expect(error).toMatchObject({ code: 'STREAM_ABORTED' });
    expect(events.at(-1)?.runUsage).toEqual({ models: ['a/paid', 'b/other'], costUsd: 0.08 });
  });

  it('keeps ranked articles and streamed synthesis chunks when a provider answer is cut off (#604)', async () => {
    const { AppError } = await import('../lib/errors');
    generateContentStream.mockImplementation(async function* () {
      yield { text: 'Finished part before length limit.' };
      throw new AppError({
        code: 'PROVIDER_CUT_OFF',
        message: 'The answer stopped early.',
        retryable: false,
        context: 'openai',
      });
    });
    const { events, error } = await run({ ...settings(null), provider: 'openai', model: 'gpt-5' });
    expect(error).toMatchObject({ code: 'PROVIDER_CUT_OFF' });
    const reportEvent = events.find((event) => event.report);
    expect(reportEvent?.report?.rankedArticles).toHaveLength(1);
    const chunks = events.map((event) => event.synthesisChunk).filter(Boolean);
    expect(chunks).toEqual(['Finished part before length limit.']);
  });
});
