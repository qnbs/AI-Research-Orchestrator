/**
 * Author clustering, profiling, and field-suggestion for the Non-AI
 * Programmatic Research Engine. Groups publications by co-author overlap and
 * title-bigram similarity (more precise than a plain unigram fingerprint -
 * ported from `services/heuristics/authorDisambiguation.ts` during the
 * nonAi/heuristics consolidation, ADR 0009).
 */

import type { AuthorCluster, RankedArticle } from '../../types';
import { isSameAuthorIdentity, splitAuthorField } from '../../lib/authorIdentity';
import { tokenize, ngrams, jaccardSets, throwIfAborted } from './utils';
import { extractKeywordsFromText } from './keywordExtractor';

function parseAuthorList(authors: string | undefined): string[] {
  return splitAuthorField(authors).filter((author) => author.length > 1);
}

/**
 * Exact identity check for excluding the searched author from co-author lists.
 */
function isExcludedCoauthor(candidate: string, targetName: string): boolean {
  return isSameAuthorIdentity(candidate, targetName);
}

function affiliationTokens(article: Partial<RankedArticle>): Set<string> {
  // Affiliations are not always present; approximate via journal + title domain words
  return new Set(tokenize(`${article.journal ?? ''} ${article.title ?? ''}`, 'en'));
}

function matchedAuthorVariants(article: Partial<RankedArticle>, targetName: string): string[] {
  return parseAuthorList(article.authors).filter((name) => isSameAuthorIdentity(name, targetName));
}

function variantsHaveInternalConflict(variants: readonly string[]): boolean {
  for (let i = 0; i < variants.length; i++) {
    for (let j = i + 1; j < variants.length; j++) {
      if (!isSameAuthorIdentity(variants[i], variants[j])) return true;
    }
  }
  return false;
}

function variantsAreCompatible(
  incoming: readonly string[],
  clusterVariants: ReadonlySet<string>,
): boolean {
  if (incoming.length === 0 || clusterVariants.size === 0) return false;
  if (variantsHaveInternalConflict(incoming)) return false;
  for (const candidate of incoming) {
    for (const existing of clusterVariants) {
      if (!isSameAuthorIdentity(candidate, existing)) return false;
    }
  }
  return true;
}

function pickClusterDisplayName(authorName: string, variants: ReadonlySet<string>): string {
  const unique = Array.from(variants);
  if (unique.length === 0 || variantsHaveInternalConflict(unique)) return authorName;
  const longest = unique.reduce((best, current) => (current.length > best.length ? current : best));
  return longest.length >= authorName.length ? longest : authorName;
}

interface WorkingAuthorCluster {
  articles: Partial<RankedArticle>[];
  seeds: Set<string>;
  variants: Set<string>;
}

function buildArticleFingerprint(article: Partial<RankedArticle>, authorName: string): Set<string> {
  const coAuthors = parseAuthorList(article.authors).filter(
    (a) => !isExcludedCoauthor(a, authorName),
  );
  const titleGrams = new Set(ngrams(article.title ?? '', 2));
  const aff = affiliationTokens(article);
  return new Set([...coAuthors.map((c) => c.toLowerCase()), ...titleGrams, ...aff]);
}

function findBestCompatibleCluster(
  clusters: readonly WorkingAuthorCluster[],
  matched: readonly string[],
  fingerprint: Set<string>,
): number {
  let bestIdx = -1;
  let bestSim = 0;
  for (let i = 0; i < clusters.length; i++) {
    if (!variantsAreCompatible(matched, clusters[i].variants)) continue;
    const sim = jaccardSets(fingerprint, clusters[i].seeds);
    if (sim > bestSim) {
      bestSim = sim;
      bestIdx = i;
    }
  }
  return bestIdx >= 0 && bestSim >= 0.12 ? bestIdx : -1;
}

function summarizeAuthorCluster(authorName: string, cluster: WorkingAuthorCluster): AuthorCluster {
  const coFreq = new Map<string, number>();
  const topicBag = new Map<string, number>();
  for (const a of cluster.articles) {
    for (const co of parseAuthorList(a.authors)) {
      if (isExcludedCoauthor(co, authorName)) continue;
      coFreq.set(co, (coFreq.get(co) ?? 0) + 1);
    }
    for (const kw of extractKeywordsFromText(`${a.title ?? ''} ${a.summary ?? ''}`, 4)) {
      topicBag.set(kw, (topicBag.get(kw) ?? 0) + 1);
    }
  }

  const topCoAuthors = [...coFreq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([n]) => n);

  const coreTopics = [...topicBag.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([t]) => t);

  return {
    nameVariant: pickClusterDisplayName(authorName, cluster.variants),
    primaryAffiliation: 'Affiliation not available in local records',
    topCoAuthors,
    coreTopics,
    publicationCount: cluster.articles.length,
    pmids: cluster.articles.map((a) => a.pmid).filter((pmid): pmid is string => Boolean(pmid)),
  };
}

