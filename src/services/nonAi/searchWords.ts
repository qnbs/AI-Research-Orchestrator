/** Word splitting shared by the literature search queries (PubMed and preprints). */
import { joinPhrases } from './phrases';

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

/** A phrase in straight or typographic double quotes. */
const QUOTED = /["“”„]([^"“”„]+)["“”„]/u;
/** A longer quote is a sentence, which hardly any abstract repeats word for word. */
const MAX_QUOTED_WORDS = 6;

/** "Alzheimer's" is searched as "alzheimer"; the s is not a qualifier. */
const POSSESSIVE = /['’]s(?![\p{L}\p{N}])/gu;

/** The listed word `previous` stands for, also when written as a plural. */
function qualifiedWord(previous: string | undefined): string | undefined {
  if (previous === undefined) return undefined;
  const forms = [previous, previous.replace(/s$/, ''), previous.replace(/es$/, '')];
  return forms.find((form) => TAKES_QUALIFIER.has(form));
}

/** A lone letter in front of a listed word: "b cell", but not "a cell". */
function qualifiesNext(letter: string, next: string | undefined): next is string {
  return letter !== 'a' && next !== undefined && TAKES_LEADING_LETTER.has(next);
}

/** Lowercase words of a topic without punctuation or query syntax. */
function splitSearchWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(POSSESSIVE, '')
    .split(/[^\p{L}\p{N}-]+/u)
    .map((word) => word.replace(/^-+|-+$/g, ''))
    .filter((word) => word.length > 0);
}

/**
 * Words of a topic. Fixed phrases ("social media") and phrases of up to six words in
 * double quotes stay together, and so do "vitamin d", "b cell" or "type 2": the single character is what
 * distinguishes the subject.
 */
export function searchWords(text: string): string[] {
  const result: string[] = [];
  // Words since the last quoted phrase; a quoted single word is one of them.
  let loose: string[] = [];
  const addLoose = (): void => {
    result.push(...joinPhrases(joinQualifiers(loose)));
    loose = [];
  };
  text.split(QUOTED).forEach((part, index) => {
    const words = splitSearchWords(part);
    // split() puts the captured quoted parts at the odd positions.
    if (index % 2 === 1 && words.length > 1 && words.length <= MAX_QUOTED_WORDS) {
      addLoose();
      result.push(words.join(' '));
    } else loose.push(...words);
  });
  addLoose();
  return result;
}

function joinQualifiers(words: readonly string[]): string[] {
  const joined: string[] = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index] as string;
    const next = words[index + 1];
    const qualified = word.length === 1 ? qualifiedWord(joined[joined.length - 1]) : undefined;
    if (word.length > 1) joined.push(word);
    else if (qualified) {
      joined[joined.length - 1] = `${qualified} ${word}`;
    } else if (qualifiesNext(word, next)) {
      joined.push(`${word} ${next}`);
      index += 1;
    } else joined.push(word);
  }
  return joined;
}
