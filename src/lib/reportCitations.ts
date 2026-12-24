/**
 * Finds the citations in a report text and matches them with the report's own articles.
 * The report view and the PDF number their citations and build their reference list here.
 * Display only: the stored text stays as it is, and an identifier that is not in the
 * corpus is reported as unknown, never resolved to a guess.
 */

import { Marked, type Token, type TokenizerAndRendererExtension, type Tokens } from 'marked';
import type { RankedArticle, SourceIdentifier } from '../types';
import {
  articleExternalUrl,
  canonicalArticleKey,
  formatLegacyArticleKeyLabel,
  resolveArticleId,
} from './sourceIdentifier';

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

/** What an article needs so that citations can be matched with it. */
type Citable = Pick<RankedArticle, 'pmid' | 'articleId'>;

export type CitationIndex<T = RankedArticle> = ReadonlyMap<string, T>;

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
export const buildCitationIndex = <T extends Citable>(articles: readonly T[]): CitationIndex<T> => {
  const index = new Map<string, T>();
  for (const article of articles) {
    for (const key of [article.pmid, canonicalArticleKey(resolveArticleId(article))]) {
      const normalized = key.trim().toLowerCase();
      if (normalized && !index.has(normalized)) index.set(normalized, article);
    }
  }
  return index;
};

export const findCitedArticle = <T>(index: CitationIndex<T>, key: string): T | undefined =>
  index.get(key.toLowerCase());

const toKey = (type: SourceType, value: string): string =>
  type === 'pmid' ? value : canonicalArticleKey({ type, value });

/** Drops sentence punctuation from the end of a value, unless the corpus knows it with it. */
const trimValue = (type: SourceType, value: string, index: CitationIndex<unknown>): string => {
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
  index: CitationIndex<unknown>,
): CitationMatch | null => {
  if (!match) return null;
  const value = trimValue(type, match[1], index);
  const length = match[0].length - (match[1].length - value.length);
  return { type, key: toKey(type, value), length };
};

const readLabelled = (text: string, index: CitationIndex<unknown>): CitationMatch | null => {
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
  index: CitationIndex<unknown>,
  bracketed: boolean,
): CitationMatch | null => {
  const pattern = LABELLED.find((entry) => entry.type === type)?.bare;
  const match = toMatch(type, pattern?.exec(text) ?? null, index);
  if (!match || findCitedArticle(index, match.key)) return match;
  // "PMID 123, 45 patients": outside of brackets only the corpus can tell.
  return bracketed && looksLikeIdentifier(match) ? match : null;
};

