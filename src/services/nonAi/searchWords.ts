/** Word splitting shared by the literature search queries (PubMed and arXiv). */

/** A letter or digit after one of these belongs to it: vitamin D, type 2, omega 3. */
const TAKES_QUALIFIER = new Set(
  (
    'vitamin hepatitis influenza group type class stage grade phase factor complex protein ' +
    'coenzyme omega il glp'
  ).split(' '),
);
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

/**
 * Words of a topic, keeping "vitamin d", "b cell" or "type 2" together: the
 * single character is what distinguishes the subject.
 */
export function searchWords(text: string): string[] {
  const words = splitSearchWords(text);
  const joined: string[] = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index] as string;
    const previous = joined[joined.length - 1];
    const next = words[index + 1];
    if (word.length > 1) joined.push(word);
    else if (previous !== undefined && TAKES_QUALIFIER.has(previous)) {
      joined[joined.length - 1] = `${previous} ${word}`;
    } else if (word !== 'a' && next !== undefined && TAKES_LEADING_LETTER.has(next)) {
      joined.push(`${word} ${next}`);
      index += 1;
    } else joined.push(word);
  }
  return joined;
}
