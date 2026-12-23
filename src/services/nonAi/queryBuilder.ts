/**
 * Query Builder for the Non-AI Programmatic Research Engine.
 * Constructs PubMed E-utilities queries using MeSH terms and Boolean logic.
 * Concept extraction lives in `queryConcepts.ts`.
 */

import { assertValidPubMedQuery } from '../../lib/pubmedQueryValidator';
import type { BuiltQuery } from './types';
import { buildQuerySteps } from './queryBroadening';
import { buildQueryConcepts } from './queryConcepts';
import type { TranslatedTopic } from './germanTerms';
import { readTopic } from './topicWords';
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

const explainTranslation = ({ translated, untranslated }: TranslatedTopic): string[] => [
  ...(translated.length > 0
    ? [`Translated: ${translated.map(({ from, to }) => `${from} → ${to}`).join(', ')}.`]
    : []),
  ...(untranslated.length > 0
    ? [`Left out, no English translation known: ${untranslated.join(', ')}.`]
    : []),
];

/**
 * The queries for a topic from strict to wide. The first requires every concept; the
 * others are meant for a topic that finds little. All of them keep the form's filters.
 */
export function buildQueryLadder(topic: string, options: QueryBuildOptions = {}): BuiltQuery[] {
  const translation = readTopic(topic);
  const { words, untranslated, unverified } = translation;
  const { concepts, meshTerms, expandedTerms } = buildQueryConcepts(words);

  // A topic made only of grammar words is searched as the phrase it is.
  if (concepts.length === 0) {
    const label = [...words, ...untranslated].join(' ');
    concepts.push({ clause: `"${label}"[Title/Abstract]`, label, joinedToPrevious: false });
  }

  const filters = filterClauses(options);
  const explanation = [
    explainQuery({ meshTerms, expandedTerms }, options),
    ...explainTranslation(translation),
  ].join(' ');
  const wordNotes = {
    ...(untranslated.length > 0 ? { untranslated } : {}),
    ...(unverified.length > 0 ? { unverified } : {}),
  };
  const queries = buildQuerySteps(concepts).map((step) => ({
    query:
      filters.length > 0 ? `(${step.expression}) AND (${filters.join(' AND ')})` : step.expression,
    explanation: step.explanation
      ? `Wider search, because the one before found few articles: ${step.explanation}.`
      : explanation,
    meshTerms,
    expandedTerms,
    ...wordNotes,
  }));

  return queries
    .filter(({ query }, index) => index === 0 || fitsRequest(query))
    .map((built) => {
      assertValidPubMedQuery(built.query);
      return built;
    });
}

const fitsRequest = (query: string): boolean =>
  encodeURIComponent(query).length <= MAX_ENCODED_QUERY;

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
