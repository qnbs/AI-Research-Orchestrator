import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeaturedAuthorsView, LandingView } from './authors/AuthorsSubComponents';
import { JournalLandingView } from './journals/JournalsSubComponents';

vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key, lang: 'en' }),
}));
vi.mock('./authors/AuthorsViewContext', () => {
  // One object for all renders: a new list each time would restart the effects forever.
  const view = {
    featuredCategories: [
      { category: 'Neuroscience', authors: [{ name: 'Ada Example', description: 'A' }] },
      { category: 'Cancer Research', authors: [{ name: 'Ben Example', description: 'B' }] },
    ],
    handleSearch: vi.fn(),
    handleSuggestAuthors: vi.fn(),
    isFeaturedLoading: false,
    featuredError: null,
  };
  return { useAuthorsView: () => view };
});
vi.mock('./journals/JournalsViewContext', () => ({
  useJournalsView: () => ({ topic: '', setTopic: vi.fn(), onlyOa: false, setOnlyOa: vi.fn() }),
}));

describe.each([
  ['authors', LandingView],
  ['journals', JournalLandingView],
])('mode switch in %s', (view, View) => {
  it('tells which mode is on', () => {
    render(<View />);
    const analyze = screen.getByRole('button', { name: `${view}.mode.analyze` });
    const suggest = screen.getByRole('button', { name: `${view}.mode.suggest` });
    expect(analyze).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(suggest);
    expect(analyze).toHaveAttribute('aria-pressed', 'false');
    expect(suggest).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('author categories', () => {
  const width = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get');
  beforeEach(() => {
    width.mockReturnValue(900);
  });
  afterEach(() => {
    width.mockReset();
  });

  it('shows the arrows without a mouse and only enables the possible direction', () => {
    render(<FeaturedAuthorsView />);
    const right = screen.getByRole('button', { name: 'authors.featured.scroll_right' });
    expect(right).toBeEnabled();
    expect(right.className).not.toContain('opacity-0');
    expect(screen.getByRole('button', { name: 'authors.featured.scroll_left' })).toBeDisabled();
  });

  it('has no arrows when all categories fit', () => {
    width.mockReturnValue(0);
    render(<FeaturedAuthorsView />);
    expect(screen.queryByRole('button', { name: /scroll_/ })).toBeNull();
  });

  it('tells which category is on', () => {
    render(<FeaturedAuthorsView />);
    const second = screen.getByRole('button', { name: 'authors.category.cancer_research' });
    expect(second).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(second);
    expect(second).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Ben Example')).toBeInTheDocument();
  });
});
