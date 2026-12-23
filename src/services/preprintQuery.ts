/**
 * Preprint topic search: query construction and topic-coverage filtering (#401).
 *
 * Preprints are searched with the researcher's topic, never with a PubMed
 * Boolean query: tags such as `[Title/Abstract]` would be matched as words.
 */
import { searchWords } from './nonAi/searchWords';
import { hasNothingToSend, readTopic } from './nonAi/topicWords';
import { QUERY_STOPWORDS } from './nonAi/stopwords';

const MAX_TERMS = 12;

/** Topic terms a preprint must mention: at least two, or a third of a long topic. */
function requiredMatches(termCount: number): number {
  return Math.min(termCount, Math.max(2, Math.ceil(termCount / 3)));
}

/** English content words of a topic; none when only untranslated words are left. Falls back to every word when all are stopwords. */
export function extractTopicTerms(topic: string): string[] {
  const translated = readTopic(topic);
  if (hasNothingToSend(translated)) return [];
  const { words } = translated;
  const content = words.filter((word) => word.length > 1 && !QUERY_STOPWORDS.has(word));
  // "cancer" and "cancers" are one concept and must not count as two matches.
  const candidates = content.length > 0 ? content : words;
  const unique = candidates.filter(
    (word, index) => !candidates.slice(0, index).some((other) => sameTerm(other, word)),
  );
  return unique.slice(0, MAX_TERMS);
}

function sameTerm(one: string, other: string): boolean {
  return sameWord(wordParts(one).join(''), wordParts(other).join(''));
}

/** First publication year of the form's date range; `any` has none. */
export function minPublicationYear(dateRange: string): number | undefined {
  const years = parseInt(dateRange, 10);
  return Number.isNaN(years) ? undefined : new Date().getFullYear() - years;
}

/**
 * Europe PMC query for preprints: any term in title or abstract. The terms hold
 * letters, digits, spaces and hyphens only, so quoting them is safe.
 */
export function buildPreprintQuery(terms: string[], minYear?: number): string {
  const anyTerm = terms.map((term) => `TITLE:"${term}" OR ABSTRACT:"${term}"`).join(' OR ');
  const period = minYear ? ` AND FIRST_PDATE:[${minYear}-01-01 TO 3000-12-31]` : '';
  return `(${anyTerm}) AND SRC:PPR${period}`;
}

/**
 * The spellings a word can share with its singular or plural: "lenses" reads
 * as "lense" or "lens", "analyses" also as "analysis".
 */
function numberForms(word: string): string[] {
  const forms = [word];
  if (word.length <= 3) return forms;
  if (word.endsWith('s')) forms.push(word.slice(0, -1));
  if (/(?:s|x|z|ch|sh|o)es$/.test(word)) forms.push(word.slice(0, -2));
  if (word.endsWith('ies')) forms.push(`${word.slice(0, -3)}y`);
  if (word.endsWith('ses')) forms.push(`${word.slice(0, -2)}is`);
  return forms;
}

function sameWord(one: string, other: string): boolean {
  const forms = new Set(numberForms(one));
  return numberForms(other).some((form) => forms.has(form));
}

/**
 * Letter and digit runs, so that "COVID-19", "COVID 19" and "covid19" agree.
 * Preprint text and topic pass through the same tokenizer.
 */
function wordParts(text: string): string[] {
  return (
    searchWords(text)
      .join(' ')
      .match(/\p{L}+|\p{N}+/gu) ?? []
  );
}

/** True when consecutive word parts of the text spell the term, however spaced. */
function containsTerm(parts: string[], term: string): boolean {
  const target = wordParts(term).join('');
  return parts.some((_, start) => {
    let joined = '';
    // A plural can be two letters longer or shorter than its singular.
    for (let end = start; end < parts.length && joined.length <= target.length + 2; end++) {
      joined += parts[end];
      if (sameWord(joined, target)) return true;
    }
    return false;
  });
}

/** True when `text` mentions enough of the topic terms to be worth keeping. */
export function coversTopic(text: string, terms: string[]): boolean {
  const parts = wordParts(text);
  const matched = terms.filter((term) => containsTerm(parts, term));
  return matched.length >= requiredMatches(terms.length);
}
