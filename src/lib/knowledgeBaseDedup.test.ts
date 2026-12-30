import { describe, expect, it } from 'vitest';
import type { AuthorProfileEntry, RankedArticle, ResearchEntry } from '../types';
import { aggregateArticle } from './aggregateArticle';
import {
  buildHarmonizeDuplicateUpdates,
  buildResearchPrunePlan,
  countDuplicateArticleGroups,
  countResearchPruneCandidates,
  pickCanonicalArticle,
} from './knowledgeBaseDedup';

const makeArticle = (pmid: string, score: number, tags?: string[]): RankedArticle => ({
  pmid,
  title: `Article ${pmid}`,
  authors: 'Smith J',
  journal: 'Demo Journal',
  pubYear: '2024',
  summary: 'Summary',
  relevanceScore: score,
  relevanceExplanation: '',
  keywords: [],
  isOpenAccess: false,
  customTags: tags,
});

const makeResearchEntry = (id: string, articles: RankedArticle[]): ResearchEntry => ({
  id,
  timestamp: 1,
  title: `Report ${id}`,
  sourceType: 'research',
  articles,
  input: {
    researchTopic: 'topic',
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

const makeAuthorEntry = (id: string, articles: RankedArticle[]): AuthorProfileEntry => ({
  id,
  timestamp: 1,
  title: 'Smith',
  sourceType: 'author',
  articles,
  input: { authorName: 'Smith' },
  profile: {
    name: 'Smith',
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

const unrated = (pmid: string): RankedArticle => ({
  ...makeArticle(pmid, 0),
  relevanceScale: 'none',
});

describe('articles that were never rated', () => {
  it('lose against every rating, also against 0 and in any order', () => {
    const rated = makeArticle('1', 0);
    expect(pickCanonicalArticle([unrated('1'), rated])).toBe(rated);
    expect(pickCanonicalArticle([rated, unrated('1')])).toBe(rated);
  });

  it('survive pruning, so that a partial report is not deleted', () => {
    const entries = [makeResearchEntry('partial', [unrated('1'), unrated('2')])];
    expect(buildResearchPrunePlan(entries, 20)).toEqual({
      updates: [],
      deleteEntryIds: [],
      pruneCount: 0,
    });
  });

  it('take over the score together with its meaning', () => {
    const entries = [
      makeResearchEntry('partial', [unrated('1')]),
      makeResearchEntry('full', [makeArticle('1', 85)]),
    ];
    const { updates, harmonizedCopies } = buildHarmonizeDuplicateUpdates(entries);
    expect(harmonizedCopies).toBe(1);
    expect(updates[0].id).toBe('partial');
    expect(updates[0].changes.articles?.[0].relevanceScore).toBe(85);
    expect(updates[0].changes.articles?.[0].relevanceScale).toBeUndefined();
  });

  it('remember who gave the rating they take over, also over several steps', () => {
    const from = (id: string, article: RankedArticle, model?: string) => {
      const entry = makeResearchEntry(id, [article]);
      const generationProvenance = model ? { providerId: 'openrouter', model } : undefined;
      return { ...entry, report: { ...entry.report, generationProvenance } } as ResearchEntry;
    };
    const rated = { ...makeArticle('1', 85), relevanceExplanation: 'On topic' };
    const own = from('own', { ...makeArticle('1', 20), relevanceExplanation: 'Weak' }, 'a/low');
    const merge = (...entries: ResearchEntry[]) =>
      buildHarmonizeDuplicateUpdates(entries).updates[0].changes.articles?.[0] as RankedArticle;

    const taken = merge(own, from('other', rated, 'b/high'));
    expect(taken.relevanceExplanation).toBe('On topic');
    expect(taken.ratedBy).toContain('b/high');
    expect(aggregateArticle(taken, own).generatedBy).toMatch(/a\/low.*rating.*b\/high/);

    const again = merge(from('third', makeArticle('1', 5), 'c/x'), from('own', taken, 'a/low'));
    expect(again.ratedBy).toBe(taken.ratedBy);
    expect(merge(own, from('old', rated)).ratedBy).toBe('origin not recorded');
    // Two copies in one report: the rating stays in the family.
    const twice = from('twice', rated, 'b/high');
    twice.articles = [rated, makeArticle('1', 5)];
    expect(merge(twice).ratedBy).toBeUndefined();
  });

  it('are also repaired when only the meaning differs', () => {
    const entries = [
      makeResearchEntry('partial', [unrated('1')]),
      makeResearchEntry('full', [makeArticle('1', 0)]),
    ];
    const { updates } = buildHarmonizeDuplicateUpdates(entries);
    expect(updates.map(({ id }) => id)).toEqual(['partial']);
  });
});

describe('pickCanonicalArticle', () => {
  it('prefers the highest relevance score', () => {
    const winner = pickCanonicalArticle([makeArticle('1', 10), makeArticle('1', 42)]);
    expect(winner.relevanceScore).toBe(42);
  });
});

describe('buildHarmonizeDuplicateUpdates', () => {
  it('does not remove duplicate articles from snapshots', () => {
    const low = makeArticle('100', 10, ['old']);
    const high = makeArticle('100', 90, ['canonical']);
    const entryA = makeResearchEntry('a', [low]);
    const entryB = makeResearchEntry('b', [high]);

    const { updates, harmonizedCopies } = buildHarmonizeDuplicateUpdates([entryA, entryB]);

    expect(harmonizedCopies).toBe(1);
    expect(updates.length).toBe(1);
    expect(updates[0].id).toBe('a');
    expect(updates[0].changes.articles?.length).toBe(1);
    expect(updates[0].changes.articles?.[0].customTags).toEqual(['canonical']);
    expect(updates[0].changes.articles?.[0].relevanceScore).toBe(90);
    expect('report' in updates[0].changes ? updates[0].changes.report : undefined).toBeUndefined();

    const mergedA = { ...entryA, ...updates[0].changes };
    const mergedB = entryB;
    expect(mergedA.articles.length + mergedB.articles.length).toBe(2);
    expect(entryA.report.rankedArticles[0].customTags).toEqual(['old']);
  });

  it('returns no updates when duplicates already match', () => {
    const article = makeArticle('1', 50, ['tag']);
    const entries = [makeResearchEntry('a', [article]), makeResearchEntry('b', [{ ...article }])];
    const { updates, harmonizedCopies } = buildHarmonizeDuplicateUpdates(entries);
    expect(updates).toHaveLength(0);
    expect(harmonizedCopies).toBe(0);
  });

  it('harmonizes author profile publications for duplicate PMIDs', () => {
    const low = makeArticle('200', 20, ['old']);
    const high = makeArticle('200', 80, ['winner']);
    const research = makeResearchEntry('r1', [high]);
    const author = makeAuthorEntry('auth', [low]);

    const { updates, harmonizedCopies } = buildHarmonizeDuplicateUpdates([research, author]);

    expect(harmonizedCopies).toBe(1);
    const authorUpdate = updates.find((u) => u.id === 'auth');
    const authorChanges = authorUpdate?.changes as Partial<AuthorProfileEntry>;
    expect(authorChanges.profile?.publications?.[0].customTags).toEqual(['winner']);
    expect(authorChanges.profile?.publications?.[0].relevanceScore).toBe(80);
  });
});

describe('countDuplicateArticleGroups', () => {
  it('counts pmid groups appearing in more than one entry', () => {
    const entries = [
      makeResearchEntry('a', [makeArticle('1', 1)]),
      makeResearchEntry('b', [makeArticle('1', 2), makeArticle('2', 3)]),
    ];
    expect(countDuplicateArticleGroups(entries)).toBe(1);
  });

  it('ignores duplicate PMIDs within a single entry', () => {
    const entries = [makeResearchEntry('a', [makeArticle('1', 1), makeArticle('1', 2)])];
    expect(countDuplicateArticleGroups(entries)).toBe(0);
  });
});

describe('buildResearchPrunePlan', () => {
  it('excludes author-profile articles', () => {
    const research = makeResearchEntry('r1', [makeArticle('1', 0)]);
    const authorEntry = makeAuthorEntry('auth', [makeArticle('2', 0)]);

    const { pruneCount, updates, deleteEntryIds } = buildResearchPrunePlan(
      [research, authorEntry],
      1,
    );

    expect(pruneCount).toBe(1);
    expect(updates).toHaveLength(0);
    expect(deleteEntryIds).toEqual(['r1']);
  });

  it('prunes per entry so high-scoring copies in other reports survive', () => {
    const low = makeArticle('100', 5);
    const high = makeArticle('100', 90);
    const lowReport = makeResearchEntry('r-low', [low]);
    const highReport = makeResearchEntry('r-high', [high]);

    const { pruneCount, updates, deleteEntryIds } = buildResearchPrunePlan(
      [lowReport, highReport],
      10,
    );

    expect(pruneCount).toBe(1);
    expect(deleteEntryIds).toEqual(['r-low']);
    expect(updates).toHaveLength(0);
  });
});

describe('countResearchPruneCandidates', () => {
  it('counts low-scoring copies across research entries', () => {
    const entries = [
      makeResearchEntry('a', [makeArticle('1', 0), makeArticle('2', 50)]),
      makeAuthorEntry('auth', [makeArticle('3', 0)]),
    ];
    expect(countResearchPruneCandidates(entries, 10)).toBe(1);
  });
});
