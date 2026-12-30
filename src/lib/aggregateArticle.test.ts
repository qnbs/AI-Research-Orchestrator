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
