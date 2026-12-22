/**
 * arXiv topic search: query construction and topic-coverage filtering (#401).
 *
 * arXiv does not understand PubMed field tags. It has to be searched with the
 * researcher's topic, never with a PubMed Boolean query: tags such as
 * `[Title/Abstract]` were matched as plain words and returned unrelated preprints.
 */
import { QUERY_STOPWORDS } from './nonAi/stopwords';
import { stem } from './nonAi/utils';

const MAX_TERMS = 12;
/** Shorter words are compared exactly; stemming them leaves too little to match on. */
const MIN_STEM_LENGTH = 4;
const MIN_PREFIX_LENGTH = 5;
/** Topic terms a preprint must mention: at least two, or a third of a long topic. */
function requiredMatches(termCount: number): number {
  return Math.min(termCount, Math.max(2, Math.ceil(termCount / 3)));
}

function splitWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .map((word) => word.replace(/^-+|-+$/g, ''))
    .filter((word) => word.length > 0);
}

/** Content words of a topic; falls back to every word when all are stopwords. */
export function extractArxivTerms(topic: string): string[] {
  const words = splitWords(topic);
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

function matchKey(word: string): string {
  const joined = word.replace(/-/g, '');
  return joined.length > MIN_STEM_LENGTH ? stem(joined) : joined;
}

/** True when `text` mentions enough of the topic terms to be worth keeping. */
export function coversTopic(text: string, terms: string[]): boolean {
  const tokens = splitWords(text)
    .flatMap((word) => (word.includes('-') ? [word, ...word.split('-')] : [word]))
    .map(matchKey);
  const matched = terms.filter((term) => {
    const key = matchKey(term);
    return tokens.some(
      (token) => token === key || (key.length >= MIN_PREFIX_LENGTH && token.startsWith(key)),
    );
  });
  return matched.length >= requiredMatches(terms.length);
}
