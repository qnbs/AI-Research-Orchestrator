import { describe, it, expect } from 'vitest';
import { buildQuery, buildQueryLadder, buildMultipleQueries, extractPhrases } from './queryBuilder';
import { findMeshTermsInQuery, MESH_DICTIONARY, formatMeshClause } from './meshDictionary';
import { validatePubMedQuery } from '../../lib/pubmedQueryValidator';
import { tokenize } from './utils';
import { searchWords } from './searchWords';

describe('buildQuery', () => {
  it('builds a basic query with an explanation', () => {
    const query = buildQuery('diabetes treatment');
    expect(query.query).toContain('diabetes');
    expect(query.explanation).toBeTruthy();
  });

  it('applies date range and publication type filters', () => {
    const query = buildQuery('cancer', {
      minYear: 2020,
      maxYear: 2024,
      publicationTypes: ['Review'],
    });
    expect(query.query).toContain('Date - Publication');
    expect(query.query).toContain('Publication Type');
  });

  it('applies the PubMed free full text filter when openAccessOnly is set', () => {
    const query = buildQuery('diabetes', { openAccessOnly: true });
    expect(query.query).toContain('free full text[filter]');
    expect(query.explanation).toContain('Free full text filter');
  });

  it('never produces malformed boolean syntax for MeSH-heavy topics', () => {
    const query = buildQuery('aspirin cardiovascular disease prevention');
    const validation = validatePubMedQuery(query.query);
    expect(validation.valid).toBe(true);
    expect(query.query).not.toMatch(/\bOR\s+OR\b/i);
  });

  it('maps German lay topics to MeSH after dropping DE stopwords', () => {
    const tokens = tokenize('Behandlung von Bluthochdruck', 'all');
    expect(tokens).toContain('bluthochdruck');
    expect(tokens).not.toContain('von');

    const query = buildQuery('Behandlung von Bluthochdruck');
    expect(query.meshTerms).toContain('Hypertension');
    expect(query.query).toContain('Hypertension');
    expect(validatePubMedQuery(query.query).valid).toBe(true);
  });

  it('resolves multi-word MeSH keys via adjacent phrases', () => {
    const query = buildQuery('public health prevention');
    expect(query.meshTerms).toEqual(
      expect.arrayContaining(['Public Health', 'Primary Prevention']),
    );
    expect(validatePubMedQuery(query.query).valid).toBe(true);
  });

  it('maps Krebs and Immuntherapie to MeSH headings', () => {
    const query = buildQuery('Krebs Immuntherapie');
    expect(query.meshTerms).toEqual(expect.arrayContaining(['Neoplasms', 'Immunotherapy']));
    expect(validatePubMedQuery(query.query).valid).toBe(true);
  });

  it('maps Schlaganfall and Herzinfarkt to Stroke and Myocardial Infarction', () => {
    expect(buildQuery('Schlaganfall').meshTerms).toContain('Stroke');
    expect(buildQuery('Herzinfarkt').meshTerms).toContain('Myocardial Infarction');
  });
});

