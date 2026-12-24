/**
 * Query Builder for the Non-AI Programmatic Research Engine.
 * Constructs PubMed E-utilities queries using MeSH terms and Boolean logic.
 * Concept extraction lives in `queryConcepts.ts`.
 */

import { assertValidPubMedQuery } from '../../lib/pubmedQueryValidator';
import type { BuiltQuery } from './types';
import { buildQuerySteps, type QueryStep } from './queryBroadening';
import { buildQueryConcepts } from './queryConcepts';
import { searchWords } from './searchWords';
import { normalizeText } from './utils';

/** PubMed filter for articles with free full text (PMC or publisher). Not identical to all OA definitions. */
export const FREE_FULL_TEXT_FILTER = 'free full text[filter]';

/** Query building options. */
export interface QueryBuildOptions {
  /** Minimum publication year (optional). */
  minYear?: number;
  /** Maximum publication year (optional). */
  maxYear?: number;
  /** Require open access only. */
  openAccessOnly?: boolean;
  /** Include publication types filter. */
  publicationTypes?: string[];
  /** Language filter (default: 'english'). */
  language?: string;
}

/** NCBI answers longer GET requests with "414 URI Too Long". */
const MAX_ENCODED_QUERY = 3500;

const fitsRequest = (query: string): boolean =>
  encodeURIComponent(query).length <= MAX_ENCODED_QUERY;

const checked = (built: BuiltQuery): BuiltQuery => {
  assertValidPubMedQuery(built.query);
  return built;
};

/** The form's filters as PubMed clauses. */
function filterClauses(options: QueryBuildOptions): string[] {
  const filters: string[] = [];
  if (options.language && options.language !== 'all') {
    filters.push(`"${options.language}"[Language]`);
  }
  if (options.minYear || options.maxYear) {
    const min = options.minYear || 1900;
    const max = options.maxYear || new Date().getFullYear();
    filters.push(`("${min}"[Date - Publication] : "${max}"[Date - Publication])`);
  }
  if (options.publicationTypes && options.publicationTypes.length > 0) {
    const ptParts = options.publicationTypes.map((pt) => `"${pt}"[Publication Type]`);
    filters.push(`(${ptParts.join(' OR ')})`);
  }
  // Free full text filter (closest supported PubMed semantics for "open access")
  if (options.openAccessOnly) {
    filters.push(FREE_FULL_TEXT_FILTER);
  }
  return filters;
}

function explainQuery(
  { meshTerms, expandedTerms }: Pick<BuiltQuery, 'meshTerms' | 'expandedTerms'>,
  options: QueryBuildOptions,
): string {
  const parts: string[] = [];
  if (meshTerms.length > 0) {
    parts.push(`MeSH terms: ${meshTerms.join(', ')}`);
  }
  if (expandedTerms.length > 0) {
    parts.push(`Expanded synonyms: ${expandedTerms.slice(0, 5).join(', ')}`);
  }
  if (options.minYear || options.maxYear) {
    parts.push(`Date range: ${options.minYear || 'any'}–${options.maxYear || 'present'}`);
  }
  if (options.openAccessOnly) {
    parts.push('Free full text filter (PubMed: articles with free full text on PMC or publisher)');
  }
  return parts.length > 0
    ? `Query built with: ${parts.join('; ')}.`
    : 'Query built using title/abstract search.';
}

/**
 * The queries for a topic from strict to wide. The first requires every concept; the
 * others are meant for a topic that finds little. All of them keep the form's filters.
 */
export function buildQueryLadder(topic: string, options: QueryBuildOptions = {}): BuiltQuery[] {
  const { concepts, meshTerms, expandedTerms } = buildQueryConcepts(topic);

  // A topic made only of grammar words is searched as the phrase it is.
  if (concepts.length === 0) {
    const label = searchWords(topic).join(' ');
    concepts.push({ clause: `"${label}"[Title/Abstract]`, label, joinedToPrevious: false });
  }

  const filters = filterClauses(options);
  const withFilters = (expression: string): string =>
    filters.length > 0 ? `(${expression}) AND (${filters.join(' AND ')})` : expression;
  const [strict, ...wider] = buildQuerySteps(concepts, MAX_ENCODED_QUERY);
  if (strict && !fitsRequest(withFilters(strict.expression))) {
    const labels = concepts.map(({ label }) => `"${label}"[Title/Abstract]`);
    return [
      checked({
        query: withFilters(`(${labels.join(' AND ')})`),
        explanation: 'Long topic: every term is searched in title and abstract, without synonyms.',
        meshTerms: [],
        expandedTerms: [],
      }),
    ];
  }

  const explanation = explainQuery({ meshTerms, expandedTerms }, options);
  const queries = [strict as QueryStep, ...wider].map((step) => ({
    query: withFilters(step.expression),
    explanation: step.explanation
      ? `Wider search, because the one before found few articles: ${step.explanation}.`
      : explanation,
    meshTerms,
    expandedTerms,
  }));

  return queries.filter(({ query }) => fitsRequest(query)).map(checked);
}

/**
 * Build a PubMed query from a research topic.
 * Uses MeSH lookup, synonym expansion, and Boolean construction.
 */
export function buildQuery(topic: string, options: QueryBuildOptions = {}): BuiltQuery {
  return buildQueryLadder(topic, options)[0] as BuiltQuery;
}

/**
 * Build multiple queries for a research topic (for broader coverage).
 */
export function buildMultipleQueries(topic: string, count = 3): BuiltQuery[] {
  const queries: BuiltQuery[] = [];

  // Primary query with MeSH
  queries.push(buildQuery(topic, { publicationTypes: ['review', 'systematic review'] }));

  // Secondary query without MeSH restriction
  queries.push(buildQuery(topic, { minYear: new Date().getFullYear() - 5 }));

  // Tertiary query with broader terms
  queries.push(buildQuery(topic, { language: 'english' }));

  return queries.slice(0, count);
}

/**
 * Extract key phrases from a topic for query expansion.
 */
export function extractPhrases(topic: string): string[] {
  const phrases: string[] = [];
  const normalized = normalizeText(topic);

  // Look for quoted phrases
  const quotedMatches = normalized.match(/"([^"]+)"/g);
  if (quotedMatches) {
    phrases.push(...quotedMatches.map((m) => m.replace(/"/g, '')));
  }

  // Look for multi-word terms (capitalized or known patterns)
  const words = normalized.split(/\s+/);
  for (let i = 0; i < words.length - 1; i++) {
    const phrase = `${words[i]} ${words[i + 1]}`;
    if (phrase.length > 5) {
      phrases.push(phrase);
    }
  }

  return [...new Set(phrases)];
}
