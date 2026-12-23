import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportSectionNav } from './ReportSectionNav';

vi.mock('../hooks/useTranslation', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const SECTIONS = [
  { id: 'synthesis', label: 'Synthesis' },
  { id: 'articles', label: 'Articles', count: 12 },
  { id: 'chat', label: 'Chat' },
];
const LANDING_PX = 100;

const renderNav = () => {
  const onSelect = vi.fn();
  render(
    <>
      <ReportSectionNav sections={SECTIONS} onSelect={onSelect} />
      {SECTIONS.map(({ id }) => (
        <div key={id} id={id} style={{ scrollMarginTop: LANDING_PX }} />
      ))}
    </>,
  );
  return onSelect;
};

/** Moves the sections to these distances from the top of the window; each is 300 px high. */
const scrollTo = (tops: Record<string, number>) => {
  for (const [id, top] of Object.entries(tops)) {
    vi.spyOn(document.getElementById(id)!, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, top, 600, 300),
    );
  }
  fireEvent.scroll(window);
};

const choose = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const marked = () => screen.getByRole('button', { current: 'location' }).textContent?.trim();

describe('ReportSectionNav', () => {
  afterEach(() => vi.restoreAllMocks());

  it('leads to every section and folds up after a choice', () => {
    const onSelect = renderNav();
    const toggle = screen.getByRole('button', { name: 'report.sections.title' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    choose('Articles 12');
    expect(onSelect).toHaveBeenCalledWith('articles');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('marks the section whose heading has reached the top', () => {
    renderNav();
    scrollTo({ synthesis: 400, articles: 700, chat: 1000 });
    expect(marked()).toBe('Synthesis');
    scrollTo({ synthesis: -200, articles: LANDING_PX, chat: 400 });
    expect(marked()).toBe('Articles 12');
    scrollTo({ synthesis: -100, articles: 200, chat: 500 });
    expect(marked()).toBe('Synthesis');
  });

  it('marks a chosen section that cannot reach the top while it is on screen', () => {
    renderNav();
    scrollTo({ synthesis: LANDING_PX, articles: 1400, chat: 1700 });
    choose('Chat');
    // On the way there the section is not on screen yet.
    scrollTo({ synthesis: -300, articles: 1000, chat: 1300 });
    expect(marked()).toBe('Chat');
    scrollTo({ synthesis: -1200, articles: LANDING_PX, chat: 400 });
    expect(marked()).toBe('Chat');

    fireEvent.wheel(window);
    fireEvent.scroll(window);
    expect(marked()).toBe('Chat');

    scrollTo({ synthesis: -300, articles: 1000, chat: 1300 });
    expect(marked()).toBe('Synthesis');
  });

  it('drops a choice that was on screen from the start', () => {
    renderNav();
    scrollTo({ synthesis: -600, articles: LANDING_PX, chat: 400 });
    choose('Chat');
    scrollTo({ synthesis: LANDING_PX, articles: 1000, chat: 1300 });
    expect(marked()).toBe('Synthesis');
  });

  it('follows the reader again once the chosen section was reached', () => {
    renderNav();
    choose('Articles 12');
    scrollTo({ synthesis: -200, articles: LANDING_PX, chat: 400 });
    expect(marked()).toBe('Articles 12');
    scrollTo({ synthesis: -500, articles: -200, chat: LANDING_PX });
    expect(marked()).toBe('Chat');
  });

  it('closes the list with Escape and returns the focus', () => {
    renderNav();
    const toggle = screen.getByRole('button', { name: 'report.sections.title' });
    fireEvent.click(toggle);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Synthesis' }), { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });
});
