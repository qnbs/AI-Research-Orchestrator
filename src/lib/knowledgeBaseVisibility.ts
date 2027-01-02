/**
 * Non-destructive Knowledge Base visibility, multi-report aggregation,
 * and cross-page selection helpers (#582).
 *
 * Historical snapshots (`report.rankedArticles`, `profile.publications`) remain immutable.
 * Articles removed or pruned from the library view are recorded in `entry.hiddenArticleKeys`.
 */

import type {
  AggregatedArticle,
  KnowledgeBaseEntry,
  KnowledgeBaseFilter,
  RankedArticle,
} from '../types';
import { aggregateArticle } from './aggregateArticle';
import { comparableScore } from './relevanceScore';
import { canonicalArticleKey, resolveArticleId } from './sourceIdentifier';

export type KnowledgeBaseSourceFilter = 'all' | 'research' | 'author' | 'journal';

/** Stable canonical key used to hide or deduplicate an article across entries. */
export const articleVisibilityKey = (article: RankedArticle): string =>
  canonicalArticleKey(resolveArticleId(article));

/** Deduplicate and filter a list of hidden article keys. */
export const normalizeHiddenArticleKeys = (keys: readonly string[] | undefined): string[] => {
  if (!keys || keys.length === 0) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const key of keys) {
    if (typeof key !== 'string' || key.length === 0) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(key);
  }
  return normalized;
};

/** Return a new hidden-key array combining existing keys with newly hidden keys. */
export const appendHiddenArticleKeys = (
  existing: readonly string[] | undefined,
  keysToHide: Iterable<string>,
): string[] => normalizeHiddenArticleKeys([...(existing ?? []), ...keysToHide]);

/** Return the articles of an entry that remain visible in the library view. */
export const getVisibleEntryArticles = (entry: KnowledgeBaseEntry): RankedArticle[] => {
  const articles = entry.articles ?? [];
  const hidden = entry.hiddenArticleKeys;
  if (!hidden || hidden.length === 0) return articles;
  const hiddenSet = new Set(hidden);
  return articles.filter((article) => !hiddenSet.has(articleVisibilityKey(article)));
};

function appendUnique(list: string[], value: string): string[] {
  return list.includes(value) ? list : [...list, value];
}

interface AggregatedBucket {
  bestArticle: RankedArticle;
  bestEntry: KnowledgeBaseEntry;
  sourceTitles: string[];
  sourceIds: string[];
}

function recordVisibleArticle(
  buckets: Map<string, AggregatedBucket>,
  entry: KnowledgeBaseEntry,
  article: RankedArticle,
): void {
  const key = articleVisibilityKey(article);
  const existing = buckets.get(key);
  if (!existing) {
    buckets.set(key, {
      bestArticle: article,
      bestEntry: entry,
      sourceTitles: [entry.title],
      sourceIds: [entry.id],
    });
    return;
  }
  existing.sourceTitles = appendUnique(existing.sourceTitles, entry.title);
  existing.sourceIds = appendUnique(existing.sourceIds, entry.id);
  if (comparableScore(article) > comparableScore(existing.bestArticle)) {
    existing.bestArticle = article;
    existing.bestEntry = entry;
  }
}

/**
 * Aggregate unique visible articles across entries, keeping the highest-scored
 * copy's metadata while preserving every matching entry's title and ID for filtering.
 */
export const aggregateUniqueArticles = (
  entries: readonly KnowledgeBaseEntry[],
  filterType: KnowledgeBaseSourceFilter = 'all',
): AggregatedArticle[] => {
  const buckets = new Map<string, AggregatedBucket>();

  for (const entry of entries) {
    if (filterType !== 'all' && entry.sourceType !== filterType) continue;
    for (const article of getVisibleEntryArticles(entry)) {
      recordVisibleArticle(buckets, entry, article);
    }
  }

  return Array.from(buckets.values(), ({ bestArticle, bestEntry, sourceTitles, sourceIds }) => ({
    ...aggregateArticle(bestArticle, bestEntry),
    sourceTitles,
    sourceIds,
  }));
};

/** Match an aggregated article against selected topic titles across all containing reports. */
export const matchesSelectedTopics = (
  article: AggregatedArticle,
  selectedTopics: readonly string[],
): boolean => {
  if (selectedTopics.length === 0) return true;
  const titles =
    article.sourceTitles && article.sourceTitles.length > 0
      ? article.sourceTitles
      : [article.sourceTitle];
  return titles.some((title) => selectedTopics.includes(title));
};

const matchesSearch = (article: AggregatedArticle, term: string): boolean => {
  if (!term) return true;
  return (
    article.title.toLowerCase().includes(term) ||
    article.authors.toLowerCase().includes(term) ||
    article.summary.toLowerCase().includes(term)
  );
};

const matchesTags = (article: AggregatedArticle, selectedTags: readonly string[]): boolean =>
  selectedTags.length === 0 || selectedTags.some((tag) => (article.customTags ?? []).includes(tag));

const matchesArticleTypes = (
  article: AggregatedArticle,
  selectedTypes: readonly string[],
): boolean => {
  if (selectedTypes.length === 0) return true;
  return article.articleType ? selectedTypes.includes(article.articleType) : false;
};

const matchesJournals = (
  article: AggregatedArticle,
  selectedJournals: readonly string[],
): boolean => selectedJournals.length === 0 || selectedJournals.includes(article.journal);

const matchesFacets = (article: AggregatedArticle, filter: KnowledgeBaseFilter): boolean =>
  matchesSelectedTopics(article, filter.selectedTopics) &&
  matchesTags(article, filter.selectedTags) &&
  matchesArticleTypes(article, filter.selectedArticleTypes) &&
  matchesJournals(article, filter.selectedJournals) &&
  (!filter.showOpenAccessOnly || article.isOpenAccess);

/** Filter and sort aggregated library articles using multi-report topic matching (#582). */
export const filterAndSortKbArticles = (
  uniqueArticles: readonly AggregatedArticle[],
  filter: KnowledgeBaseFilter,
  searchTerm: string,
  sortOrder: 'relevance' | 'newest',
): AggregatedArticle[] => {
  const term = searchTerm.toLowerCase();
  return uniqueArticles
    .filter((article) => matchesSearch(article, term) && matchesFacets(article, filter))
    .sort((a, b) =>
      sortOrder === 'newest'
        ? new Date(b.pubYear).getTime() - new Date(a.pubYear).getTime()
        : comparableScore(b) - comparableScore(a),
    );
};

/**
 * Toggle selection of every article on the current page by ID without dropping
 * selections from other pages (#582).
 */
export const togglePageSelection = (
  selectedPmids: readonly string[],
  pagePmids: readonly string[],
): string[] => {
  if (pagePmids.length === 0) return [...selectedPmids];
  const selectedSet = new Set(selectedPmids);
  if (pagePmids.every((id) => selectedSet.has(id))) {
    const pageSet = new Set(pagePmids);
    return selectedPmids.filter((id) => !pageSet.has(id));
  }
  const merged = [...selectedPmids];
  for (const id of pagePmids) {
    if (!selectedSet.has(id)) merged.push(id);
  }
  return merged;
};