/** Reads identifiers up to the first text that is none. */
const readList = (
  text: string,
  index: CitationIndex<unknown>,
  bracketed: boolean,
): CitationRun | null => {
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
export const readCitationRun = (
  text: string,
  index: CitationIndex<unknown>,
): CitationRun | null => {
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

interface CitationToken extends Tokens.Generic {
  type: 'citation';
  keys: string[];
}

/** Reads citations as Markdown syntax, so code and existing links stay as they are. */
export const createCitationExtension = (
  index: CitationIndex<unknown>,
  renderKey: (key: string) => string,
): TokenizerAndRendererExtension => ({
  name: 'citation',
  level: 'inline',
  start(text) {
    const start = findCitationStart(text);
    return start < 0 ? undefined : start;
  },
  tokenizer(text): CitationToken | undefined {
    if (this.lexer.state.inLink) return undefined;
    const run = readCitationRun(text, index);
    return run ? { type: 'citation', raw: run.raw, keys: run.keys } : undefined;
  },
  renderer: (token) => `[${(token as CitationToken).keys.map(renderKey).join(', ')}]`,
});

const isCitation = (token: Token): token is CitationToken => token.type === 'citation';

/** Visits the citations of the text in reading order. */
const walkCitations = <T extends CitationToken>(
  markdown: string,
  extension: TokenizerAndRendererExtension,
  visit: (citation: T) => void,
): void => {
  const reader = new Marked({ extensions: [extension] });
  reader.walkTokens(reader.lexer(markdown), (token) => {
    if (isCitation(token)) visit(token as T);
  });
};

/** Every identifier the text cites, in reading order and with repetitions. */
const citedKeys = (markdown: string, index: CitationIndex<unknown>): string[] => {
  const keys: string[] = [];
  walkCitations(
    markdown,
    createCitationExtension(index, (key) => key),
    (citation) => keys.push(...citation.keys),
  );
  return keys;
};

/** The cited articles in the order of their first citation in the text. */
export const findSources = (markdown: string, index: CitationIndex): CitedSource[] =>
  numberCitedSources(citedKeys(markdown, index), index);

/** The canonical keys of the corpus articles that the text cites. */
export const citedCorpusKeys = (markdown: string, index: CitationIndex<Citable>): string[] => {
  const cited = citedKeys(markdown, index).map((key) => findCitedArticle(index, key)?.pmid);
  return [...new Set(cited)].filter((key): key is string => key !== undefined);
};

/** A citation with its place in the original text. */
interface PlacedCitation extends CitationToken {
  source: string;
  start: number;
}

const MARK = /\uE000(\d+)\uE001/g;
const MARKED_START = /([[(]?)\uE000(\d+)\uE001/;

/** The start of a marked text that has the given length without its marks. */
const markedPrefix = (text: string, length: number): string => {
  let end = 0;
  for (let left = length; left > 0; left--) {
    end += /^(?:\uE000\d+\uE001)*/.exec(text.slice(end))?.[0].length ?? 0;
    end += 1;
  }
  return text.slice(0, end);
};

/** The length of a citation in the original, where a line may start with the `>` of a quote. */
const originalLength = (markdown: string, { source, start }: PlacedCitation): number => {
  const lines = source
    .split('\n')
    .map((line) => line.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(lines.join('[ \\t]*\\r?\\n[ \\t>]*'), 'y');
  pattern.lastIndex = start;
  return pattern.exec(markdown)?.[0].length ?? 0;
};

/** Where the text names a link definition: a mark in there would break the link. */
const linkLabels = (markdown: string, index: CitationIndex<unknown>): [number, number][] => {
  const { links } = new Marked().lexer(markdown);
  return [...markdown.matchAll(/\[((?:[^[\]\\]|\\.)+)\]/g)]
    .filter(([text, label]) => {
      const name = label.toLowerCase().replace(/\s+/g, ' ');
      return Object.hasOwn(links, name) && !readCitationRun(text, index);
    })
    .map(({ 0: text, index: start }) => [start, start + text.length]);
};

/**
 * Finds the citations and their places. Tokens do not know where they came from and lack the
 * markers of quotes and lists, so each possible citation gets a mark that names its place.
 */
const placeCitations = (markdown: string, index: CitationIndex<unknown>): PlacedCitation[] => {
  const untouched = linkLabels(markdown, index);
  const labels: number[] = [];
  const marked = markdown.replace(new RegExp(CITATION_START, 'gi'), (text, offset: number) => {
    if (untouched.some(([start, end]) => offset >= start && offset < end)) return text;
    const bracket = /^[[(]?/.exec(text)?.[0] ?? '';
    labels.push(offset + bracket.length);
    return `${bracket}\uE000${labels.length - 1}\uE001${text.slice(bracket.length)}`;
  });
  const placed: PlacedCitation[] = [];
  const extension: TokenizerAndRendererExtension = {
    name: 'citation',
    level: 'inline',
    start: (text) => MARKED_START.exec(text)?.index,
    tokenizer(text): PlacedCitation | undefined {
      const mark = MARKED_START.exec(text);
      if (this.lexer.state.inLink || mark?.index !== 0) return undefined;
      const run = readCitationRun(text.replace(MARK, ''), index);
      if (!run) return undefined;
      return {
        type: 'citation',
        raw: markedPrefix(text, run.raw.length),
        keys: run.keys,
        source: run.raw,
        start: labels[Number(mark[2])] - mark[1].length,
      };
    },
  };
  walkCitations<PlacedCitation>(marked, extension, (citation) => placed.push(citation));
  return placed;
};

/** The Markdown text with every citation replaced by the number of its source. */
export const numberCitations = (
  markdown: string,
  index: CitationIndex,
  sources: readonly CitedSource[],
  renderUnknown: (key: string) => string,
): string => {
  const numbers = new Map(sources.map(({ article, number }) => [article, number]));
  const renderKey = (key: string): string => {
    const article = findCitedArticle(index, key);
    const number = article && numbers.get(article);
    return number ? String(number) : renderUnknown(key);
  };
  let result = '';
  let position = 0;
  for (const citation of placeCitations(markdown, index)) {
    const length = originalLength(markdown, citation);
    if (length === 0) continue;
    result += `${markdown.slice(position, citation.start)}[${citation.keys.map(renderKey).join(', ')}]`;
    position = citation.start + length;
  }
  return result + markdown.slice(position);
};

const asSentence = (text: string): string => (/[.?!]$/.test(text) ? text : `${text}.`);

/** Journal, year and type, as far as the corpus has them. */
const publicationDetails = ({ journal, pubYear, articleType }: RankedArticle): string =>
  // "Other" is the value for an unknown study type and tells the reader nothing.
  [journal, pubYear, articleType === 'Other' ? '' : articleType].filter(Boolean).join(', ');

export const describeArticle = (article: RankedArticle): string =>
  `${asSentence(article.title)} ${publicationDetails(article)}`.trim();

export interface ReferenceText {
  authors: string;
  title: string;
  details: string;
  /** The identifier with its type, for example `DOI: 10.1101/x`. */
  label: string;
  /** Empty when the article has no page to link to. */
  url: string;
}

/** The parts of a reference list entry, each ready to print. */
export const describeReference = (article: RankedArticle): ReferenceText => {
  const details = publicationDetails(article);
  return {
    authors: article.authors && asSentence(article.authors),
    title: asSentence(article.title),
    details: details && `${details}.`,
    label: formatLegacyArticleKeyLabel(canonicalArticleKey(resolveArticleId(article))),
    url: articleExternalUrl(article),
  };
};
