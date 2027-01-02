import { describe, expect, it } from 'vitest';
import type { AuthorProfileEntry, JournalEntry, RankedArticle, ResearchEntry } from '../types';
import {
  aggregateUniqueArticles,
  appendHiddenArticleKeys,
  areAllDisplayedSelected,
  articleVisibilityKey,
  buildHideArticleUpdates,
  buildLibraryTagUpdates,
  canonicalizeArticleKey,
  entryTopicLabels,
  filterAndSortKbArticles,
  getVisibleEntryArticles,
  matchesSelectedTopics,
  mergeImportedLibraryTags,
  normalizeHiddenArticleKeys,
  togglePageSelection,
  withNormalizedHiddenKeys,
} from './knowledgeBaseVisibility';

interface ArticleFixture {
  pmid: string;
  score: number;
}

interface EntryFixture {
  id: string;
  title: string;
  articles: RankedArticle[];
  hiddenArticleKeys?: string[];
}

const makeArticle = ({ pmid, score }: ArticleFixture): RankedArticle => ({
  pmid,
  title: `Article ${pmid}`,
  authors: 'Smith J',
  journal: 'Journal',
  pubYear: '2026',
  summary: 'Summary',
  relevanceScore: score,
  relevanceExplanation: '',
  keywords: [],
  isOpenAccess: true,
});

const makeResearch = ({ id, title, articles, hiddenArticleKeys }: EntryFixture): ResearchEntry => ({
  id,
  timestamp: 1,
  title,
  sourceType: 'research',
  articles,
  ...(hiddenArticleKeys ? { hiddenArticleKeys } : {}),
  input: {
    researchTopic: title,
    dateRange: 'any',
    articleTypes: [],
    synthesisFocus: 'overview',
    maxArticlesToScan: 10,
    topNToSynthesize: 5,
  },
  report: {
    generatedQueries: [],
    rankedArticles: articles,
    synthesis: '',
    aiGeneratedInsights: [],
    overallKeywords: [],
  },
});

const makeAuthor = ({ id, title, articles }: EntryFixture): AuthorProfileEntry => ({
  id,
  timestamp: 2,
  title,
  sourceType: 'author',
  articles,
  input: { authorName: title },
  profile: {
    name: title,
    affiliations: [],
    metrics: {
      hIndex: null,
      totalCitations: null,
      publicationCount: articles.length,
      publicationsPerYear: {},
      publicationsAsFirstAuthor: 0,
      publicationsAsLastAuthor: 0,
    },
    careerSummary: '',
    coreConcepts: [],
    publications: articles,
  },
});

const makeJournal = ({ id, title, articles }: EntryFixture): JournalEntry => ({
  id,
  timestamp: 3,
  title,
  sourceType: 'journal',
  articles,
  journalProfile: {
    name: title,
    issn: '0000-0000',
    description: '',
    oaPolicy: 'Unknown',
    focusAreas: [],
  },
});

