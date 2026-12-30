import { describe, expect, it } from 'vitest';
import type { ResearchReport } from '../types';
import { articlesForExport, exportFacts } from './aggregateArticle';

const report = {
  synthesis: '',
  generatedQueries: [],
  aiGeneratedInsights: [],
  overallKeywords: [],
  rankedArticles: [{ pmid: '1', title: 'A' }],
  completionStatus: 'partial',
  generationProvenance: { providerId: 'openai', model: 'some-model' },
} as unknown as ResearchReport;

describe('exports of an open report', () => {
  it('say that the report is partial and who wrote it', () => {
    expect(exportFacts(report)).toEqual({
      partial: true,
      generatedBy: expect.stringContaining('some-model'),
    });
    expect(exportFacts({}).partial).toBe(false);
  });

  it('name who gave a rating that was taken over, and ignore a damaged name', () => {
    const [good] = articlesForExport(
      { ...report, rankedArticles: [{ ...report.rankedArticles[0], ratedBy: 'OpenAI' }] },
      'Sleep',
    );
    expect(good.generatedBy).toMatch(/some-model.*rating taken from another report \(OpenAI\)/);
    const damaged = { ...report.rankedArticles[0], ratedBy: { a: 1 } as unknown as string };
    const [bad] = articlesForExport({ ...report, rankedArticles: [damaged] }, 'Sleep');
    expect(bad.generatedBy).toBe(exportFacts(report).generatedBy);
  });

  it('name topic and origin with every article', () => {
    expect(articlesForExport(report, 'Sleep')).toEqual([
      {
        pmid: '1',
        title: 'A',
        sourceTitle: 'Sleep',
        sourceId: 'current-report-1',
        generatedBy: exportFacts(report).generatedBy,
      },
    ]);
  });
});
