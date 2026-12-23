import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ResearchInput, ResearchReport } from '../types';
import { resolveTranslation } from '../i18n/translate';
import { ReportDisplay } from './ReportDisplay';

vi.mock('../hooks/useTranslation', () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    resolveTranslation('en', key, values);
  return { useTranslation: () => ({ t, lang: 'en' }) };
});
vi.mock('../contexts/SettingsContext', () => ({
  useSettings: () => ({ settings: { export: { pdf: {}, csv: {} } } }),
}));
vi.mock('../contexts/UIContext', () => ({ useUI: () => ({ setNotification: vi.fn() }) }));
vi.mock('./ReportPublicationChart', () => ({ ReportPublicationChart: () => null }));

const emptyReport: ResearchReport = {
  generatedQueries: [],
  rankedArticles: [],
  synthesis: 'Text',
  aiGeneratedInsights: [],
  overallKeywords: [],
};

const renderReport = (report: ResearchReport) =>
  render(
    <ReportDisplay
      report={report}
      input={{ researchTopic: 'aspirin' } as ResearchInput}
      isSaved
      onSave={vi.fn()}
      onUpdateInput={vi.fn()}
      onTagsUpdate={vi.fn()}
      chatHistory={[]}
      isChatting={false}
      onSendMessage={vi.fn()}
    />,
  );

describe('ReportDisplay sections', () => {
  it('explains every section that has no entries', () => {
    renderReport(emptyReport);
    for (const key of ['insights', 'keywords', 'articles', 'queries']) {
      expect(screen.getByText(resolveTranslation('en', `report.${key}.empty`))).toBeInTheDocument();
    }
  });

  it('shows entries without the explanation', () => {
    renderReport({
      ...emptyReport,
      overallKeywords: [{ keyword: 'aspirin', frequency: 1 }],
      generatedQueries: [{ query: 'aspirin[tiab]', explanation: 'Topic' }],
    });
    expect(screen.getByText('aspirin[tiab]')).toBeInTheDocument();
    expect(screen.queryByText(resolveTranslation('en', 'report.queries.empty'))).toBeNull();
    expect(screen.queryByText(resolveTranslation('en', 'report.keywords.empty'))).toBeNull();
  });

  it('leaves starting a new search to the research brief above the report', () => {
    renderReport(emptyReport);
    expect(screen.queryByRole('button', { name: /new search/i })).toBeNull();
  });
});
