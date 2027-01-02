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

const updatedArticleByPmid = (
  updates: ReturnType<typeof buildHarmonizeDuplicateUpdates>['updates'],
  id: string,
  pmid: string,
): RankedArticle => {
  const entry = updates.find((u) => u.id === id);
  expect(entry).toBeDefined();
  const article = entry!.changes.articles?.find((a) => a.pmid === pmid);
  expect(article).toBeDefined();
  return article!;
};

describe('buildHarmonizeDuplicateUpdates', () => {
  it('does not remove duplicate articles from snapshots and joins tags from all copies', () => {
    const keep = makeArticle('50', 70, ['keep']);
    const low = makeArticle('100', 10, ['old', '   ']);
    const high = makeArticle('100', 90, ['canonical']);
    const entryA = makeResearchEntry('a', [keep, low]);
    const entryB = makeResearchEntry('b', [high]);
    const originalReportSnapshot = structuredClone(entryA.report.rankedArticles);

    const { updates, harmonizedCopies } = buildHarmonizeDuplicateUpdates([entryA, entryB]);

    expect(harmonizedCopies).toBe(2);
    expect(updates).toHaveLength(2);
    const updatedA = updatedArticleByPmid(updates, 'a', '100');
    const updatedB = updatedArticleByPmid(updates, 'b', '100');
    expect(updatedArticleByPmid(updates, 'a', '50')).toEqual(keep);
    expect(updatedA.customTags).toEqual(['canonical', 'old']);
    expect(updatedA.relevanceScore).toBe(90);
    expect(updatedB.customTags).toEqual(['canonical', 'old']);
    expect('report' in updates.find((u) => u.id === 'a')!.changes).toBe(false);

    const mergedA: ResearchEntry = {
      ...entryA,
      articles: updates.find((u) => u.id === 'a')!.changes.articles!,
    };
    const mergedB: ResearchEntry = {
      ...entryB,
      articles: updates.find((u) => u.id === 'b')!.changes.articles!,
    };
    expect(mergedA.articles.length + mergedB.articles.length).toBe(3);
    expect(entryA.report.rankedArticles).toEqual(originalReportSnapshot);

    // Idempotent once harmonized.
    expect(buildHarmonizeDuplicateUpdates([mergedA, mergedB])).toEqual({
      updates: [],
      harmonizedCopies: 0,
    });
  });

  it('joins tags across equal-score duplicates regardless of entry order', () => {
    const copyA = makeArticle('300', 80, ['cardiology', 'shared']);
    const copyB = makeArticle('300', 80, ['shared', 'trial']);
    const entryA = makeResearchEntry('a', [copyA]);
    const entryB = makeResearchEntry('b', [copyB]);

    const forward = buildHarmonizeDuplicateUpdates([entryA, entryB]);
    const reverse = buildHarmonizeDuplicateUpdates([entryB, entryA]);

    const expected = ['cardiology', 'shared', 'trial'];
    expect(updatedArticleByPmid(forward.updates, 'a', '300').customTags).toEqual(expected);
    expect(updatedArticleByPmid(forward.updates, 'b', '300').customTags).toEqual(expected);
    expect(updatedArticleByPmid(reverse.updates, 'a', '300').customTags).toEqual(expected);
    expect(updatedArticleByPmid(reverse.updates, 'b', '300').customTags).toEqual(expected);
  });

  it('returns no updates when duplicates already match', () => {
    const article = makeArticle('1', 50, ['tag']);
    const entries = [makeResearchEntry('a', [article]), makeResearchEntry('b', [{ ...article }])];
    const { updates, harmonizedCopies } = buildHarmonizeDuplicateUpdates(entries);
    expect(updates).toHaveLength(0);
    expect(harmonizedCopies).toBe(0);
  });

  it('harmonizes author library articles for duplicate PMIDs without mutating saved profile publications', () => {
    const low = makeArticle('200', 20, ['old']);
    const high = makeArticle('200', 80, ['winner']);
    const research = makeResearchEntry('r1', [high]);
    const author = makeAuthorEntry('auth', [low]);
    const originalPublications = structuredClone(author.profile.publications);

    const { updates, harmonizedCopies } = buildHarmonizeDuplicateUpdates([research, author]);

    expect(harmonizedCopies).toBe(2);
    const authorUpdate = updates.find((u) => u.id === 'auth');
    const authorChanges = authorUpdate?.changes as Partial<AuthorProfileEntry>;
    expect('profile' in (authorChanges ?? {})).toBe(false);
    expect(authorChanges.articles?.[0].customTags).toEqual(['old', 'winner']);
    expect(authorChanges.articles?.[0].relevanceScore).toBe(80);
    expect(author.profile.publications).toEqual(originalPublications);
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
  it('hides low-scoring articles without mutating report.rankedArticles or deleting saved reports', () => {
    const original = makeArticle('1', 0);
    const research = makeResearchEntry('r1', [original]);
    const snapshotBefore = structuredClone(research.report.rankedArticles);
    const authorEntry = makeAuthorEntry('auth', [makeArticle('2', 0)]);

    const { pruneCount, updates, deleteEntryIds } = buildResearchPrunePlan(
      [research, authorEntry],
      1,
    );

    expect(pruneCount).toBe(1);
    expect(deleteEntryIds).toEqual([]);
    expect(updates).toHaveLength(1);
    expect(updates[0].id).toBe('r1');
    expect(updates[0].changes.hiddenArticleKeys).toEqual(['1']);
    expect('report' in updates[0].changes ? updates[0].changes.report : undefined).toBeUndefined();
    expect(updates[0].changes.articles).toBeUndefined();
    expect(research.report.rankedArticles).toEqual(snapshotBefore);

    // Re-running after applying hiddenArticleKeys is idempotent.
    const afterPrune: ResearchEntry = {
      ...research,
      hiddenArticleKeys: updates[0].changes.hiddenArticleKeys,
    };
    expect(buildResearchPrunePlan([afterPrune, authorEntry], 1)).toEqual({
      updates: [],
      deleteEntryIds: [],
      pruneCount: 0,
    });
  });

  it('does not hide an article key when the same entry also contains a higher-scoring copy', () => {
    const mixedEntry = makeResearchEntry('r-mixed', [
      makeArticle('100', 5),
      makeArticle('100', 90),
    ]);
    expect(buildResearchPrunePlan([mixedEntry], 10)).toEqual({
      updates: [],
      deleteEntryIds: [],
      pruneCount: 0,
    });
  });

  it('prunes per entry so high-scoring copies in other reports stay visible', () => {
    const low = makeArticle('100', 5);
    const high = makeArticle('100', 90);
    const lowReport = makeResearchEntry('r-low', [low]);
    const highReport = makeResearchEntry('r-high', [high]);

    const { pruneCount, updates, deleteEntryIds } = buildResearchPrunePlan(
      [lowReport, highReport],
      10,
    );

    expect(pruneCount).toBe(1);
    expect(deleteEntryIds).toEqual([]);
    expect(updates).toHaveLength(1);
    expect(updates[0].id).toBe('r-low');
    expect(updates[0].changes.hiddenArticleKeys).toEqual(['100']);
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