/**
 * Cluster publications by co-author overlap + title-bigram overlap (deterministic).
 * Never auto-merges publications whose concrete author name variants conflict
 * (e.g., "John Smith" vs "Jane Smith" or "Smith JA" vs "Smith JB" under "Smith J").
 */
export function disambiguateAuthorHeuristic(
  authorName: string,
  articles: Partial<RankedArticle>[],
  signal?: AbortSignal,
): AuthorCluster[] {
  throwIfAborted(signal);
  if (articles.length === 0) {
    return [
      {
        nameVariant: authorName,
        primaryAffiliation: 'Unknown (insufficient data)',
        topCoAuthors: [],
        coreTopics: [],
        publicationCount: 0,
        pmids: [],
      },
    ];
  }

  const clusters: WorkingAuthorCluster[] = [];

  for (const article of articles) {
    const matched = matchedAuthorVariants(article, authorName);
    const fingerprint = buildArticleFingerprint(article, authorName);
    const bestIdx = findBestCompatibleCluster(clusters, matched, fingerprint);

    if (bestIdx >= 0) {
      clusters[bestIdx].articles.push(article);
      for (const t of fingerprint) clusters[bestIdx].seeds.add(t);
      for (const variant of matched) clusters[bestIdx].variants.add(variant);
    } else {
      const seedVariants = variantsHaveInternalConflict(matched) ? [] : matched;
      clusters.push({ articles: [article], seeds: fingerprint, variants: new Set(seedVariants) });
    }
  }

  return clusters.map((c) => summarizeAuthorCluster(authorName, c));
}

/**
 * Career summary + concept frequencies + honest null metrics when data is thin.
 */
export function generateAuthorProfileHeuristic(
  authorName: string,
  articles: Partial<RankedArticle>[],
  signal?: AbortSignal,
): {
  careerSummary: string;
  coreConcepts: { concept: string; frequency: number }[];
} {
  throwIfAborted(signal);
  const years = articles
    .map((a) => parseInt(a.pubYear ?? '', 10))
    .filter((y) => Number.isFinite(y) && y >= 1000 && y <= 2100)
    .sort((a, b) => a - b);

  const conceptFreq = new Map<string, number>();
  for (const a of articles) {
    for (const kw of extractKeywordsFromText(`${a.title ?? ''} ${a.summary ?? ''}`, 5)) {
      conceptFreq.set(kw, (conceptFreq.get(kw) ?? 0) + 1);
    }
  }
  const coreConcepts = [...conceptFreq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([concept, frequency]) => ({ concept, frequency }));

  const yearSpan =
    years.length > 0 ? `${years[0]}–${years[years.length - 1]}` : 'an unspecified period';
  const journals = [...new Set(articles.map((a) => a.journal).filter(Boolean))].slice(0, 5);

  const careerSummary = [
    `## Career overview (Heuristic mode)`,
    ``,
    `Local analysis of **${articles.length}** publication record(s) attributed to **${authorName}** spanning ${yearSpan}.`,
    journals.length ? `Frequent venues: ${journals.join('; ')}.` : '',
    coreConcepts.length
      ? `Recurring concepts: ${coreConcepts
          .slice(0, 5)
          .map((c) => c.concept)
          .join(', ')}.`
      : 'Insufficient title/abstract text to extract core concepts.',
    ``,
    `*Citation-based metrics (h-index, total citations) require external citation graphs and are returned as null in heuristic mode.*`,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    careerSummary,
    coreConcepts,
  };
}

/**
 * Without a connected AI provider, do not fabricate or return placeholder researchers.
 */
export function suggestAuthorsHeuristic(
  _fieldOfStudy: string,
  signal?: AbortSignal,
): { name: string; description: string }[] {
  throwIfAborted(signal);
  return [];
}

/**
 * Basic publication-count/relevance/venue stats for an author (no external citation data).
 */
export function getAuthorProfileSummary(
  _authorName: string,
  articles: RankedArticle[],
): {
  totalPapers: number;
  avgRelevance: number;
  topVenue: string;
  recentActivity: number;
} {
  const totalPapers = articles.length;
  const avgRelevance =
    articles.reduce((sum, a) => sum + (a.relevanceScore ?? 0), 0) / totalPapers || 0;
  const venueCounts = new Map<string, number>();
  for (const a of articles) {
    if (a.journal) {
      venueCounts.set(a.journal, (venueCounts.get(a.journal) ?? 0) + 1);
    }
  }
  const topVenue = [...venueCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Unknown';
  const currentYear = new Date().getFullYear();
  const recentActivity = articles.filter((a) => {
    const year = parseInt(a.pubYear, 10);
    return year >= currentYear - 2;
  }).length;

  return {
    totalPapers,
    avgRelevance,
    topVenue,
    recentActivity,
  };
}
