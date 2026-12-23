import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RankedArticle } from '../types';
import { resolveTranslation } from '../i18n/translate';
import { ReportSynthesis } from './ReportSynthesis';

vi.mock('../hooks/useTranslation', () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    resolveTranslation('en', key, values);
  return { useTranslation: () => ({ t, lang: 'en' }) };
});

const article = (pmid: string, extra: Partial<RankedArticle> = {}): RankedArticle => ({
  pmid,
  title: `Title ${pmid}.`,
  authors: 'Chen L',
  journal: 'The Lancet',
  pubYear: '2023',
  summary: '',
  relevanceScore: 1,
  relevanceExplanation: '',
  keywords: [],
  isOpenAccess: false,
  ...extra,
});

const articles = [
  article('111', { articleType: 'Meta-Analysis' }),
  article('demo:aspirin-1'),
  article('333'),
];

describe('ReportSynthesis', () => {
  it('numbers citations in reading order and lists only the cited articles', () => {
    render(
      <ReportSynthesis
        synthesis={'## Findings\n\nA [Demo ID: aspirin-1]. B [PMID: 111, Demo ID: aspirin-1].'}
        articles={articles}
      />,
    );
    const references = screen.getByRole('region', { name: 'References' });
    const items = within(references).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Title demo:aspirin-1');
    expect(items[1]).toHaveTextContent(
      'Chen L. Title 111. The Lancet, 2023, Meta-Analysis. PMID: 111',
    );
    expect(
      screen.getByRole('link', {
        name: 'Reference 2: Title 111. The Lancet, 2023, Meta-Analysis',
      }),
    ).toHaveTextContent('2');
    expect(screen.getByText(/^A/)).toHaveTextContent('A [1]. B [2, 1].');
  });

  it('links a real article to its source and never links demo data', () => {
    render(<ReportSynthesis synthesis={'[PMID: 111] [Demo ID: aspirin-1]'} articles={articles} />);
    const references = screen.getByRole('region', { name: 'References' });
    expect(within(references).getAllByRole('link')).toHaveLength(1);
    expect(within(references).getByRole('link')).toHaveAttribute(
      'href',
      'https://pubmed.ncbi.nlm.nih.gov/111/',
    );
  });

  it('marks an identifier outside the corpus and does not link it', () => {
    render(<ReportSynthesis synthesis="Claim [PMID: 999]." articles={articles} />);
    expect(screen.getByText(/^Claim/)).toHaveTextContent(
      'Claim [PMID: 999, not among the sources of this report].',
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('moves the focus to the reference and keeps the address, which selects the view', () => {
    render(<ReportSynthesis synthesis="Claim [PMID: 111]." articles={articles} />);
    const before = window.location.hash;
    const notPrevented = fireEvent.click(screen.getByRole('link', { name: /^Reference 1/ }));
    expect(notPrevented).toBe(false);
    expect(window.location.hash).toBe(before);
    expect(screen.getByRole('listitem')).toHaveFocus();
  });

  it('leaves code and existing links alone', () => {
    render(
      <ReportSynthesis
        synthesis={'`[PMID: 111]` and [PMID: 333](https://example.org)'}
        articles={articles}
      />,
    );
    expect(screen.getByText('[PMID: 111]').tagName).toBe('CODE');
    expect(screen.getByRole('link', { name: 'PMID: 333' })).toHaveAttribute(
      'href',
      'https://example.org',
    );
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('escapes hostile article titles', () => {
    const { container } = render(
      <ReportSynthesis
        synthesis="Claim [PMID: 5]."
        articles={[article('5', { title: '"><img src=x onerror="alert(1)">' })]}
      />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[onerror]')).toBeNull();
  });
});
