/** Word splitting shared by the literature search queries (PubMed and arXiv). */
import { QUERY_STOPWORDS } from './stopwords';

/** A letter after one of these belongs to it: vitamin D, hepatitis B, type A. */
const TAKES_TRAILING_LETTER = new Set(['vitamin', 'hepatitis', 'influenza', 'group', 'type']);
/** A letter before one of these belongs to it: B cell, T lymphocyte, C reactive. */
const TAKES_LEADING_LETTER = new Set([
  'cell',
  'cells',
  'lymphocyte',
  'lymphocytes',
  'lymphoma',
  'reactive',
]);

/** Lowercase words of a topic without punctuation or query syntax. */
function splitSearchWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .map((word) => word.replace(/^-+|-+$/g, ''))
    .filter((word) => word.length > 0);
}

/** Which neighbour a lone letter or digit qualifies, if any. */
function joinsBackwards(char: string, previous: string | undefined, next: string | undefined) {
  if (previous === undefined) return false;
  if (TAKES_TRAILING_LETTER.has(previous)) return true;
  if (QUERY_STOPWORDS.has(previous) || char === 'a') return false;
  return next === undefined || !TAKES_LEADING_LETTER.has(next);
}

/**
 * Words of a topic, keeping "vitamin d", "b cell" or "type 2" together: the
 * single character is what distinguishes the subject.
 */
export function searchWords(text: string): string[] {
  const words = splitSearchWords(text);
  const joined: string[] = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index] as string;
    const next = words[index + 1];
    if (word.length > 1) joined.push(word);
    else if (joinsBackwards(word, joined[joined.length - 1], next)) {
      joined[joined.length - 1] = `${joined[joined.length - 1]} ${word}`;
    } else if (next !== undefined && TAKES_LEADING_LETTER.has(next)) {
      joined.push(`${word} ${next}`);
      index += 1;
    } else joined.push(word);
  }
  return joined;
}
