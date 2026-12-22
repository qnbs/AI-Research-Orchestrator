/**
 * Utility functions for the Non-AI Programmatic Research Engine.
 * Pure, testable helpers for tokenization, scoring, and normalization.
 */

import { ALL_STOPWORDS, EN_STOPWORDS, DE_STOPWORDS } from './stopwords';
import { AppError } from '../../lib/errors';

/** Tokenize text into meaningful tokens. */
export function tokenize(text: string, language: 'en' | 'de' | 'all' = 'all'): string[] {
  const stopwords =
    language === 'en' ? EN_STOPWORDS : language === 'de' ? DE_STOPWORDS : ALL_STOPWORDS;

  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 2 && !stopwords.has(t));
}

/** Simple Porter-like stemmer for English (lightweight, no external deps). */
export function stem(token: string): string {
  // Basic stemming rules for common scientific suffixes
  // Order matters: remove longer suffixes first
  let result = token;
  // Remove -tion, -sion, -ness, -ment, -ance, -ence
  result = result.replace(/(tion|sion|ness|ment|ance|ence)$/i, '');
  // Remove -ing (but keep for short words to avoid over-stemming)
  if (result.length > 5) {
    result = result.replace(/ing$/i, '');
  }
  // Remove -ies -> -y (studies -> study)
  result = result.replace(/ies$/i, 'y');
  // Remove -ed, -ly, -er, -est
  result = result.replace(/(ed|ly|er|est)$/i, '');
  // Remove -es, -s (plural markers)
  result = result.replace(/es$/i, '');
  result = result.replace(/s$/i, '');
  // Remove -ia -> -i
  result = result.replace(/ia$/i, 'i');
  return result;
}

/** Normalize text for comparison (lowercase, trim, normalize whitespace). */
export function normalizeText(text: string): string {
  return text.toLowerCase().trim().replace(/\s+/g, ' ');
}

/** Calculate term frequency in a document. */
export function termFrequency(term: string, tokens: string[]): number {
  const stemmed = stem(term.toLowerCase());
  const count = tokens.filter((t) => stem(t) === stemmed).length;
  return count / tokens.length;
}

/**
 * Lucene / Elasticsearch BM25+ IDF: ln(1 + (N − df + 0.5) / (df + 0.5)).
 * Always ≥ 0. The classic Robertson/Sparck-Jones ln((N − df + 0.5)/(df + 0.5))
 * and the previous ln(N / (1 + df)) both go negative when a term appears in
 * every document (df === N), which inverted BM25 contributions.
 */
export function inverseDocumentFrequency(
  _term: string,
  documentCount: number,
  totalDocuments: number,
): number {
  if (totalDocuments <= 0) return 0;
  const df = Math.min(Math.max(documentCount, 0), totalDocuments);
  return Math.log(1 + (totalDocuments - df + 0.5) / (df + 0.5));
}

/** BM25 scoring parameters. */
export interface Bm25Params {
  k1: number;
  b: number;
  avgDocLength: number;
}

/** Default BM25 parameters optimized for scientific abstracts. */
export const DEFAULT_BM25_PARAMS: Bm25Params = {
  k1: 1.2,
  b: 0.75,
  avgDocLength: 150,
};

/** Calculate BM25 score for a term in a document. */
export function bm25Score(
  termFreq: number,
  docLength: number,
  avgDocLength: number,
  idf: number,
  params: Bm25Params = DEFAULT_BM25_PARAMS,
): number {
  const k1 = params.k1;
  const b = params.b;
  const numerator = termFreq * (k1 + 1);
  const denominator = termFreq + k1 * (1 - b + b * (docLength / avgDocLength));
  return idf * (numerator / denominator);
}

/** Linear map of `score` onto 0–100 given an observed [min, max]. Equal range → 50. */
export function normalizeScore(score: number, min: number, max: number): number {
  if (max === min) return 50;
  return Math.max(0, Math.min(100, ((score - min) / (max - min)) * 100));
}

/**
 * Min-max map a result set onto the 0–100 display scale (relative rank, not a
 * calibrated probability). Uses a loop instead of `Math.min(...arr)` so large
 * corpora cannot overflow the call stack.
 */
export function relativeMinMaxScores(rawScores: readonly number[]): number[] {
  if (rawScores.length === 0) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const score of rawScores) {
    if (score < min) min = score;
    if (score > max) max = score;
  }
  return rawScores.map((score) => Math.round(normalizeScore(score, min, max)));
}

