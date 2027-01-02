import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAuthorsViewLogic } from './useAuthorsViewLogic';
import type { RankedArticle } from '../../types';

const {
  mockSearchIdsUnwrap,
  mockGetDetailsUnwrap,
  mockDisambiguateAuthor,
  mockGenerateAuthorProfileAnalysis,
  mockSuggestAuthors,
  mockSaveAuthorProfile,
} = vi.hoisted(() => ({
  mockSearchIdsUnwrap: vi.fn(),
  mockGetDetailsUnwrap: vi.fn(),
  mockDisambiguateAuthor: vi.fn(),
  mockGenerateAuthorProfileAnalysis: vi.fn(),
  mockSuggestAuthors: vi.fn(),
  mockSaveAuthorProfile: vi.fn(),
}));

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: () => ({
    settings: {
      theme: 'light',
      ai: {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        forceHeuristicMode: true,
        researchAssistant: { authorSearchLimit: 100 },
      },
    },
  }),
}));

vi.mock('../../contexts/KnowledgeBaseContext', () => ({
  useKnowledgeBase: () => ({
    saveAuthorProfile: mockSaveAuthorProfile,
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

vi.mock('../../services/geminiService', () => ({
  generateAuthorQuery: (name: string) => `"${name}"[Author]`,
  disambiguateAuthor: (...args: unknown[]) => mockDisambiguateAuthor(...args),
  generateAuthorProfileAnalysis: (...args: unknown[]) => mockGenerateAuthorProfileAnalysis(...args),
  suggestAuthors: (...args: unknown[]) => mockSuggestAuthors(...args),
}));

vi.mock('../../store/slices/apiSlice', () => ({
  useGetFeaturedAuthorsQuery: () => ({ data: [], isLoading: false, error: null }),
  useLazySearchPubMedIdsQuery: () => [
    (args: unknown) => ({ unwrap: () => mockSearchIdsUnwrap(args) }),
  ],
  useLazyGetArticleDetailsFullQuery: () => [
    (args: unknown) => ({ unwrap: () => mockGetDetailsUnwrap(args) }),
  ],
}));

describe('useAuthorsViewLogic (#583)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSaveAuthorProfile.mockResolvedValue(undefined);
    mockGenerateAuthorProfileAnalysis.mockResolvedValue({
      careerSummary: 'Summary',
      coreConcepts: [],
    });
  });

  it('loads all retrieved PMIDs up to authorSearchLimit instead of silently truncating at 50', async () => {
    const pmids = Array.from({ length: 75 }, (_, i) => String(1000 + i));
    const articles: Partial<RankedArticle>[] = pmids.map((pmid) => ({
      pmid,
      title: `Paper ${pmid}`,
      authors: 'Pääbo S',
      journal: 'Nature',
      pubYear: '2024',
      summary: 'Abstract',
    }));

    mockSearchIdsUnwrap.mockResolvedValueOnce(pmids);
    mockGetDetailsUnwrap.mockImplementation(async ({ pmids: requested }: { pmids: string[] }) =>
      articles.filter((a) => a.pmid && requested.includes(a.pmid)),
    );
    mockDisambiguateAuthor.mockImplementationOnce(
      async (_name: string, receivedArticles: Partial<RankedArticle>[]) => [
        {
          nameVariant: 'Svante Pääbo',
          primaryAffiliation: 'MPI',
          topCoAuthors: [],
          coreTopics: ['genetics'],
          publicationCount: receivedArticles.length,
          pmids: receivedArticles.map((a) => a.pmid ?? ''),
        },
      ],
    );

    const { result } = renderHook(() => useAuthorsViewLogic(null, vi.fn()));

    await act(async () => {
      await result.current.handleSearch('Svante Pääbo');
    });

    expect(mockGetDetailsUnwrap).toHaveBeenNthCalledWith(1, { pmids });
    expect(mockDisambiguateAuthor).toHaveBeenCalledWith(
      'Svante Pääbo',
      articles,
      expect.any(Object),
      expect.any(AbortSignal),
    );
    expect(result.current.authorProfile?.publications).toHaveLength(75);
  });
});
