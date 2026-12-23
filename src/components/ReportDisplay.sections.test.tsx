import { fireEvent, render, screen, within } from '@testing-library/react';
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
  useSettings: () => ({
    settings: {
      export: { pdf: { includeSynthesis: true, includeInsights: false }, csv: {} },
    },
  }),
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

  it('opens and closes a section with its heading', () => {
    renderReport(emptyReport);
    const heading = within(screen.getByRole('heading', { name: /Generated PubMed/ })).getByRole(
      'button',
    );
    fireEvent.click(heading);
    expect(heading).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(heading);
    expect(heading).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens a section from the navigation and moves the focus there', () => {
    let openWhenScrolled: string | null = null;
    const scrollIntoView = vi.fn(function (this: Element) {
      openWhenScrolled = this.querySelector('button')?.getAttribute('aria-expanded') ?? null;
    });
    Element.prototype.scrollIntoView = scrollIntoView;
    renderReport(emptyReport);
    const heading = within(screen.getByRole('heading', { name: /Ranked Articles/ })).getByRole(
      'button',
    );
    expect(heading).toHaveAttribute('aria-expanded', 'false');

    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(within(nav).queryByRole('button', { name: /Sources/ })).toBeNull();
    fireEvent.click(within(nav).getByRole('button', { name: /Ranked Articles/ }));
    expect(heading).toHaveAttribute('aria-expanded', 'true');
    expect(heading).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalled();
    expect(openWhenScrolled).toBe('true');
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('prints what the PDF settings include', () => {
    const { container } = renderReport(emptyReport);
    const isPrinted = (key: string) => {
      const section = container.querySelector(`[id$="-${key}"]`);
      expect(section, key).not.toBeNull();
      return !section?.classList.contains('print:hidden');
    };
    const keys = ['synthesis', 'insights', 'articles', 'queries', 'keywords', 'chat'];
    expect(keys.filter(isPrinted)).toEqual(['synthesis', 'articles']);
  });

  it('leaves starting a new search to the research brief above the report', () => {
    renderReport(emptyReport);
    expect(screen.queryByRole('button', { name: /new search/i })).toBeNull();
  });
});
