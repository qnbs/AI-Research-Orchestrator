/**
 * The same work can arrive from PubMed and from a preprint server. Counting it
 * twice would inflate the source count, the ranking and the methods overview.
 */
import type { RankedArticle } from '../types';

/** DOI without resolver prefix, lower-cased (DOIs are case-insensitive). */
export function normalizeDoi(doi: string | undefined): string {
  return (doi ?? '')
    .trim()
    .toLowerCase()
    .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:)/, '');
}

function workKeys(article: Partial<RankedArticle>): string[] {
  const doi = normalizeDoi(
    article.doi ?? (article.articleId?.type === 'doi' ? article.articleId.value : undefined),
  );
  const title = (article.title ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  return [doi && `doi:${doi}`, title && `title:${title}`].filter((key): key is string =>
    Boolean(key),
  );
}

/**
 * The candidates that are neither among the known works (matched by DOI, then
 * title) nor repeated among themselves. Known works win.
 */
export function newWorksOnly<T extends Partial<RankedArticle>>(
  known: readonly Partial<RankedArticle>[],
  candidates: readonly T[],
): T[] {
  const seen = new Set(known.flatMap(workKeys));
  return candidates.filter((candidate) => {
    const keys = workKeys(candidate);
    if (keys.some((key) => seen.has(key))) return false;
    for (const key of keys) seen.add(key);
    return true;
  });
}
