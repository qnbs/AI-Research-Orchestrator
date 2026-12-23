import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AuthorsView from './AuthorsView';
import JournalsView from './JournalsView';

const state = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock('../hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key, lang: 'en' }),
}));
vi.mock('./authors/useAuthorsViewLogic', () => ({ useAuthorsViewLogic: () => state.value }));
vi.mock('./journals/useJournalsViewLogic', () => ({ useJournalsViewLogic: () => state.value }));

const loading = {
  isLoading: true,
  loadingPhase: 'a',
  authorLoadingPhases: ['a'],
  journalLoadingPhases: ['a'],
  authorPhaseDetails: {},
  journalPhaseDetails: {},
};
const choosing = {
  isLoading: false,
  view: 'disambiguation',
  authorClusters: [],
  authorQuery: 'Chen',
  candidates: [],
  journalName: 'Lancet',
};

describe('page heading while a search runs or asks back', () => {
  beforeEach(() => {
    // jsdom has no layout; the loading timeline scrolls to its active step.
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    state.value = {};
  });

  it.each([
    ['loading', loading],
    ['choosing', choosing],
  ])('authors: one h1 while %s', (_name, value) => {
    state.value = value;
    render(<AuthorsView initialProfile={null} onViewedInitialProfile={() => {}} />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'authors.title' })).toBeVisible();
  });

  it.each([
    ['loading', loading],
    ['choosing', choosing],
  ])('journals: one h1 while %s', (_name, value) => {
    state.value = value;
    render(<JournalsView onStartResearch={() => {}} />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'journals.title' })).toBeVisible();
  });
});
