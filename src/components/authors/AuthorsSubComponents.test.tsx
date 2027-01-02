import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DisambiguationView, LandingView } from './AuthorsSubComponents';

const mockUseAuthorsView = vi.fn();
const mockUseInferenceMode = vi.fn();

vi.mock('./AuthorsViewContext', () => ({
  useAuthorsView: () => mockUseAuthorsView(),
}));

vi.mock('../../hooks/useInferenceMode', () => ({
  useInferenceMode: () => mockUseInferenceMode(),
}));

vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

describe('AuthorsSubComponents (#583)', () => {
  it('shows the honest no-AI notice when author suggestions are empty in heuristic mode', () => {
    mockUseInferenceMode.mockReturnValue({ mode: 'heuristic', isLive: false });
    mockUseAuthorsView.mockReturnValue({
      handleSearch: vi.fn(),
      handleSuggestAuthors: vi.fn(),
      isSuggesting: false,
      suggestionError: null,
      error: null,
      suggestedAuthors: [],
    });

    render(<LandingView />);

    const status = screen.getByRole('status');
    expect(status.textContent).toContain('authors.suggest.no_ai');
    expect(screen.queryByText(/Ada Lovelace|Rosalind Franklin/i)).toBeNull();
  });

  it('shows clean author names with a separate profile badge during disambiguation', () => {
    mockUseAuthorsView.mockReturnValue({
      authorQuery: 'Smith J',
      handleSelectCluster: vi.fn(),
      authorClusters: [
        {
          nameVariant: 'Smith J',
          primaryAffiliation: 'Affiliation not available in local records',
          topCoAuthors: ['Alpha A'],
          coreTopics: ['quantum'],
          publicationCount: 2,
          pmids: ['1', '2'],
        },
        {
          nameVariant: 'Smith J',
          primaryAffiliation: 'Affiliation not available in local records',
          topCoAuthors: ['Beta B'],
          coreTopics: ['marine'],
          publicationCount: 1,
          pmids: ['3'],
        },
      ],
    });

    render(<DisambiguationView />);

    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual(['Smith J', 'Smith J']);
    expect(screen.getByText('authors.disambiguation.profile_badge:{"index":1}')).toBeTruthy();
    expect(screen.getByText('authors.disambiguation.profile_badge:{"index":2}')).toBeTruthy();
  });
});
