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
import { canonicalArticleKey, parseLegacyArticleKey, resolveArticleId } from './sourceIdentifier';

export type KnowledgeBaseSourceFilter = 'all' | 'research' | 'author' | 'journal';

/** List view switches from pagination to virtual scroll at or above this article count. */
export const KB_LIST_VIRTUAL_THRESHOLD = 30;

/** Stable canonical key used to hide or deduplicate an article across entries. */
export const articleVisibilityKey = (article: RankedArticle): string =>
  canonicalArticleKey(resolveArticleId(article));

/** Canonicalize an arbitrary raw or legacy article identifier key (e.g. `pmid:100` -> `100`). */
export const canonicalizeArticleKey = (rawKey: string): string => {
  const trimmed = rawKey.trim().replace(/^pmid:\s*/i, '');
  if (!trimmed) return '';
  return canonicalArticleKey(parseLegacyArticleKey(trimmed));
};

/** Deduplicate and canonicalize a list of hidden article keys. */
export const normalizeHiddenArticleKeys = (keys: readonly string[] | undefined): string[] => {
  if (!keys || keys.length === 0) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const key of keys) {
    if (typeof key !== 'string') continue;
    const canonical = canonicalizeArticleKey(key);
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    normalized.push(canonical);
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
  const hidden = normalizeHiddenArticleKeys(entry.hiddenArticleKeys);
  if (hidden.length === 0) return articles;
  const hiddenSet = new Set(hidden);
  return articles.filter((article) => !hiddenSet.has(articleVisibilityKey(article)));
};

function appendUnique(list: string[], value: string): string[] {
  return !value || list.includes(value) ? list : [...list, value];
}

/** Return topic labels associated with an entry (original research topic + display title). */
export const entryTopicLabels = (entry: KnowledgeBaseEntry): string[] => {
  const labels: string[] = [];
  if (entry.sourceType === 'research' && entry.input?.researchTopic) {
    labels.push(entry.input.researchTopic);
  }
  return appendUnique(labels, entry.title);
};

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
  const labels = entryTopicLabels(entry);
  const existing = buckets.get(key);
  if (!existing) {
    buckets.set(key, {
      bestArticle: article,
      bestEntry: entry,
      sourceTitles: labels,
      sourceIds: [entry.id],
    });
    return;
  }
  for (const label of labels) {
    existing.sourceTitles = appendUnique(existing.sourceTitles, label);
  }
  existing.sourceIds = appendUnique(existing.sourceIds, entry.id);
  if (comparableScore(article) > comparableScore(existing.bestArticle)) {
    existing.bestArticle = article;
    existing.bestEntry = entry;
  }
}

/**
 * Aggregate unique visible articles across entries, keeping the highest-scored
 * copy's metadata while preserving every matching entry's topic labels and IDs.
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
    (article.title ?? '').toLowerCase().includes(term) ||
    (article.authors ?? '').toLowerCase().includes(term) ||
    (article.summary ?? '').toLowerCase().includes(term)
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

/** Whether every currently displayed article ID is already selected. */
export const areAllDisplayedSelected = (
  selectedPmids: readonly string[],
  displayedPmids: readonly string[],
): boolean => {
  if (displayedPmids.length === 0) return false;
  const selectedSet = new Set(selectedPmids);
  return displayedPmids.every((id) => selectedSet.has(id));
};

/**
 * Toggle selection of every displayed article by ID without dropping
 * selections from other pages (#582).
 */
export const togglePageSelection = (
  selectedPmids: readonly string[],
  pagePmids: readonly string[],
): string[] => {
  if (pagePmids.length === 0) return [...selectedPmids];
  if (areAllDisplayedSelected(selectedPmids, pagePmids)) {
    const pageSet = new Set(pagePmids);
    return selectedPmids.filter((id) => !pageSet.has(id));
  }
  const selectedSet = new Set(selectedPmids);
  const merged = [...selectedPmids];
  for (const id of pagePmids) {
    if (!selectedSet.has(id)) merged.push(id);
  }
  return merged;
};

