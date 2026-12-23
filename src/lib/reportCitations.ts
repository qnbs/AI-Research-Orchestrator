/**
 * Finds the citations in a report text and matches them with the report's own articles.
 * Display only: the stored text stays as it is, and an identifier that is not in the
 * corpus is reported as unknown, never resolved to a guess.
 */

import type { RankedArticle, SourceIdentifier } from '../types';
import { canonicalArticleKey, resolveArticleId } from './sourceIdentifier';

export interface CitedSource {
  /** Position in the reference list, starting at 1 in the order of first citation. */
  number: number;
  article: RankedArticle;
}

export interface CitationRun {
  /** The matched text, including brackets that enclose nothing but citations. */
  raw: string;
  keys: string[];
}

export type CitationIndex = ReadonlyMap<string, RankedArticle>;

type SourceType = SourceIdentifier['type'];

const PREFIXED_KEY = '(?:arxiv|doi|pmcid|demo):[^\\s,;\\]]+';

/** How each identifier is written in a report: `[PMID: 1]`, `[DOI: 10.1/x]`, `[PMCID: PMC1]`. */
const PATTERNS: readonly { type: SourceType; label: string; value: string }[] = [
  { type: 'pmid', label: 'PMIDs?[:\\s#]*', value: `\\d+|${PREFIXED_KEY}` },
  { type: 'pmcid', label: 'PMCIDs?[:\\s#]*', value: '(?:PMC)?\\d+' },
  { type: 'doi', label: 'DOIs?[:\\s]+', value: '10\\.[^\\s,;\\]]+' },
  {
    type: 'arxiv',
    label: 'arXiv(?: IDs?)?[:\\s]+',
    value: '\\d{4}\\.\\d{4,5}(?:v\\d+)?|[a-z-]+(?:\\.[a-z]+)?/\\d{7}',
  },
  { type: 'demo', label: 'Demo IDs?:\\s*', value: '[^\\s,;\\]]+' },
];

const LABELLED = PATTERNS.map(({ type, label, value }) => ({
  type,
  labelled: new RegExp(`^${label}(${value})`, 'i'),
  bare: new RegExp(`^(${value})`, 'i'),
}));
const SEPARATOR = /^\s*(?:[,;&]|and\b|und\b)\s*/i;
const CITATION_START = new RegExp(
  `[[(]?\\b(?:${PATTERNS.map(({ label, value }) => `${label}(?:${value})`).join('|')})`,
  'i',
);

interface CitationMatch {
  type: SourceType;
  key: string;
  length: number;
}

/** All keys under which the text may cite an article. */
export const buildCitationIndex = (articles: readonly RankedArticle[]): CitationIndex => {
  const index = new Map<string, RankedArticle>();
  for (const article of articles) {
    for (const key of [article.pmid, canonicalArticleKey(resolveArticleId(article))]) {
      const normalized = key.trim().toLowerCase();
      if (normalized && !index.has(normalized)) index.set(normalized, article);
    }
  }
  return index;
};

export const findCitedArticle = (index: CitationIndex, key: string): RankedArticle | undefined =>
  index.get(key.toLowerCase());

const toKey = (type: SourceType, value: string): string =>
  type === 'pmid' ? value : canonicalArticleKey({ type, value });

/** Reads one identifier; sentence punctuation at its end counts only if the corpus knows it. */
const readIdentifier = (
  text: string,
  index: CitationIndex,
  continued?: SourceType,
): CitationMatch | null => {
  for (const { type, labelled, bare } of LABELLED) {
    const match = labelled.exec(text) ?? (type === continued ? bare.exec(text) : null);
    if (!match) continue;
    const value = match[1];
    const shortest = value.replace(/[.):]+$/, '');
    let candidate = value;
    while (candidate !== shortest && !findCitedArticle(index, toKey(type, candidate))) {
      candidate = candidate.slice(0, -1);
    }
    const key = toKey(type, candidate);
    // "PMID 123, 45 patients": a value without its label counts only if the corpus knows it.
    if (!labelled.test(text) && !findCitedArticle(index, key)) return null;
    return { type, key, length: match[0].length - (value.length - candidate.length) };
  }
  return null;
};

/** Index of the next possible citation in the text, or -1. */
export const findCitationStart = (text: string): number => text.search(CITATION_START);

/** Reads the citation, or the list of citations, at the start of the text. */
export const readCitationRun = (text: string, index: CitationIndex): CitationRun | null => {
  const open = /^[[(]/.exec(text)?.[0] ?? '';
  const first = readIdentifier(text.slice(open.length), index);
  if (!first) return null;

  const keys = [first.key];
  let end = open.length + first.length;
  let { type } = first;

  for (;;) {
    const separator = SEPARATOR.exec(text.slice(end));
    if (!separator) break;
    const next = readIdentifier(text.slice(end + separator[0].length), index, type);
    if (!next) break;
    keys.push(next.key);
    type = next.type;
    end += separator[0].length + next.length;
  }

  if (!open) return { raw: text.slice(0, end), keys };
  const close = open === '[' ? ']' : ')';
  // Other text inside the brackets, or a Markdown link: leave the brackets alone.
  if (text[end] !== close || text[end + 1] === '(') return null;
  return { raw: text.slice(0, end + 1), keys };
};

/** Numbers the articles behind the keys in the order of their first citation. */
export const numberCitedSources = (keys: Iterable<string>, index: CitationIndex): CitedSource[] => {
  const cited = new Set<RankedArticle>();
  for (const key of keys) {
    const article = findCitedArticle(index, key);
    if (article) cited.add(article);
  }
  return [...cited].map((article, position) => ({ number: position + 1, article }));
};
