/** BibTeX and RIS files for reference managers. */

import type { AggregatedArticle, Settings } from '../types';
import {
  bibtexCitationKey,
  exportIdentifiers,
  type ExportIdentifiers,
} from '../lib/exportIdentifiers';
import { downloadUtf8File } from '../lib/exportSafety';
import { articleExternalUrl } from '../lib/sourceIdentifier';
import { cleanText, stripHtmlTags } from './exportText';

type CitationSettings = Settings['export']['citation'];

// Single-pass escaping: chaining sequential `.replace()` calls (backslash first, then
// braces) lets a later step re-match characters an earlier step just inserted (e.g. the
// `{}` in `\textbackslash{}` getting re-escaped by the brace step). One regex + callback
// resolves each *original* character exactly once, so no substitution can compound.
const BIBTEX_ESCAPES: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  $: '\\$',
  '#': '\\#',
  _: '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

// BibTeX escaping alone doesn't strip HTML markup — a downstream renderer that
// treats the .bib file as HTML could still interpret it. Sanitize first, like
// every other export path, then escape the plain text for BibTeX.
const bibtexText = (text: string): string =>
  `{${stripHtmlTags(text).replace(/[\\&%$#_{}~^]/g, (char) => BIBTEX_ESCAPES[char] ?? char)}}`;

// Reference managers read a bare `~` as a space and remove unescaped braces.
const BIBTEX_IDENTIFIER_ESCAPES: Record<string, string> = {
  ...BIBTEX_ESCAPES,
  '\\': '{\\textbackslash}',
  '~': '{\\textasciitilde}',
};

/** Identifiers keep every character; only those with a meaning in BibTeX are escaped. */
const bibtexIdentifier = (value: string): string =>
  `{${value.trim().replace(/[\\{}%$~]/g, (char) => BIBTEX_IDENTIFIER_ESCAPES[char] ?? char)}}`;

/** RIS is line-based, so a value must stay on one line. */
const risLine = (value: string): string => value.replace(/\s+/g, ' ').trim();

/** Identifiers may contain `<` and `>`, so only prose is cleaned of HTML. */
const RIS_IDENTIFIER_TAGS: ReadonlySet<string> = new Set(['ID', 'DO', 'UR']);
const risValue = (tag: string, value: string): string =>
  risLine(RIS_IDENTIFIER_TAGS.has(tag) ? value : cleanText(value));

const selected = <T>(include: boolean, values: readonly T[] | undefined): readonly T[] =>
  include && values ? values : [];

/** Drops fields without a value. */
const filled = (fields: readonly (readonly [string, string])[]): (readonly [string, string])[] =>
  fields.filter(([, value]) => value !== '');

const bibtexIdentifierFields = (ids: ExportIdentifiers): string[] =>
  filled([
    ['pmid    = ', ids.pmid],
    ['doi     = ', ids.doi],
    ['eprint  = ', ids.arxiv],
    ['archiveprefix = ', ids.arxiv && 'arXiv'],
    ['pmcid   = ', ids.primary.type === 'pmcid' ? ids.pmcid : ''],
  ]).map(([name, value]) => name + bibtexIdentifier(value));

/** The PMCID for the notes; empty when it already is the identifier of the article. */
const additionalPmcid = (ids: ExportIdentifiers, settings: CitationSettings): string =>
  settings.includePmcid && ids.primary.type !== 'pmcid' ? ids.pmcid : '';

const bibtexNote = (
  article: AggregatedArticle,
  ids: ExportIdentifiers,
  settings: CitationSettings,
): string =>
  filled([
    ['', ids.primary.type === 'demo' ? ids.label : ''],
    ['Custom Tags: ', selected(settings.includeTags, article.customTags).join(', ')],
    ['PMCID: ', additionalPmcid(ids, settings)],
    ['Found with: ', article.generatedBy ?? ''],
  ])
    .map(([name, value]) => name + value)
    .join('; ');

const bibtexEntry = (
  article: AggregatedArticle,
  key: string,
  settings: CitationSettings,
): string => {
  const ids = exportIdentifiers(article);
  const keywords = selected(settings.includeKeywords, article.keywords).join(', ');
  const note = bibtexNote(article, ids, settings);
  const fields = [
    `author  = ${bibtexText(article.authors.split(', ').join(' and '))}`,
    `title   = ${bibtexText(article.title)}`,
    `journal = ${bibtexText(article.journal)}`,
    `year    = ${bibtexText(article.pubYear)}`,
    ...bibtexIdentifierFields(ids),
    ...(settings.includeAbstract ? [`abstract = ${bibtexText(article.summary)}`] : []),
    ...(keywords ? [`keywords = ${bibtexText(keywords)}`] : []),
    ...(note ? [`note = ${bibtexText(note)}`] : []),
  ];
  return `@article{${key},\n  ${fields.join(',\n  ')}\n}`;
};

/** One key per article: identifiers that differ only in reserved characters get a number. */
const uniqueCitationKeys = (articles: readonly AggregatedArticle[]): string[] => {
  const used = new Set<string>();
  return articles.map((article) => {
    const base = bibtexCitationKey(exportIdentifiers(article).primary);
    let key = base;
    for (let count = 2; used.has(key); count++) key = `${base}_${count}`;
    used.add(key);
    return key;
  });
};

const bibtexFile = (articles: readonly AggregatedArticle[], settings: CitationSettings): string => {
  const keys = uniqueCitationKeys(articles);
  return articles
    .map((article, index) => bibtexEntry(article, keys[index] as string, settings))
    .join('\n\n');
};

const risIdentifierFields = (article: AggregatedArticle): (readonly [string, string])[] => {
  const ids = exportIdentifiers(article);
  return filled([
    // A DOI has its own field; ID holds a bare PMID or names the type.
    ['ID', ids.primary.type === 'doi' ? '' : ids.pmid || ids.label],
    ['DO', ids.doi],
    ['UR', articleExternalUrl(article)],
  ]);
};

const risEntry = (article: AggregatedArticle, settings: CitationSettings): string => {
  const pmcid = additionalPmcid(exportIdentifiers(article), settings);
  const keywords = [
    ...selected(settings.includeKeywords, article.keywords),
    ...selected(settings.includeTags, article.customTags),
  ];
  const fields: (readonly [string, string])[] = [
    ['TY', 'JOUR'],
    ...article.authors.split(', ').map((author) => ['AU', author] as const),
    ['TI', article.title],
    ['JO', article.journal],
    ['YR', article.pubYear],
    ...(settings.includeAbstract ? [['AB', article.summary] as const] : []),
    ...keywords.map((keyword) => ['KW', keyword] as const),
    ...risIdentifierFields(article),
    // N1 is often used for notes.
    ...(pmcid ? [['N1', `PMCID: ${pmcid}`] as const] : []),
    ...(article.generatedBy ? [['N1', `Found with: ${article.generatedBy}`] as const] : []),
  ];
  return `${fields.map(([tag, value]) => `${tag}  - ${risValue(tag, value)}\n`).join('')}ER  - \n`;
};

export const exportCitations = (
  articles: AggregatedArticle[],
  settings: CitationSettings,
  type: 'bib' | 'ris',
): void => {
  const content =
    type === 'bib'
      ? bibtexFile(articles, settings)
      : articles.map((article) => risEntry(article, settings)).join('\n');
  downloadUtf8File(content, `citations.${type}`, 'application/octet-stream;charset=utf-8');
};