describe('buildQuery asks for every concept of the topic', () => {
  /** Top-level AND operands, ignoring ANDs nested inside a concept group. */
  const concepts = (topic: string) => buildQuery(topic).query.slice(1, -1).split(' AND ');

  it('does not turn a multi-word topic into one exact phrase', () => {
    expect(concepts('intermittent fasting insulin sensitivity')).toEqual([
      '"intermittent fasting"',
      '"insulin sensitivity"',
    ]);
  });

  it('keeps fixed and quoted phrases together', () => {
    expect(concepts('misinformation on social media')).toEqual([
      'misinformation',
      '("Social Media"[MeSH Terms] OR "social media"[Title/Abstract])',
    ]);
    expect(concepts('"truth sandwich" for myths')).toEqual(['"truth sandwich"', 'myths']);
    expect(concepts('„truth sandwich“ for myths')).toEqual(['"truth sandwich"', 'myths']);
  });

  it('keeps words that the MeSH dictionary does not know', () => {
    const parts = concepts('exercise and depression');
    expect(parts).toHaveLength(2);
    expect(parts[0]).toBe('exercise');
    expect(parts[1]).toContain('"Depressive Disorder"[MeSH Terms]');
    expect(parts[1]).toContain('depression');
  });

  it('keeps population and qualifier words next to a matched concept', () => {
    const query = buildQuery('long covid fatigue in children').query;
    expect(query).toContain('"COVID-19"[MeSH Terms]');
    for (const word of ['long', 'fatigue', 'children']) {
      expect(query).toContain(` ${word}`.trim());
    }
    expect(concepts('long covid fatigue in children')).toHaveLength(4);
  });

  it('keeps every spelling of a concept that is named twice', () => {
    const parts = concepts('krebs karzinom');
    expect(parts).toHaveLength(1);
    expect(parts[0]).toContain(' krebs ');
    expect(parts[0]).toContain(' karzinom');
  });

  it('keeps single-letter and numeric qualifiers with their word', () => {
    expect(concepts('vitamin d supplementation')).toEqual(['(vitamin d)', 'supplementation']);
    expect(buildQuery('hepatitis b screening').query).toContain('(hepatitis b)');
  });

  it('translates common German search words and drops grammar words', () => {
    expect(concepts('Behandlung von Bluthochdruck bei Kindern')).toEqual([
      'treatment',
      expect.stringContaining('"Hypertension"[MeSH Terms]'),
      'children',
    ]);
  });

  it('cannot be steered by operators or field tags typed into the topic', () => {
    const query = buildQuery('cancer) OR "x"[Author] NOT (y').query;
    expect(query).not.toMatch(/\bNOT\b|\[Author\]/);
    expect(validatePubMedQuery(query).valid).toBe(true);
  });
});

describe('buildQueryLadder', () => {
  const TOPIC = 'Prebunking and correction of misinformation on social media';
  const SOCIAL_MEDIA = '("Social Media"[MeSH Terms] OR "social media"[Title/Abstract])';

  it('widens one step at a time and says what each step requires', () => {
    const [strict, alternatives, partial, ...rest] = buildQueryLadder(TOPIC);
    expect(strict?.query).toBe(
      `(prebunking AND correction AND misinformation AND ${SOCIAL_MEDIA})`,
    );
    expect(alternatives?.query).toBe(
      `((prebunking OR correction) AND misinformation AND ${SOCIAL_MEDIA})`,
    );
    expect(alternatives?.explanation).toContain('"prebunking" or "correction" is enough');
    expect(partial?.query).toBe(
      `(((prebunking OR correction) AND misinformation) OR ((prebunking OR correction) AND ${SOCIAL_MEDIA}) OR (misinformation AND ${SOCIAL_MEDIA}))`,
    );
    expect(partial?.explanation).toContain('any 2 of these 3 are enough');
    expect(rest).toEqual([]);
  });

  it('keeps the filters in every step', () => {
    const ladder = buildQueryLadder(TOPIC, { minYear: 2021, publicationTypes: ['Review'] });
    expect(ladder).toHaveLength(3);
    for (const { query } of ladder) {
      expect(query).toContain('"2021"[Date - Publication]');
      expect(query).toContain('"Review"[Publication Type]');
      expect(validatePubMedQuery(query).valid).toBe(true);
    }
  });

  it('never widens to a single concept', () => {
    expect(buildQueryLadder('exercise insomnia')).toHaveLength(1);
    expect(buildQueryLadder('insomnia')).toHaveLength(1);
  });

  it('does not treat joined concepts as alternatives when nothing else is left', () => {
    expect(buildQueryLadder('exercise and insomnia')).toHaveLength(1);
    const [, wider, ...rest] = buildQueryLadder('sauna and yoga and tinnitus');
    expect(wider?.query).toBe('((sauna AND yoga) OR (sauna AND tinnitus) OR (yoga AND tinnitus))');
    expect(rest).toEqual([]);
  });

  it('joins a concept only with the one before it, not across a repetition', () => {
    const wider = buildQueryLadder('sauna yoga of sauna and tinnitus').slice(1);
    expect(wider.map(({ query }) => query)).toEqual([
      '((sauna AND yoga) OR (sauna AND tinnitus) OR (yoga AND tinnitus))',
    ]);
  });

  it.each([
    ['breast cancer', 'Breast Neoplasms'],
    ['colorectal cancer', 'Colorectal Neoplasms'],
    ['lung cancer', 'Lung Neoplasms'],
    ['prostate cancer', 'Prostatic Neoplasms'],
    ['skin cancer', 'Skin Neoplasms'],
    ['gut microbiota', 'Gastrointestinal Microbiome'],
    ['heart failure', 'Heart Failure'],
    ['heart rate', 'Heart Rate'],
    ['immune response', 'Immunity'],
    ['vaccine hesitancy', 'Vaccination Hesitancy'],
  ])('searches the phrase "%s" with its MeSH heading as well', (phrase, heading) => {
    const { query } = buildQuery(phrase);
    expect(query).toContain(`"${heading}"[MeSH Terms]`);
    expect(query).toContain(`"${phrase}"[Title/Abstract]`);
  });

  it('answers at once for a topic with very many concepts', () => {
    const topic = Array.from({ length: 21 }, (_, index) => `concept${index}`).join(' ');
    const start = performance.now();
    const ladder = buildQueryLadder(topic);
    expect(performance.now() - start).toBeLessThan(200);
    expect(ladder[0]?.query).toContain('concept20');
  });

  it('drops the synonyms of the strict query before it gets too long', () => {
    const topic = [...new Set(Object.values(MESH_DICTIONARY))]
      .slice(0, 40)
      .map(({ heading }) => heading)
      .join('; ');
    const [strict] = buildQueryLadder(topic);
    expect(encodeURIComponent(strict?.query ?? '').length).toBeLessThanOrEqual(3500);
    expect(strict?.explanation).toContain('without synonyms');
  });

  it('sends no request that NCBI rejects as too long', () => {
    const topic = 'cancer depression stroke asthma obesity epilepsy aspirin inflammation liver';
    const ladder = buildQueryLadder(topic);
    for (const { query } of ladder.slice(1)) {
      expect(encodeURIComponent(query).length).toBeLessThanOrEqual(3500);
    }
    expect(ladder.length).toBeGreaterThan(0);
  });
});

