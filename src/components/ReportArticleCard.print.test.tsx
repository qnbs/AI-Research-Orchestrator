import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RankedArticle } from '../types';
import { ReportArticleCard } from './ReportArticleCard';

vi.mock('../hooks/useTranslation', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../contexts/UIContext', () => ({ useUI: () => ({ setNotification: vi.fn() }) }));

const article = {
  pmid: '111',
  title: 'Title',
  authors: 'Chen L',
  journal: 'The Lancet',
  pubYear: '2023',
  summary: 'word '.repeat(400).trim(),
  relevanceScore: 80,
  relevanceExplanation: 'Topic',
  keywords: [],
} as unknown as RankedArticle;

describe('ReportArticleCard', () => {
  it('gives a reason only for a rating that exists', () => {
    const { rerender } = render(
      <ReportArticleCard article={article} rank={1} onTagsUpdate={vi.fn()} />,
    );
    expect(screen.getByText('report.article.scoringRationale')).toBeVisible();
    rerender(
      <ReportArticleCard
        article={{ ...article, relevanceExplanation: '' }}
        rank={1}
        onTagsUpdate={vi.fn()}
      />,
    );
    expect(screen.queryByText('report.article.scoringRationale')).toBeNull();
    const unrated: RankedArticle = { ...article, relevanceScale: 'none' };
    rerender(<ReportArticleCard article={unrated} rank={1} onTagsUpdate={vi.fn()} />);
    expect(screen.queryByText('report.article.scoringRationale')).toBeNull();
  });
});

describe('ReportArticleCard on paper', () => {
  it('has the identifier and the whole summary', () => {
    render(<ReportArticleCard article={article} rank={1} onTagsUpdate={vi.fn()} />);
    expect(screen.getByText('PMID: 111')).toHaveClass('print:block');
    expect(screen.getByText(article.summary)).toHaveClass('print:inline');
    expect(screen.getByText(/\.\.\.$/)).toHaveClass('print:hidden');
  });
});
