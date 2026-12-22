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

/** Shorter titles ("Editorial", "Letter to the editor") do not identify a work. */
const MIN_TITLE_WORDS = 5;

/** Comparable title: case, punctuation and spacing are cosmetic, symbols are not. */
function titleKey(title: string): string | undefined {
  const words = title
    .toLowerCase()
    // Keep symbols and "%": "BMI < 25" and "BMI > 25" are different works.
    .replace(/[^\p{L}\p{N}\p{S}%\s]+/gu, ' ')
    .trim();
  if (words.split(/\s+/).length < MIN_TITLE_WORDS) return undefined;
  return words.replace(/\s*([\p{S}%])\s*/gu, '$1').replace(/\s+/g, ' ');
}

function workKeys(article: Partial<RankedArticle>): string[] {
  const doi = normalizeDoi(
    article.doi ?? (article.articleId?.type === 'doi' ? article.articleId.value : undefined),
  );
  const title = titleKey(article.title ?? '');
  return [doi && `doi:${doi}`, title && `title:${title}`].filter((key): key is string =>
    Boolean(key),
  );
}

/**
 * The candidates that are neither among the known works (matched by DOI, then
 * by a distinctive title) nor repeated among themselves. Known works win.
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
