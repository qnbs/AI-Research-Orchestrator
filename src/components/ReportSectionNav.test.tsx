import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportSectionNav } from './ReportSectionNav';

vi.mock('../hooks/useTranslation', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const SECTIONS = [
  { id: 'synthesis', label: 'Synthesis' },
  { id: 'articles', label: 'Articles', count: 12 },
];

let report: (entries: { isIntersecting: boolean; target: Element }[]) => void;

const renderNav = () => {
  const onSelect = vi.fn();
  render(
    <>
      <ReportSectionNav sections={SECTIONS} onSelect={onSelect} />
      <div id="synthesis" />
      <div id="articles">
        <input />
      </div>
    </>,
  );
  return onSelect;
};

describe('ReportSectionNav', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof report) {
          report = callback;
        }
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('leads to every section and folds up after a choice', () => {
    const onSelect = renderNav();
    const toggle = screen.getByRole('button', { name: 'report.sections.title' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Articles 12' }));
    expect(onSelect).toHaveBeenCalledWith('articles');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('marks the chosen section until the reader scrolls', () => {
    renderNav();
    act(() => report([{ isIntersecting: true, target: document.getElementById('synthesis')! }]));
    const articles = screen.getByRole('button', { name: 'Articles 12' });
    fireEvent.click(articles);
    fireEvent.keyDown(articles, { key: 'Tab' });
    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'ArrowUp' });
    expect(articles).toHaveAttribute('aria-current', 'location');

    fireEvent.keyDown(articles, { key: 'PageUp' });
    expect(articles).not.toHaveAttribute('aria-current');
    fireEvent.click(articles);
    fireEvent.wheel(window);
    expect(articles).not.toHaveAttribute('aria-current');
  });

  it('closes the list with Escape and returns the focus', () => {
    renderNav();
    const toggle = screen.getByRole('button', { name: 'report.sections.title' });
    fireEvent.click(toggle);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Synthesis' }), { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('marks the section that is being read', () => {
    renderNav();
    act(() =>
      report([
        { isIntersecting: false, target: document.getElementById('synthesis')! },
        { isIntersecting: true, target: document.getElementById('articles')! },
      ]),
    );
    expect(screen.getByRole('button', { name: 'Articles 12' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    expect(screen.getByRole('button', { name: 'Synthesis' })).not.toHaveAttribute('aria-current');
  });
});