describe('knowledgeBaseVisibility (#582)', () => {
  it('normalizes and canonicalizes hiddenArticleKeys without duplicates or empty entries', () => {
    expect(normalizeHiddenArticleKeys(undefined)).toEqual([]);
    expect(normalizeHiddenArticleKeys([])).toEqual([]);
    expect(canonicalizeArticleKey('   ')).toBe('');
    expect(canonicalizeArticleKey('pmid:100')).toBe('100');
    expect(
      normalizeHiddenArticleKeys(['pmid:100', ' 100 ', '', '   ', 'doi:10.1/a', 123 as never]),
    ).toEqual(['100', 'doi:10.1/a']);
    expect(appendHiddenArticleKeys(undefined, ['100', '200'])).toEqual(['100', '200']);
    expect(appendHiddenArticleKeys(['100'], ['pmid:100', '300'])).toEqual(['100', '300']);
  });

  it('returns visible articles for entries with canonicalized legacy hidden keys', () => {
    const a1 = makeArticle({ pmid: '101', score: 80 });
    const a2 = makeArticle({ pmid: '102', score: 70 });
    const legacy = makeResearch({ id: 'r-legacy', title: 'Legacy', articles: [a1, a2] });
    expect(getVisibleEntryArticles(legacy)).toEqual([a1, a2]);

    const emptyHidden = makeResearch({
      id: 'r-empty',
      title: 'Empty Hidden',
      articles: [a1, a2],
      hiddenArticleKeys: [],
    });
    expect(getVisibleEntryArticles(emptyHidden)).toEqual([a1, a2]);

    const withHidden = makeResearch({
      id: 'r-hidden',
      title: 'Hidden',
      articles: [a1, a2],
      hiddenArticleKeys: [`pmid:${articleVisibilityKey(a1)}`],
    });
    expect(getVisibleEntryArticles(withHidden)).toEqual([a2]);

    const missingArticles = { ...legacy, articles: undefined as unknown as RankedArticle[] };
    expect(getVisibleEntryArticles(missingArticles)).toEqual([]);
  });

  it('uses original researchTopic for renamed research entries to match the Topics dropdown', () => {
    const a1 = makeArticle({ pmid: '900', score: 88 });
    const renamed: ResearchEntry = {
      ...makeResearch({ id: 'r-renamed', title: 'Custom Label', articles: [a1] }),
      input: {
        researchTopic: 'Original Research Question',
        dateRange: 'any',
        articleTypes: [],
        synthesisFocus: 'overview',
        maxArticlesToScan: 10,
        topNToSynthesize: 5,
      },
    };
    const [agg] = aggregateUniqueArticles([renamed], 'research');
    expect(agg.sourceTitles).toEqual(['Original Research Question']);
    expect(matchesSelectedTopics(agg, ['Original Research Question'])).toBe(true);
    expect(matchesSelectedTopics(agg, ['Custom Label'])).toBe(false);

    const untitled = {
      ...makeResearch({ id: 'r-empty-title', title: '', articles: [] }),
      input: {
        ...renamed.input,
        researchTopic: '',
      },
    };
    expect(entryTopicLabels(untitled)).toEqual([]);
  });

  it('aggregates unique visible articles across source types and preserves all sourceTitles', () => {
    const low = makeArticle({ pmid: '500', score: 40 });
    const high = makeArticle({ pmid: '500', score: 95 });
    const mid = makeArticle({ pmid: '500', score: 60 });
    const journalOnly = makeArticle({ pmid: '600', score: 50 });

    const r1 = makeResearch({ id: 'r1', title: 'Cardiology', articles: [low] });
    const r2 = makeResearch({ id: 'r2', title: 'Neurology', articles: [high] });
    const r3 = makeResearch({ id: 'r3', title: 'Neurology', articles: [mid] });
    const a1 = makeAuthor({
      id: 'a1',
      title: 'Dr. Smith',
      articles: [makeArticle({ pmid: '500', score: 30 })],
    });
    const j1 = makeJournal({ id: 'j1', title: 'Lancet', articles: [journalOnly] });

    const all = aggregateUniqueArticles([r1, r2, r3, a1, j1], 'all');
    expect(all).toHaveLength(2);
    const shared = all.find((a) => a.pmid === '500')!;
    expect(shared.relevanceScore).toBe(95);
    expect(shared.sourceTitle).toBe('Neurology');
    expect(shared.sourceTitles).toEqual(['Cardiology', 'Neurology', 'Dr. Smith']);
    expect(shared.sourceIds).toEqual(['r1', 'r2', 'r3', 'a1']);

    const researchOnly = aggregateUniqueArticles([r1, r2, a1, j1], 'research');
    expect(researchOnly).toHaveLength(1);
    expect(researchOnly[0].sourceTitles).toEqual(['Cardiology', 'Neurology']);

    const journalFiltered = aggregateUniqueArticles([r1, j1], 'journal');
    expect(journalFiltered.map((a) => a.pmid)).toEqual(['600']);
  });

  it('matches selected topics using sourceTitles or fallback sourceTitle', () => {
    const multi = {
      ...makeArticle({ pmid: '1', score: 80 }),
      sourceId: 'r1',
      sourceTitle: 'Beta',
      sourceTitles: ['Alpha', 'Beta'],
    };
    const legacyAgg = {
      ...makeArticle({ pmid: '2', score: 80 }),
      sourceId: 'r2',
      sourceTitle: 'Gamma',
    };

    expect(matchesSelectedTopics(multi, [])).toBe(true);
    expect(matchesSelectedTopics(multi, ['Alpha'])).toBe(true);
    expect(matchesSelectedTopics(multi, ['Delta'])).toBe(false);
    expect(matchesSelectedTopics(legacyAgg, ['Gamma'])).toBe(true);
    expect(matchesSelectedTopics(legacyAgg, ['Alpha'])).toBe(false);
  });

  it('toggles page selection by ID without dropping selections on other pages', () => {
    expect(areAllDisplayedSelected(['101'], [])).toBe(false);
    expect(areAllDisplayedSelected(['101', '102'], ['101', '102'])).toBe(true);
    expect(togglePageSelection(['101'], [])).toEqual(['101']);
    expect(togglePageSelection(['101', '102'], ['103', '104'])).toEqual([
      '101',
      '102',
      '103',
      '104',
    ]);
    expect(togglePageSelection(['101', '103'], ['103', '104'])).toEqual(['101', '103', '104']);
    expect(togglePageSelection(['101', '102', '103', '104'], ['103', '104'])).toEqual([
      '101',
      '102',
    ]);
  });

  it('guards search filtering against imported articles with missing text fields', () => {
    const partialImported = {
      pmid: '777',
      relevanceScore: 50,
      relevanceExplanation: '',
      keywords: [],
      isOpenAccess: false,
      sourceId: 'r-imp',
      sourceTitle: 'Imported',
    } as unknown as import('../types').AggregatedArticle;
    const baseFilter = {
      searchTerm: '',
      selectedTopics: [] as string[],
      selectedTags: [] as string[],
      selectedArticleTypes: [] as string[],
      selectedJournals: [] as string[],
      showOpenAccessOnly: false,
    };
    expect(filterAndSortKbArticles([partialImported], baseFilter, 'aspirin', 'relevance')).toEqual(
      [],
    );
  });

  const emptyKbFilter = {
    searchTerm: '',
    selectedTopics: [] as string[],
    selectedTags: [] as string[],
    selectedArticleTypes: [] as string[],
    selectedJournals: [] as string[],
    showOpenAccessOnly: false,
  };

  it('filters articles by tags, articleType, author/summary search, and OA flag', () => {
    const bare = {
      ...makeArticle({ pmid: '10', score: 50 }),
      authors: 'Ada Lovelace',
      summary: 'Unique summary text',
      isOpenAccess: false,
      sourceId: 'r1',
      sourceTitle: 'Topic A',
    };
    const typed = {
      ...makeArticle({ pmid: '11', score: 90 }),
      customTags: ['priority'],
      articleType: 'Meta-Analysis',
      isOpenAccess: true,
      sourceId: 'r1',
      sourceTitle: 'Topic A',
    };

    expect(
      filterAndSortKbArticles(
        [bare, typed],
        { ...emptyKbFilter, selectedTags: ['priority'] },
        '',
        'relevance',
      ).map((a) => a.pmid),
    ).toEqual(['11']);
    expect(
      filterAndSortKbArticles(
        [bare, typed],
        { ...emptyKbFilter, selectedArticleTypes: ['Meta-Analysis'] },
        '',
        'relevance',
      ).map((a) => a.pmid),
    ).toEqual(['11']);
    expect(
      filterAndSortKbArticles([bare, typed], emptyKbFilter, 'lovelace', 'relevance').map(
        (a) => a.pmid,
      ),
    ).toEqual(['10']);
    expect(
      filterAndSortKbArticles([bare, typed], emptyKbFilter, 'unique summary', 'relevance').map(
        (a) => a.pmid,
      ),
    ).toEqual(['10']);
    expect(
      filterAndSortKbArticles(
        [bare, typed],
        { ...emptyKbFilter, showOpenAccessOnly: true },
        '',
        'relevance',
      ).map((a) => a.pmid),
    ).toEqual(['11']);
  });

  it('filters articles by journal and sorts by newest publication year', () => {
    const older = {
      ...makeArticle({ pmid: '10', score: 50 }),
      journal: 'Nature',
      pubYear: '2023',
      sourceId: 'r1',
      sourceTitle: 'Topic A',
    };
    const newer = {
      ...makeArticle({ pmid: '11', score: 90 }),
      journal: 'Lancet',
      pubYear: '2026',
      sourceId: 'r1',
      sourceTitle: 'Topic A',
    };

    expect(
      filterAndSortKbArticles(
        [older, newer],
        { ...emptyKbFilter, selectedJournals: ['Nature'] },
        '',
        'newest',
      ).map((a) => a.pmid),
    ).toEqual(['10']);
    expect(
      filterAndSortKbArticles([older, newer], emptyKbFilter, '', 'newest').map((a) => a.pmid),
    ).toEqual(['11', '10']);
  });

  it('covers canonical key matching, blank targets, missing articles, and partial import tag merging', () => {
    const a1 = makeArticle({ pmid: '100', score: 80 });
    const a2 = makeArticle({ pmid: '200', score: 70 });
    const entry = makeResearch({ id: 'r1', title: 'T1', articles: [a1, a2] });
    const untouched = makeResearch({ id: 'r2', title: 'T2', articles: [a2] });
    const missingArticles = {
      ...makeResearch({ id: 'r-missing', title: 'Missing', articles: [] }),
      articles: undefined as unknown as RankedArticle[],
    };

    expect(buildLibraryTagUpdates([entry, missingArticles], 'pmid:100', ['updated'])).toEqual([
      {
        id: 'r1',
        changes: {
          articles: [{ ...a1, customTags: ['updated'] }, a2],
        },
      },
    ]);
    expect(buildLibraryTagUpdates([entry], '   ', ['noop'])).toEqual([]);

    expect(buildHideArticleUpdates([entry, untouched], ['   ', 'pmid:100'])).toEqual([
      {
        id: 'r1',
        changes: { hiddenArticleKeys: ['100'] },
      },
    ]);

    expect(mergeImportedLibraryTags([a1], [a1])).toEqual([a1]);
    const merged = mergeImportedLibraryTags([a1, a2], [{ ...a1, customTags: ['keep'] }, a2]);
    expect(merged[0].customTags).toEqual(['keep']);
    expect(merged[1]).toBe(a2);

    const noHiddenProp = makeResearch({ id: 'r-no-prop', title: 'NoProp', articles: [a1] });
    expect(withNormalizedHiddenKeys(noHiddenProp)).toBe(noHiddenProp);
    const emptyHiddenProp = makeResearch({
      id: 'r-empty-prop',
      title: 'EmptyProp',
      articles: [a1],
      hiddenArticleKeys: ['   '],
    });
    expect('hiddenArticleKeys' in withNormalizedHiddenKeys(emptyHiddenProp)).toBe(false);
    const validHiddenProp = makeResearch({
      id: 'r-valid-prop',
      title: 'ValidProp',
      articles: [a1],
      hiddenArticleKeys: ['pmid:100'],
    });
    expect(withNormalizedHiddenKeys(validHiddenProp).hiddenArticleKeys).toEqual(['100']);
  });
});
