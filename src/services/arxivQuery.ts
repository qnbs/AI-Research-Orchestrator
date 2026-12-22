/**
 * arXiv topic search: query construction and topic-coverage filtering (#401).
 *
 * arXiv does not understand PubMed field tags. It has to be searched with the
 * researcher's topic, never with a PubMed Boolean query: tags such as
 * `[Title/Abstract]` were matched as plain words and returned unrelated preprints.
 */
import { searchWords } from './nonAi/searchWords';
import { QUERY_STOPWORDS } from './nonAi/stopwords';

const MAX_TERMS = 12;
/** Word parts up to this length take only a plural ending. */
const MAX_EXACT_LENGTH = 5;

/** Topic terms a preprint must mention: at least two, or a third of a long topic. */
function requiredMatches(termCount: number): number {
  return Math.min(termCount, Math.max(2, Math.ceil(termCount / 3)));
}

/** Content words of a topic; falls back to every word when all are stopwords. */
export function extractArxivTerms(topic: string): string[] {
  const words = searchWords(topic);
  const content = words.filter((word) => word.length > 1 && !QUERY_STOPWORDS.has(word));
  return [...new Set(content.length > 0 ? content : words)].slice(0, MAX_TERMS);
}

/**
 * OR over quoted terms: requiring every term returns nothing for ordinary
 * multi-word topics. Precision comes from {@link coversTopic}.
 */
export function buildArxivSearchQuery(terms: string[]): string {
  return terms.map((term) => `all:"${term}"`).join(' OR ');
}

/** One word part as a pattern that also accepts its plural and common endings. */
function partPattern(part: string): string {
  if (part.length <= 2 || /\p{N}/u.test(part)) return part;
  if (part.length <= MAX_EXACT_LENGTH) return `${part}(?:e?s)?`;
  // "hypertension" also finds "hypertensive", "cancers" also finds "cancer".
  return `${part.slice(0, Math.max(MAX_EXACT_LENGTH, part.length - 2))}\\p{L}*`;
}

/**
 * Matches a term however it is written: "covid-19", "COVID 19" and "COVID19";
 * "vitamin d" only with its letter.
 */
function termPattern(term: string): RegExp {
  const parts = term.match(/\p{L}+|\p{N}+/gu) ?? [term];
  return new RegExp(` ${parts.map(partPattern).join(' ?')} `, 'u');
}

/** True when `text` mentions enough of the topic terms to be worth keeping. */
export function coversTopic(text: string, terms: string[]): boolean {
  const normalized = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const matched = terms.filter((term) => termPattern(term).test(normalized));
  return matched.length >= requiredMatches(terms.length);
}
