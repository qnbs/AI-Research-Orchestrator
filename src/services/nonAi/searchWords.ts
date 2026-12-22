/** Word splitting shared by the literature search queries (PubMed and arXiv). */
import { QUERY_STOPWORDS } from './stopwords';

/** After these words a lone "a" is a qualifier (vitamin A), not an article. */
const TAKES_LETTER_A = new Set(['vitamin', 'hepatitis', 'influenza', 'group']);

/** Lowercase words of a topic without punctuation or query syntax. */
function splitSearchWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .map((word) => word.replace(/^-+|-+$/g, ''))
    .filter((word) => word.length > 0);
}

/**
 * Words of a topic, keeping "vitamin d" or "type 2" together: the single
 * character is what distinguishes the subject.
 */
export function searchWords(text: string): string[] {
  const joined: string[] = [];
  for (const word of splitSearchWords(text)) {
    const previous = joined[joined.length - 1];
    const isQualifier =
      word.length === 1 &&
      previous !== undefined &&
      !QUERY_STOPWORDS.has(previous) &&
      (word !== 'a' || TAKES_LETTER_A.has(previous));
    if (isQualifier) joined[joined.length - 1] = `${previous} ${word}`;
    else joined.push(word);
  }
  return joined;
}