describe('MeSH dictionary query property', () => {
  it('every dictionary entry produces a non-empty MeSH clause', () => {
    for (const entry of Object.values(MESH_DICTIONARY)) {
      const clause = formatMeshClause(entry);
      expect(clause.length).toBeGreaterThan(0);
      expect(clause).toMatch(/\[MeSH Terms\]$/);
    }
  });

  it('every dictionary key builds a structurally valid query', () => {
    for (const key of Object.keys(MESH_DICTIONARY)) {
      const built = buildQuery(key);
      const validation = validatePubMedQuery(built.query);
      expect(validation.valid, `invalid query for key ${key}: ${validation.errors}`).toBe(true);
    }
  });
});

describe('buildMultipleQueries', () => {
  it('builds multiple distinct queries for broader coverage', () => {
    const queries = buildMultipleQueries('cancer immunotherapy');
    expect(queries.length).toBeGreaterThan(0);
    expect(queries[0].query).toBeTruthy();
  });

  it('respects the count parameter', () => {
    const queries = buildMultipleQueries('cancer', 1);
    expect(queries).toHaveLength(1);
  });
});

describe('extractPhrases', () => {
  it('extracts quoted phrases verbatim', () => {
    const phrases = extractPhrases('research on "gene therapy" outcomes');
    expect(phrases).toContain('gene therapy');
  });

  it('extracts multi-word candidate phrases from unquoted text', () => {
    const phrases = extractPhrases('machine learning in cancer research');
    expect(phrases.length).toBeGreaterThan(0);
  });
});

describe('findMeshTermsInQuery (via queryBuilder integration)', () => {
  it('finds MeSH terms referenced in a built query', () => {
    const meshTerms = findMeshTermsInQuery('diabetes mellitus type 2');
    expect(Array.isArray(meshTerms)).toBe(true);
    expect(meshTerms.length).toBeGreaterThan(0);
  });
});

describe('searchWords with quotes', () => {
  it('keeps a single quoted letter with the word it belongs to', () => {
    expect(searchWords('"B" cell lymphoma')).toEqual(searchWords('B cell lymphoma'));
    expect(searchWords('"vitamin" D')).toEqual(['vitamin d']);
  });
});
