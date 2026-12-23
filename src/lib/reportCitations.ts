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
    value: '\\d{4}\\.\\d+(?:v\\d+)?|[a-z-]+(?:\\.[a-z]+)?/\\d{7}',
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

/** Drops sentence punctuation from the end of a value, unless the corpus knows it with it. */
const trimValue = (type: SourceType, value: string, index: CitationIndex): string => {
  const shortest = value.replace(/[.):]+$/, '');
  let candidate = value;
  while (candidate !== shortest && !findCitedArticle(index, toKey(type, candidate))) {
    candidate = candidate.slice(0, -1);
  }
  return candidate;
};

const toMatch = (
  type: SourceType,
  match: RegExpExecArray | null,
  index: CitationIndex,
): CitationMatch | null => {
  if (!match) return null;
  const value = trimValue(type, match[1], index);
  const length = match[0].length - (match[1].length - value.length);
  return { type, key: toKey(type, value), length };
};

const readLabelled = (text: string, index: CitationIndex): CitationMatch | null => {
  for (const { type, labelled } of LABELLED) {
    const match = toMatch(type, labelled.exec(text), index);
    if (match) return match;
  }
  return null;
};

/** A short number is more likely a year or a count, and a demo ID can be any word. */
const looksLikeIdentifier = ({ type, key }: CitationMatch): boolean =>
  type !== 'demo' && !/^\d{1,4}$/.test(key);

/** Reads a value that repeats no label, as in "PMID: 1, 2". */
const readBare = (
  text: string,
  type: SourceType,
  index: CitationIndex,
  bracketed: boolean,
): CitationMatch | null => {
  const pattern = LABELLED.find((entry) => entry.type === type)?.bare;
  const match = toMatch(type, pattern?.exec(text) ?? null, index);
  if (!match || findCitedArticle(index, match.key)) return match;
  // "PMID 123, 45 patients": outside of brackets only the corpus can tell.
  return bracketed && looksLikeIdentifier(match) ? match : null;
};

/** Reads identifiers up to the first text that is none. */
const readList = (text: string, index: CitationIndex, bracketed: boolean): CitationRun | null => {
  let current = readLabelled(text, index);
  if (!current) return null;
  const keys: string[] = [];
  let end = 0;
  let separator = '';
  while (current) {
    keys.push(current.key);
    end += separator.length + current.length;
    separator = SEPARATOR.exec(text.slice(end))?.[0] ?? '';
    if (!separator) break;
    const rest = text.slice(end + separator.length);
    current = readLabelled(rest, index) ?? readBare(rest, current.type, index, bracketed);
  }
  return { raw: text.slice(0, end), keys };
};

/** Index of the next possible citation in the text, or -1. */
export const findCitationStart = (text: string): number => text.search(CITATION_START);

/** Reads the citation, or the list of citations, at the start of the text. */
export const readCitationRun = (text: string, index: CitationIndex): CitationRun | null => {
  const open = /^[[(]/.exec(text)?.[0];
  if (!open) return readList(text, index, false);

  const list = readList(text.slice(1), index, true);
  if (!list) return null;
  const end = 1 + list.raw.length;
  const close = open === '[' ? ']' : ')';
  // Other text inside the brackets, or a Markdown link: leave the brackets alone.
  if (text[end] !== close || text[end + 1] === '(') return null;
  return { raw: text.slice(0, end + 1), keys: list.keys };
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
