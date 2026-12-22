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
  // "cancer" and "cancers" are one concept and must not count as two matches.
  const unique = new Map(
    (content.length > 0 ? content : words).map((word) => [wordParts(word).join(' '), word]),
  );
  return [...unique.values()].slice(0, MAX_TERMS);
}

/**
 * OR over quoted terms: requiring every term returns nothing for ordinary
 * multi-word topics. Precision comes from {@link coversTopic}.
 */
export function buildArxivSearchQuery(terms: string[]): string {
  return terms.map((term) => `all:"${term}"`).join(' OR ');
}

/**
 * One canonical form for singular and plural ("study"/"studies",
 * "analysis"/"analyses"). Applied alike to topic terms and preprint text, so
 * the form only has to agree, not to be a real word.
 */
function canonical(word: string): string {
  if (word.length <= 3) return word;
  let form = word.replace(/sis$/, 'se');
  if (!/(?:ss|us)$/.test(form)) form = form.replace(/s$/, '');
  if (form.length > 4) form = form.replace(/e$/, '');
  return form.replace(/y$/, 'i');
}

/** Letter and digit runs, so that "COVID-19", "COVID 19" and "covid19" agree. */
function wordParts(text: string): string[] {
  return (text.toLowerCase().match(/\p{L}+|\p{N}+/gu) ?? []).map(canonical);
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
