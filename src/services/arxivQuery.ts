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

/** The same plural rule is applied to topic terms and preprint text. */
function singular(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (/(?:ss|ch|sh|x|irus|atus)es$/.test(word)) return word.slice(0, -2);
  if (/(?:ss|us)$/.test(word) || !word.endsWith('s')) return word;
  return word.slice(0, -1);
}

/** Letter and digit runs, so that "COVID-19", "COVID 19" and "covid19" agree. */
function wordParts(text: string): string[] {
  return (text.toLowerCase().match(/\p{L}+|\p{N}+/gu) ?? []).map(singular);
}

/** True when consecutive word parts of the text spell the term, however spaced. */
function containsTerm(parts: string[], term: string): boolean {
  const target = wordParts(term).join('');
  return parts.some((_, start) => {
    let joined = '';
    for (let end = start; end < parts.length && joined.length < target.length; end++) {
      joined += parts[end];
    }
    return joined === target;
  });
}

/** True when `text` mentions enough of the topic terms to be worth keeping. */
export function coversTopic(text: string, terms: string[]): boolean {
  const parts = wordParts(text);
  const matched = terms.filter((term) => containsTerm(parts, term));
  return matched.length >= requiredMatches(terms.length);
}
