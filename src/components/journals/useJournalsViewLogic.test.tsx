import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useJournalsViewLogic } from './useJournalsViewLogic';

const mockDisambiguateJournal = vi.fn();
const mockFindArticlesInJournal = vi.fn();
const mockGenerateJournalProfileAnalysis = vi.fn();
const mockSaveJournalProfile = vi.fn();

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: () => ({
    settings: {
      theme: 'light',
      ai: { provider: 'gemini', model: 'gemini-2.5-flash', forceHeuristicMode: true },
    },
  }),
}));

vi.mock('../../contexts/KnowledgeBaseContext', () => ({
  useKnowledgeBase: () => ({
    saveJournalProfile: mockSaveJournalProfile,
  }),
}));

vi.mock('../../contexts/UIContext', () => ({
  useUI: () => ({
    setNotification: vi.fn(),
  }),
}));

vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('../../store/slices/apiSlice', () => ({
  useGetFeaturedJournalsQuery: () => ({ data: [], isLoading: false, error: null }),
}));

vi.mock('../../services/journalService', () => ({
  disambiguateJournal: (...args: unknown[]) => mockDisambiguateJournal(...args),
  findArticlesInJournal: (...args: unknown[]) => mockFindArticlesInJournal(...args),
  generateJournalProfileAnalysis: (...args: unknown[]) =>
    mockGenerateJournalProfileAnalysis(...args),
  suggestJournals: vi.fn(),
}));

describe('useJournalsViewLogic (#584)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSaveJournalProfile.mockResolvedValue(undefined);
    mockDisambiguateJournal.mockResolvedValue([]);
    mockGenerateJournalProfileAnalysis.mockResolvedValue({
      name: 'Nature',
      issn: '0028-0836',
      description: 'Desc',
      oaPolicy: 'Hybrid',
      focusAreas: [],
      metrics: {
        impactFactor: null,
        analyzedArticleCount: null,
        openAccessRate: null,
        source: 'computed',
      },
    });
  });

  it('surfaces a failed article request in articleFetchError instead of hiding it', async () => {
    mockFindArticlesInJournal.mockRejectedValueOnce(new Error('PubMed 503'));

    const { result } = renderHook(() => useJournalsViewLogic(null, vi.fn()));

    await act(async () => {
      await result.current.handleSearch('Nature');
    });

    expect(result.current.view).toBe('profile');
    expect(result.current.articleFetchError).toBe('journals.profile.articles.fetch_failed');
  });

  it('tells profile generation when the fetched articles were filtered to free full text in PMC', async () => {
    mockFindArticlesInJournal.mockResolvedValueOnce([
      { pmid: '1', title: 'A', isOpenAccess: true, pmcId: 'PMC1' },
    ]);

    const { result } = renderHook(() => useJournalsViewLogic(null, vi.fn()));

    await act(async () => {
      await result.current.handleSearch('Nature');
    });

    expect(mockGenerateJournalProfileAnalysis).toHaveBeenCalledWith(
      'Nature',
      expect.any(Object),
      undefined,
      { articles: expect.any(Array), articlesFilteredToFreeFullText: true },
    );
  });
});
