/**
 * Non-destructive Knowledge Base deduplication helpers (P0-B).
 * Historical entry snapshots stay intact; the library view dedupes via selectUniqueArticles.
 */

import type { KnowledgeBaseEntry, RankedArticle } from '../types';
import { ratingOrigin } from './aggregateArticle';
import {
  appendHiddenArticleKeys,
  articleVisibilityKey,
  getVisibleEntryArticles,
} from './knowledgeBaseVisibility';
import { comparableScore, isRated } from './relevanceScore';

export type EntryUpdate = { id: string; changes: Partial<KnowledgeBaseEntry> };

const articleKey = (article: RankedArticle): string => articleVisibilityKey(article);

/** Join custom tags from every copy deterministically so equal-score merges never depend on order. */
const mergeCustomTags = (articles: readonly RankedArticle[]): string[] => {
  const unique = new Set<string>();
  for (const article of articles) {
    for (const tag of article.customTags ?? []) {
      const trimmed = tag.trim();
      if (trimmed) unique.add(trimmed);
    }
  }
  return Array.from(unique).sort((a, b) => (a < b ? -1 : 1));
};

const tagsEqual = (a: string[] | undefined, b: string[] | undefined): boolean => {
  const left = a ?? [];
  const right = b ?? [];
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false;
  }
  return true;
};

const isSameRating = (a: RankedArticle, b: RankedArticle): boolean =>
  a.relevanceScore === b.relevanceScore && a.relevanceScale === b.relevanceScale;

/** A rating moves together with its meaning, its reason and the name of who gave it. */
const ratingToTakeOver = (
  canonical: RankedArticle,
  source: KnowledgeBaseEntry,
  targetId: string,
): Partial<RankedArticle> => ({
  relevanceScore: canonical.relevanceScore,
  relevanceScale: canonical.relevanceScale,
  relevanceExplanation: canonical.relevanceExplanation,
  ratedBy: source.id === targetId ? canonical.ratedBy : ratingOrigin(canonical, source),
});

const patchCopies = (
  articles: RankedArticle[],
  key: string,
  changes: Partial<RankedArticle> & { customTags: string[] },
): RankedArticle[] =>
  articles.map((article) =>
    articleKey(article) === key
      ? { ...article, ...changes, customTags: [...changes.customTags] }
      : article,
  );

/** Pick the highest-relevance copy as canonical metadata for a duplicate group. */
export const pickCanonicalArticle = (articles: RankedArticle[]): RankedArticle =>
  articles.reduce((best, current) =>
    comparableScore(current) > comparableScore(best) ? current : best,
  );

/** Count PMID groups that appear in more than one entry (not intra-entry duplicates). */
export const countDuplicateArticleGroups = (entries: readonly KnowledgeBaseEntry[]): number => {
  const entryIdsByKey = new Map<string, Set<string>>();
  for (const entry of entries) {
    const seenInEntry = new Set<string>();
    for (const article of entry.articles) {
      const key = articleKey(article);
      if (seenInEntry.has(key)) continue;
      seenInEntry.add(key);
      const bucket = entryIdsByKey.get(key) ?? new Set<string>();
      bucket.add(entry.id);
      entryIdsByKey.set(key, bucket);
    }
  }
  return [...entryIdsByKey.values()].filter((ids) => ids.size > 1).length;
};

/**
 * Harmonize duplicate copies: sync tags and relevance from the canonical winner
 * without removing articles from any historical snapshot.
 * Research `report.rankedArticles` stays unchanged; only library-level `articles` updates.
 */
export const buildHarmonizeDuplicateUpdates = (
  entries: readonly KnowledgeBaseEntry[],
): { updates: EntryUpdate[]; harmonizedCopies: number } => {
  const entryById = new Map(entries.map((e) => [e.id, e]));
  const copiesByKey = new Map<string, Array<{ entryId: string; article: RankedArticle }>>();

  for (const entry of entries) {
    for (const article of entry.articles) {
      const key = articleKey(article);
      const bucket = copiesByKey.get(key) ?? [];
      bucket.push({ entryId: entry.id, article });
      copiesByKey.set(key, bucket);
    }
  }

  const entryChanges = new Map<string, KnowledgeBaseEntry>();
  let harmonizedCopies = 0;

  for (const copies of copiesByKey.values()) {
    if (copies.length <= 1) continue;
    const canonical = pickCanonicalArticle(copies.map((c) => c.article));
    const mergedTags = mergeCustomTags(copies.map((c) => c.article));
    const source = entryById.get(copies.find((c) => c.article === canonical)!.entryId)!;

    for (const { entryId, article } of copies) {
      const tagsMatch = tagsEqual(article.customTags, mergedTags);
      const scoreMatch = isSameRating(article, canonical);
      if (tagsMatch && scoreMatch) continue;

      harmonizedCopies += 1;
      const entry = entryChanges.get(entryId) ?? entryById.get(entryId)!;
      const currentArticles = entryChanges.get(entryId)?.articles ?? [...entry.articles];

      const changes = {
        customTags: mergedTags,
        ...(!scoreMatch && ratingToTakeOver(canonical, source, entryId)),
      };
      const updatedArticles = patchCopies(currentArticles, articleKey(article), changes);

      const patched: KnowledgeBaseEntry = {
        ...entry,
        articles: updatedArticles,
      };

      if (patched.sourceType === 'author') {
        patched.profile = { ...patched.profile, publications: updatedArticles };
      }

      entryChanges.set(entryId, patched);
    }
  }

  const updates: EntryUpdate[] = [...entryChanges.entries()].map(([id, entry]) => ({
    id,
    changes: {
      articles: entry.articles,
      ...(entry.sourceType === 'author' && { profile: entry.profile }),
    },
  }));

  return { updates, harmonizedCopies };
};

/** Count research article copies below pruneScore (per-entry, not deduped by PMID). */
export const countResearchPruneCandidates = (
  entries: readonly KnowledgeBaseEntry[],
  pruneScore: number,
): number => buildResearchPrunePlan(entries, pruneScore).pruneCount;

export type ResearchPrunePlan = {
  updates: EntryUpdate[];
  deleteEntryIds: string[];
  pruneCount: number;
};

/**
 * Build per-entry non-destructive research prune updates (#582): rated articles
 * below `pruneScore` are hidden in the library via `hiddenArticleKeys` while
 * `report.rankedArticles` and the saved report itself remain untouched.
 */
export const buildResearchPrunePlan = (
  entries: readonly KnowledgeBaseEntry[],
  pruneScore: number,
): ResearchPrunePlan => {
  const updates: EntryUpdate[] = [];
  const deleteEntryIds: string[] = [];
  let pruneCount = 0;

  for (const entry of entries) {
    if (entry.sourceType !== 'research') continue;
    const toHide = getVisibleEntryArticles(entry)
      .filter((article) => isRated(article) && article.relevanceScore < pruneScore)
      .map(articleKey);
    if (toHide.length === 0) continue;

    pruneCount += toHide.length;
    updates.push({
      id: entry.id,
      changes: {
        hiddenArticleKeys: appendHiddenArticleKeys(entry.hiddenArticleKeys, toHide),
      },
    });
  }

  return { updates, deleteEntryIds, pruneCount };
};
