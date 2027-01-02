import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useState } from 'react';
import type { AggregatedArticle, KnowledgeBaseEntry, KnowledgeBaseFilter } from '../../types';
import { useKnowledgeBaseLogic } from './useKnowledgeBaseLogic';

const mockDeleteArticles = vi.fn();
const mockSetNotification = vi.fn();

let mockKnowledgeBase: KnowledgeBaseEntry[] = [];
let mockUniqueArticles: AggregatedArticle[] = [];

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: () => ({
    settings: {
      knowledgeBase: {
        defaultView: 'list' as const,
        defaultSort: 'relevance' as const,
        articlesPerPage: 2,
      },
      export: {
        pdf: {},
        csv: {},
        citation: {},
      },
    },
  }),
}));

vi.mock('../../contexts/KnowledgeBaseContext', () => ({
  useKnowledgeBase: () => ({
    knowledgeBase: mockKnowledgeBase,
    uniqueArticles: mockUniqueArticles,
    deleteArticles: mockDeleteArticles,
  }),
}));

vi.mock('../../contexts/UIContext', () => ({
  useUI: () => ({
    setNotification: mockSetNotification,
  }),
}));

vi.mock('../../hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (k: string) => k,
    lang: 'en' as const,
  }),
}));

const makeAggregatedArticle = (
  pmid: string,
  score: number,
  sourceTitle: string,
  sourceTitles?: string[],
): AggregatedArticle => ({
  pmid,
  title: `Title ${pmid}`,
  authors: 'Smith J',
  journal: 'Journal',
  pubYear: '2026',
  summary: 'Summary',
  relevanceScore: score,
  relevanceExplanation: '',
  keywords: [],
  isOpenAccess: true,
  sourceId: `entry-${pmid}`,
  sourceTitle,
  ...(sourceTitles ? { sourceTitles } : {}),
});

const emptyFilter: KnowledgeBaseFilter = {
  searchTerm: '',
  selectedTopics: [],
  selectedTags: [],
  selectedArticleTypes: [],
  selectedJournals: [],
  showOpenAccessOnly: false,
};

function renderLogic(
  initialFilter: KnowledgeBaseFilter = emptyFilter,
  initialSelected: string[] = [],
) {
  return renderHook(() => {
    const [selectedPmids, setSelectedPmids] = useState<string[]>(initialSelected);
    return useKnowledgeBaseLogic(vi.fn(), initialFilter, vi.fn(), selectedPmids, setSelectedPmids);
  });
}

describe('useKnowledgeBaseLogic (#582)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDeleteArticles.mockResolvedValue(undefined);
    mockKnowledgeBase = [];
    mockUniqueArticles = [
      makeAggregatedArticle('101', 95, 'Topic A'),
      makeAggregatedArticle('102', 90, 'Topic A'),
      makeAggregatedArticle('103', 85, 'Topic B', ['Topic A', 'Topic B']),
      makeAggregatedArticle('104', 80, 'Topic B'),
    ];
  });

  it('Select all on page 2 keeps selections from page 1 even when counts match', () => {
    const { result } = renderLogic(emptyFilter, ['101', '102']);
    expect(result.current.paginatedArticles.map((a) => a.pmid)).toEqual(['101', '102']);

    act(() => {
      result.current.setCurrentPage(2);
    });
    expect(result.current.paginatedArticles.map((a) => a.pmid)).toEqual(['103', '104']);

    // Page 1 has 2 selected articles and page 2 has 2 articles — must select page 2, not wipe!
    act(() => {
      result.current.handleSelectAll();
    });
    expect(result.current.selectedPmids).toEqual(['101', '102', '103', '104']);

    // Clicking Select all again on page 2 deselects only page 2, preserving page 1.
    act(() => {
      result.current.handleSelectAll();
    });
    expect(result.current.selectedPmids).toEqual(['101', '102']);

    // Partial selection on page 2 adds only the missing article on page 2 without duplicates.
    act(() => {
      result.current.handleSelect('103');
    });
    act(() => {
      result.current.handleSelectAll();
    });
    expect(result.current.selectedPmids).toEqual(['101', '102', '103', '104']);
  });

  it('handleSelectAll is a no-op when the current page has no articles', () => {
    mockUniqueArticles = [];
    const { result } = renderLogic(emptyFilter, ['101']);
    act(() => {
      result.current.handleSelectAll();
    });
    expect(result.current.selectedPmids).toEqual(['101']);
  });

  it('topic filter finds articles that belong to multiple reports under every matching topic', () => {
    const { result } = renderLogic({
      ...emptyFilter,
      selectedTopics: ['Topic A'],
    });
    expect(result.current.filteredArticles.map((a) => a.pmid)).toEqual(['101', '102', '103']);
  });

  it('filters by search term, tags, article types, journals, open access, and newest sort', () => {
    mockUniqueArticles = [
      {
        ...makeAggregatedArticle('201', 60, 'Topic A'),
        pubYear: '2024',
        customTags: ['cardio'],
        articleType: 'Clinical Trial',
        journal: 'Lancet',
        isOpenAccess: true,
      },
      {
        ...makeAggregatedArticle('202', 95, 'Topic A'),
        pubYear: '2026',
        customTags: ['neuro'],
        articleType: 'Review',
        journal: 'NEJM',
        isOpenAccess: false,
      },
      {
        ...makeAggregatedArticle('203', 80, 'Topic A'),
        pubYear: '2025',
        journal: 'Lancet',
        isOpenAccess: true,
      },
    ];

    const { result } = renderLogic({
      searchTerm: 'Title 201',
      selectedTopics: ['Topic A'],
      selectedTags: ['cardio'],
      selectedArticleTypes: ['Clinical Trial'],
      selectedJournals: ['Lancet'],
      showOpenAccessOnly: true,
    });
    expect(result.current.filteredArticles.map((a) => a.pmid)).toEqual(['201']);

    const { result: newest } = renderLogic({
      ...emptyFilter,
      selectedJournals: ['Lancet'],
    });
    act(() => {
      newest.current.setSortOrder('newest');
    });
    expect(newest.current.filteredArticles.map((a) => a.pmid)).toEqual(['203', '201']);
  });

  it('preserves selection when deleteArticles fails', async () => {
    mockDeleteArticles.mockRejectedValueOnce(new Error('write failed'));
    const { result } = renderLogic(emptyFilter, ['101']);

    await act(async () => {
      await result.current.handleDelete();
    });

    expect(result.current.selectedPmids).toEqual(['101']);
    expect(result.current.showDeleteModal).toBe(false);
  });
});