/** Calculate recency decay factor (newer = higher score). */
export function recencyDecayFactor(
  pubYear: string | number,
  currentYear: number = new Date().getFullYear(),
): number {
  const year = typeof pubYear === 'string' ? parseInt(pubYear, 10) : pubYear;
  if (isNaN(year)) return 0.5;
  const age = currentYear - year;
  // Exponential decay: 1.0 for current year, ~0.5 for 5 years, ~0.25 for 10 years
  return Math.exp(-age / 5);
}

/** Check if publication type indicates high-quality evidence. */
export function isHighQualityPubType(pubTypes: string[]): boolean {
  const highQualityTypes = [
    'systematic review',
    'meta-analysis',
    'randomized controlled trial',
    'clinical trial',
    'review',
    'clinical study',
  ];
  return pubTypes.some((pt) => highQualityTypes.some((hq) => pt.toLowerCase().includes(hq)));
}

/** Extract publication year from date string. */
export function extractYear(dateStr: string): number | null {
  const match = dateStr.match(/\d{4}/);
  return match ? parseInt(match[0], 10) : null;
}

/** Simple Jaccard similarity between two sets of tokens. */
export function jaccardSimilarity(tokens1: string[], tokens2: string[]): number {
  const set1 = new Set(tokens1.map((t) => stem(t)));
  const set2 = new Set(tokens2.map((t) => stem(t)));
  const intersection = [...set1].filter((t) => set2.has(t)).length;
  const union = new Set([...set1, ...set2]).size;
  return union === 0 ? 0 : intersection / union;
}

/** Cosine similarity between two token frequency maps. */
export function cosineSimilarity(
  freq1: Record<string, number>,
  freq2: Record<string, number>,
): number {
  const allTerms = new Set([...Object.keys(freq1), ...Object.keys(freq2)]);
  let dotProduct = 0;
  let magnitude1 = 0;
  let magnitude2 = 0;

  for (const term of allTerms) {
    const f1 = freq1[term] || 0;
    const f2 = freq2[term] || 0;
    dotProduct += f1 * f2;
    magnitude1 += f1 * f1;
    magnitude2 += f2 * f2;
  }

  if (magnitude1 === 0 || magnitude2 === 0) return 0;
  return dotProduct / (Math.sqrt(magnitude1) * Math.sqrt(magnitude2));
}

/** Punctuation followed by space, so "66.0%" stays whole; common abbreviations do not end one. */
const SENTENCE_BOUNDARY = /(?<=[.!?])(?<!\b(?:vs|al|cf|approx|e\.g|i\.e|fig)\.)\s+/i;

/** Split text into sentences (simple punctuation heuristic), keeping those over `minLength`. */
export function splitSentences(text: string, minLength: number = 20): string[] {
  if (!text?.trim()) return [];
  return text
    .replace(/\s+/g, ' ')
    .split(SENTENCE_BOUNDARY)
    .map((s) => s.trim())
    .filter((s) => s.length > minLength);
}

/** Stemmed tokens for a text, used for sentence-centrality/similarity scoring. */
export function stemmedTokens(text: string): string[] {
  return tokenize(text, 'en').map(stem);
}

function toFreqRecord(tokens: string[]): Record<string, number> {
  const freq: Record<string, number> = {};
  for (const t of tokens) freq[t] = (freq[t] ?? 0) + 1;
  return freq;
}

/** Cosine similarity between two raw token lists (bag-of-words term frequency). */
export function cosineBag(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  return cosineSimilarity(toFreqRecord(a), toFreqRecord(b));
}

/** Extract contiguous n-grams from tokenized text (no minimum length filter). */
export function ngrams(text: string, n: number): string[] {
  const tokens = tokenize(text, 'en');
  if (tokens.length < n) return [];
  const out: string[] = [];
  for (let i = 0; i <= tokens.length - n; i++) {
    out.push(tokens.slice(i, i + n).join(' '));
  }
  return out;
}

/** Jaccard similarity between two pre-built token sets (0-1). */
export function jaccardSets(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const t of a) {
    if (b.has(t)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

/** Throw a STREAM_ABORTED AppError if the signal has already fired. */
export function throwIfAborted(signal?: AbortSignal, message = 'Operation aborted'): void {
  if (signal?.aborted) {
    throw new AppError({ code: 'STREAM_ABORTED', message, retryable: false });
  }
}
