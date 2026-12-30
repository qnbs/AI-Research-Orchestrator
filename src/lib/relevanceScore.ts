/**
 * Display-scale relevance helpers.
 *
 * RankedArticle.relevanceScore is an integer 0–100 (never a 0–1 fraction).
 * Heuristic ranking min-maxes BM25+ feature mix within the current result set —
 * it is a relative rank, not a calibrated probability.
 */

import type { RankedArticle } from '../types';

type Rated = Pick<RankedArticle, 'relevanceScore' | 'relevanceScale'>;

export const isRated = ({ relevanceScale }: Rated): boolean => relevanceScale !== 'none';

/** A run that stopped before the ranking found articles, but rated none of them. */
export const isNothingRated = (articles: readonly Rated[]): boolean =>
  articles.length > 0 && !articles.some(isRated);

/** The score for comparing and sorting: an article that was never rated is below every rating. */
export const comparableScore = (article: Rated): number =>
  isRated(article) ? article.relevanceScore : -1;

/** The mean of all ratings; `null` when nothing was rated, which is not the same as 0. */
export function averageScore(articles: readonly Rated[]): number | null {
  const rated = articles.filter(isRated);
  if (rated.length === 0) return null;
  return rated.reduce((sum, { relevanceScore }) => sum + relevanceScore, 0) / rated.length;
}

export type RelevanceBand = 'high' | 'medium' | 'possible' | 'low';

/** Thresholds on the 0–100 display scale. */
export const RELEVANCE_BAND_THRESHOLDS = {
  high: 85,
  medium: 70,
  possible: 50,
  /** Amber accent below "possible"; below this is a non-semantic bar. */
  accent: 30,
} as const;

/** Map a 0–100 display score to a high / medium / possible / low band. */
export function relevanceBand(score: number): RelevanceBand {
  if (score >= RELEVANCE_BAND_THRESHOLDS.high) return 'high';
  if (score >= RELEVANCE_BAND_THRESHOLDS.medium) return 'medium';
  if (score >= RELEVANCE_BAND_THRESHOLDS.possible) return 'possible';
  return 'low';
}

/** Honest chat phrasing: relative rank, not a calibrated /100 probability. */
export function formatRelativeRelevanceScore(score: number): string {
  return `relative score ${score} (this result set)`;
}

/** Shared ring/text colors so the score ring matches Knowledge Base bands. */
export function relevanceBandChrome(score: number): { textClass: string; ringColor: string } {
  const band = relevanceBand(score);
  if (band === 'high') return { textClass: 'text-success', ringColor: 'var(--color-success)' };
  if (band === 'medium') return { textClass: 'text-info', ringColor: 'var(--color-info)' };
  if (band === 'possible') return { textClass: 'text-warning', ringColor: 'var(--color-warning)' };
  return { textClass: 'text-danger', ringColor: 'var(--color-danger)' };
}
