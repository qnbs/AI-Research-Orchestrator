import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { resolveTranslation } from '../i18n/translate';
import HelpView from './HelpView';

const translateEn = (key: string) => resolveTranslation('en', key);

vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: translateEn,
    lang: 'en',
  }),
}));

describe('HelpView', () => {
  it('exposes tablist/tab/tabpanel semantics with roving keyboard navigation', () => {
    render(<HelpView initialTab={null} onTabConsumed={vi.fn()} />);

    const tablist = screen.getByRole('tablist', { name: 'Help & Documentation' });
    expect(tablist).toBeInTheDocument();

    const guideTab = screen.getByRole('tab', { name: 'User Guide' });
    const faqTab = screen.getByRole('tab', { name: 'FAQ & Shortcuts' });
    const glossaryTab = screen.getByRole('tab', { name: 'Glossary' });
    const aboutTab = screen.getByRole('tab', { name: 'About' });

    expect(guideTab).toHaveAttribute('aria-selected', 'true');
    expect(guideTab).toHaveAttribute('tabindex', '0');
    expect(faqTab).toHaveAttribute('tabindex', '-1');

    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', guideTab.id);
    expect(guideTab).toHaveAttribute('aria-controls', panel.id);

    guideTab.focus();
    const downNotPrevented = fireEvent.keyDown(guideTab, { key: 'ArrowDown' });
    const upNotPrevented = fireEvent.keyDown(guideTab, { key: 'ArrowUp' });
    expect(downNotPrevented).toBe(true);
    expect(upNotPrevented).toBe(true);
    expect(guideTab).toHaveAttribute('aria-selected', 'true');
    expect(guideTab).toHaveFocus();

    fireEvent.keyDown(guideTab, { key: 'ArrowRight' });
    expect(faqTab).toHaveAttribute('aria-selected', 'true');
    expect(faqTab).toHaveFocus();

    fireEvent.keyDown(faqTab, { key: 'End' });
    expect(aboutTab).toHaveAttribute('aria-selected', 'true');
    expect(aboutTab).toHaveFocus();

    fireEvent.keyDown(aboutTab, { key: 'ArrowLeft' });
    expect(glossaryTab).toHaveAttribute('aria-selected', 'true');
    expect(glossaryTab).toHaveFocus();

    fireEvent.keyDown(glossaryTab, { key: 'Home' });
    expect(guideTab).toHaveAttribute('aria-selected', 'true');
    expect(guideTab).toHaveFocus();
  });

  it('finds FAQ recovery steps when searching from the default Guide tab and shows a localized empty state', () => {
    render(<HelpView initialTab={null} onTabConsumed={vi.fn()} />);

    const searchInput = screen.getByRole('textbox', { name: 'Search documentation...' });
    fireEvent.change(searchInput, { target: { value: 'blank page' } });

    expect(
      screen.getByRole('region', { name: 'Documentation search results' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'FAQ & Shortcuts' })).toBeInTheDocument();
    const recoveryButton = screen.getByRole('button', {
      name: /How can I recover from a blank page/i,
    });
    expect(recoveryButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Keep IndexedDB intact/)).toBeInTheDocument();
    expect(screen.getByText(/Cache Storage entries/)).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'zzzz-no-match' } });
    expect(screen.getByText('No documentation topics match your search.')).toBeInTheDocument();
  });
});
