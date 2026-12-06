import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { Header } from './Header';
import settingsReducer, { defaultSettings } from '../store/slices/settingsSlice';
import uiReducer from '../store/slices/uiSlice';
import themeReducer from '../store/slices/themeSlice';
import agentDebugReducer from '../store/slices/agentDebugSlice';

/** Mount Header with a scoped store so chrome tests can vary developerMode and view. */
function renderHeader(developerMode: boolean, currentView: 'home' | 'collections' = 'home') {
  const store = configureStore({
    reducer: {
      settings: settingsReducer,
      ui: uiReducer,
      theme: themeReducer,
      agentDebug: agentDebugReducer,
    },
    preloadedState: {
      settings: { data: { ...defaultSettings, developerMode }, isLoading: false },
    },
  });
  return render(
    <Provider store={store}>
      <Header
        onViewChange={vi.fn()}
        currentView={currentView}
        knowledgeBaseArticleCount={0}
        hasReports={false}
        isResearching={false}
        onQuickAdd={vi.fn()}
      />
    </Provider>,
  );
}

describe('Header developer-mode gating', () => {
  it('hides the Agent Debugger toggle when developerMode is off', () => {
    renderHeader(false);
    expect(screen.queryByRole('button', { name: 'Toggle Agent Debugger' })).not.toBeInTheDocument();
  });

  it('shows the Agent Debugger toggle when developerMode is on', () => {
    renderHeader(true);
    expect(screen.getAllByRole('button', { name: 'Toggle Agent Debugger' })).toHaveLength(2);
  });
});

describe('Header overflow disclosures', () => {
  it('exposes More as a disclosure, describes muted destinations, and closes on Escape', () => {
    renderHeader(false);
    const overflow = screen.getByRole('button', { name: 'More destinations' });
    expect(overflow).toHaveAttribute('aria-expanded', 'false');
    expect(overflow).not.toHaveAttribute('aria-current');

    fireEvent.click(overflow);
    expect(overflow).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Dashboard' })).toHaveAttribute(
      'aria-describedby',
      'header-report-hint',
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(overflow).toHaveAttribute('aria-expanded', 'false');
    expect(overflow).toHaveFocus();
  });

  it('labels both language toggles', () => {
    renderHeader(false);
    expect(screen.getAllByRole('button', { name: 'Language EN, switch language' })).toHaveLength(2);
  });

  it('keeps the current-view heading for assistive tech', () => {
    renderHeader(false);
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });

  it('highlights More on overflow destinations without aria-current', () => {
    renderHeader(false, 'collections');
    const overflow = screen.getByRole('button', { name: 'More destinations' });
    expect(overflow).not.toHaveAttribute('aria-current');
    expect(overflow.className).toMatch(/text-brand-accent/);
  });

  it('keeps the desktop More dropdown outside any overflow-x-auto container so it is never clipped', () => {
    renderHeader(false);
    const overflow = screen.getByRole('button', { name: 'More destinations' });
    fireEvent.click(overflow);
    const menu = document.getElementById('header-overflow-menu');
    expect(menu).toBeInTheDocument();
    expect(menu?.className).toContain('bg-background');

    let ancestor: HTMLElement | null = menu?.parentElement ?? null;
    while (ancestor) {
      expect(ancestor.className).not.toContain('overflow-x-auto');
      ancestor = ancestor.parentElement;
    }
  });

  it('prevents mid-word wrapping on desktop nav buttons and inference mode badges', () => {
    renderHeader(false);
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const navButtons = nav.querySelectorAll('button');
    expect(navButtons.length).toBeGreaterThanOrEqual(6);
    navButtons.forEach((button) => {
      expect(button.className).toContain('whitespace-nowrap');
      expect(button.className).toContain('shrink-0');
    });

    const statusBadges = screen.getAllByRole('status');
    expect(statusBadges.length).toBeGreaterThan(0);
    statusBadges.forEach((badge) => {
      expect(badge.className).toContain('whitespace-nowrap');
      expect(badge.className).toContain('shrink-0');
    });
  });
});
