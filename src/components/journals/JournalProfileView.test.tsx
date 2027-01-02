import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { JournalProfileView } from './JournalProfileView';

const mockUseJournalsView = vi.fn();

vi.mock('./JournalsViewContext', () => ({
  useJournalsView: () => mockUseJournalsView(),
}));

vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('./JournalsSubComponents', () => ({
  AnalysisCharts: () => <div data-testid="charts" />,
  ArticleListItem: ({ article }: { article: { title: string } }) => <div>{article.title}</div>,
}));

describe('JournalProfileView (#584)', () => {
  it('shows an alert when the article request failed instead of an empty-results message', () => {
    mockUseJournalsView.mockReturnValue({
      journalProfile: {
        name: 'Obscure Quarterly',
        issn: 'Unknown',
        description: 'Heuristic profile',
        oaPolicy: 'Unknown',
        focusAreas: ['biology'],
        metrics: null,
      },
      foundArticles: [],
      articleFetchError: 'journals.profile.articles.fetch_failed',
      onlyOa: true,
      topic: '',
      handleReset: vi.fn(),
      persistSaveFailed: false,
      retryPersistJournalProfile: vi.fn(),
    });

    render(<JournalProfileView onStartResearch={vi.fn()} />);

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('journals.profile.articles.fetch_failed');
    expect(screen.queryByText('journals.profile.articles.empty')).toBeNull();
    expect(screen.getByText('journals.oa.unknown')).toBeTruthy();
  });
});
