import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '../store/slices/settingsSlice';
import type { AggregatedArticle, ResearchReport } from '../types';
import { exportCitations, exportInsightsToCsv, exportToCsv, exportToPdf } from './exportService';

const { downloadUtf8File, pdfText } = vi.hoisted(() => ({
  downloadUtf8File: vi.fn(),
  pdfText: vi.fn(),
}));
vi.mock('../lib/exportSafety', async (original) => ({
  ...(await original<typeof import('../lib/exportSafety')>()),
  downloadUtf8File,
  downloadBinaryFile: vi.fn(),
}));
vi.mock('jspdf', () => ({
  default: vi.fn().mockImplementation(function MockJsPdf() {
    const doc: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_target, name) => {
          if (name === 'internal')
            return { pageSize: { getHeight: () => 842, getWidth: () => 595 } };
          if (name === 'splitTextToSize') return (text: string) => [String(text)];
          if (name === 'output') return () => new ArrayBuffer(8);
          return (...args: unknown[]) => {
            if (name === 'text') pdfText(String(args[0]));
            return doc;
          };
        },
      },
    );
    return doc;
  }),
}));

const ORIGIN = 'OpenRouter; answered by: z-ai/glm-5.3:free';
const article: AggregatedArticle = {
  pmid: '1',
  title: 'T',
  authors: 'A',
  journal: 'J',
  pubYear: '2020',
  summary: 'S',
  relevanceScore: 0,
  relevanceScale: 'none',
  relevanceExplanation: '',
  keywords: [],
  isOpenAccess: true,
  sourceTitle: 'src',
  sourceId: 'sid',
  generatedBy: ORIGIN,
};
const saved = () => String(downloadUtf8File.mock.calls[0][0]);

beforeEach(() => {
  downloadUtf8File.mockClear();
  pdfText.mockClear();
});

describe('origin in exports', () => {
  it('adds a column to the article CSV, also in the marked row of a partial report', () => {
    const settings = { columns: ['pmid', 'relevanceScore'], delimiter: ',' } as const;
    exportToCsv([article], 'x', { ...settings, columns: [...settings.columns] }, { partial: true });
    const [header, mark, row] = saved().split('\n');
    expect(header).toBe('pmid,relevanceScore,generatedBy');
    expect(mark.endsWith(',,')).toBe(true);
    // Not rated is left empty and not written as 0.
    expect(row).toBe(`1,,${ORIGIN}`);
  });

  it('names the origin in the article CSV even when the report has no articles', () => {
    const settings = { ...defaultSettings.export.csv, columns: ['pmid', 'title'] };
    exportToCsv([], 'x', settings as typeof defaultSettings.export.csv, { generatedBy: ORIGIN });
    const [header, row] = saved().split('\n');
    expect(header).toBe('pmid,title,generatedBy');
    expect(row).toBe(`,,${ORIGIN}`);
  });

  it('leaves the reason in the CSV empty when there is no rating', () => {
    const settings = { ...defaultSettings.export.csv, columns: ['pmid', 'relevanceExplanation'] };
    const old = { ...article, relevanceExplanation: 'left over' };
    exportToCsv([old], 'x', settings as typeof defaultSettings.export.csv);
    expect(saved()).not.toContain('left over');
  });

  it('adds a column to the insights CSV', () => {
    const insight = { question: 'Q', answer: 'A', supportingArticles: ['1'] };
    exportInsightsToCsv([insight], 'x', { generatedBy: ORIGIN });
    expect(saved().split('\n')[0]).toMatch(/,generatedBy$/);
    expect(saved()).toContain(ORIGIN);
  });

  it('names the origin in the insights CSV even when there are no insights', () => {
    exportInsightsToCsv([], 'Sleep', { generatedBy: ORIGIN });
    expect(saved().split('\n')[1]).toBe(`Sleep,,,,${ORIGIN}`);
  });

  it.each(['bib', 'ris'] as const)('adds a note to the %s file', (type) => {
    exportCitations([article], defaultSettings.export.citation, type);
    expect(saved()).toContain(`Found with: ${ORIGIN}`);
  });

  it('names it in the PDF, also without a cover page', () => {
    const report = {
      synthesis: '',
      rankedArticles: [article],
      generatedQueries: [],
      aiGeneratedInsights: [],
      overallKeywords: [],
      generationProvenance: { providerId: 'openrouter', answeredBy: ['z-ai/glm-5.3:free'] },
    } as unknown as ResearchReport;
    const settings = { ...defaultSettings.export.pdf, includeCoverPage: false };
    exportToPdf(
      report,
      {
        researchTopic: 'x',
        dateRange: 'any',
        articleTypes: [],
        synthesisFocus: '',
        maxArticlesToScan: 1,
        topNToSynthesize: 1,
      },
      settings,
    );
    const text = pdfText.mock.calls.flat().join('\n');
    expect(text).toContain(ORIGIN);
    expect(text).toContain('Not rated');
    expect(text).toContain('Articles found, not rated');
    expect(text).not.toContain('Ranked Articles');
  });
});
