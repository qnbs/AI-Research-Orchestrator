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

function meshClause(entry: MeshEntry, phrases: string[]): string {
  const literals = phrases.map((phrase) =>
    phrase.includes(' ') ? `"${phrase}"[Title/Abstract]` : phrase,
  );
  const synonyms = entry.synonyms
    .filter((synonym) => !phrases.includes(synonym.toLowerCase()))
    .slice(0, MAX_SYNONYMS)
    .map((synonym) => `"${synonym}"[Title/Abstract]`);
  return `(${[formatMeshClause(entry), ...literals, ...synonyms].join(' OR ')})`;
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
  // Keyed by MeSH heading or plain clause: one concept is required once, and
  // every spelling the topic used stays an alternative inside it.
  const concepts = new Map<string, { entry?: MeshEntry; spellings: Set<string> }>();
  const add = (key: string, spelling: string, entry?: MeshEntry): void => {
    const concept = concepts.get(key) ?? { entry, spellings: new Set<string>() };
    concept.spellings.add(spelling);
    concepts.set(key, concept);
  };

  for (let index = 0; index < words.length;) {
    const match = matchAt(words, index);
    const clause = match ? undefined : plainClause(words[index] as string);
    if (match) add(match.entry.heading, match.phrase, match.entry);
    else if (clause) add(clause, clause);
    index += match?.length ?? 1;
  }

  const entries = [...concepts.values()].flatMap(({ entry }) => (entry ? [entry] : []));
  return {
    clauses: [...concepts].map(([key, { entry, spellings }]) =>
      entry ? meshClause(entry, [...spellings]) : key,
    ),
    meshTerms: entries.map((entry) => entry.heading),
    expandedTerms: entries.flatMap((entry) => entry.synonyms),
  };
}
