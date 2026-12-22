/**
 * Splits a research topic into the concepts a PubMed query has to require.
 *
 * Every content word stays in the query. Synonyms widen a single concept (OR);
 * concepts narrow each other (AND). Words without a dictionary entry are sent
 * untagged so that PubMed applies its own term mapping.
 */
import { formatMeshClause, getMeshEntry, type MeshEntry } from './meshDictionary';
import { searchWords } from './searchWords';
import { QUERY_STOPWORDS } from './stopwords';

const MAX_PHRASE_WORDS = 4;
const MAX_SYNONYMS = 5;

/** German words a topic often carries that PubMed cannot map by itself. */
const GERMAN_SEARCH_TERMS: Record<string, string> = {
  behandlung: 'treatment',
  therapie: 'therapy',
  diagnose: 'diagnosis',
  risiko: 'risk',
  risiken: 'risks',
  ursachen: 'causes',
  symptome: 'symptoms',
  wirksamkeit: 'efficacy',
  kinder: 'children',
  kindern: 'children',
  erwachsene: 'adults',
  erwachsenen: 'adults',
  ältere: 'elderly',
  älteren: 'elderly',
  frauen: 'women',
  männer: 'men',
  männern: 'men',
  schwangerschaft: 'pregnancy',
  ernährung: 'diet',
  schlaf: 'sleep',
  bewegung: 'exercise',
  sport: 'exercise',
};

export interface QueryConcepts {
  /** One PubMed clause per concept, to be joined with AND. */
  clauses: string[];
  meshTerms: string[];
  expandedTerms: string[];
}

function meshClause(entry: MeshEntry, phrase: string): string {
  const literal = phrase.includes(' ') ? `"${phrase}"[Title/Abstract]` : phrase;
  const synonyms = entry.synonyms
    .filter((synonym) => synonym.toLowerCase() !== phrase)
    .slice(0, MAX_SYNONYMS)
    .map((synonym) => `"${synonym}"[Title/Abstract]`);
  return `(${[formatMeshClause(entry), literal, ...synonyms].join(' OR ')})`;
}

/** Longest dictionary phrase starting at `start`, if any. */
function matchAt(
  words: string[],
  start: number,
): { entry: MeshEntry; phrase: string; length: number } | undefined {
  for (let length = Math.min(MAX_PHRASE_WORDS, words.length - start); length > 0; length--) {
    const phrase = words.slice(start, start + length).join(' ');
    const entry = getMeshEntry(phrase);
    if (entry) return { entry, phrase, length };
  }
  return undefined;
}

function plainClause(word: string): string | undefined {
  if (QUERY_STOPWORDS.has(word)) return undefined;
  const term = GERMAN_SEARCH_TERMS[word] ?? word;
  return term.includes(' ') ? `(${term})` : term;
}

export function buildQueryConcepts(topic: string): QueryConcepts {
  const words = searchWords(topic);
  const clauses = new Set<string>();
  const headings = new Set<string>();
  const expandedTerms: string[] = [];

  for (let index = 0; index < words.length;) {
    const match = matchAt(words, index);
    if (!match) {
      const clause = plainClause(words[index] as string);
      if (clause) clauses.add(clause);
      index += 1;
      continue;
    }
    index += match.length;
    if (headings.has(match.entry.heading)) continue;
    headings.add(match.entry.heading);
    expandedTerms.push(...match.entry.synonyms);
    clauses.add(meshClause(match.entry, match.phrase));
  }

  return { clauses: [...clauses], meshTerms: [...headings], expandedTerms };
}