const matchesTargetKey = (article: RankedArticle, rawTarget: string, canonicalTarget: string) =>
  article.pmid === rawTarget ||
  (canonicalTarget.length > 0 && articleVisibilityKey(article) === canonicalTarget);

/** Build library-only tag updates without mutating saved historical report snapshots (#582). */
export const buildLibraryTagUpdates = (
  entries: readonly KnowledgeBaseEntry[],
  pmid: string,
  newTags: string[],
): Array<{ id: string; changes: Partial<KnowledgeBaseEntry> }> => {
  const targetKey = canonicalizeArticleKey(pmid);
  const updates: Array<{ id: string; changes: Partial<KnowledgeBaseEntry> }> = [];
  for (const entry of entries) {
    let changed = false;
    const articles = (entry.articles ?? []).map((article) => {
      if (!matchesTargetKey(article, pmid, targetKey)) return article;
      changed = true;
      return { ...article, customTags: newTags };
    });
    if (changed) updates.push({ id: entry.id, changes: { articles } });
  }
  return updates;
};

const buildHideTargetSet = (pmids: readonly string[]): Set<string> => {
  const targets = new Set<string>();
  for (const id of pmids) {
    targets.add(id);
    const canonical = canonicalizeArticleKey(id);
    if (canonical) targets.add(canonical);
  }
  return targets;
};

/** Build non-destructive hide updates for matching visible articles across entries (#582). */
export const buildHideArticleUpdates = (
  entries: readonly KnowledgeBaseEntry[],
  pmids: readonly string[],
): Array<{ id: string; changes: Partial<KnowledgeBaseEntry> }> => {
  const targets = buildHideTargetSet(pmids);
  const updates: Array<{ id: string; changes: Partial<KnowledgeBaseEntry> }> = [];
  for (const entry of entries) {
    const matchedKeys = getVisibleEntryArticles(entry)
      .filter((article) => targets.has(article.pmid) || targets.has(articleVisibilityKey(article)))
      .map(articleVisibilityKey);
    if (matchedKeys.length === 0) continue;
    updates.push({
      id: entry.id,
      changes: {
        hiddenArticleKeys: appendHiddenArticleKeys(entry.hiddenArticleKeys, matchedKeys),
      },
    });
  }
  return updates;
};

const cleanImportedTags = (raw: unknown): string[] | null => {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((tag): tag is string => typeof tag === 'string')
    .map((tag) => tag.trim())
    .filter(Boolean);
};

/** Preserve library-level customTags from imported entries without altering report snapshots. */
export const mergeImportedLibraryTags = (
  rankedArticles: readonly RankedArticle[],
  sourceLibraryArticles: readonly RankedArticle[],
): RankedArticle[] => {
  const tagsByKey = new Map<string, string[]>();
  for (const article of sourceLibraryArticles) {
    const cleaned = cleanImportedTags(article.customTags);
    if (cleaned) tagsByKey.set(articleVisibilityKey(article), cleaned);
  }
  if (tagsByKey.size === 0) return [...rankedArticles];
  return rankedArticles.map((article) => {
    const importedTags = tagsByKey.get(articleVisibilityKey(article));
    return importedTags ? { ...article, customTags: importedTags } : article;
  });
};

/** Normalize and canonicalize `hiddenArticleKeys` on an imported entry, omitting empty arrays. */
export const withNormalizedHiddenKeys = <T extends KnowledgeBaseEntry>(entry: T): T => {
  const normalized = normalizeHiddenArticleKeys(entry.hiddenArticleKeys);
  if (normalized.length > 0) return { ...entry, hiddenArticleKeys: normalized };
  if (!('hiddenArticleKeys' in entry)) return entry;
  const copy = { ...entry };
  delete copy.hiddenArticleKeys;
  return copy;
};
