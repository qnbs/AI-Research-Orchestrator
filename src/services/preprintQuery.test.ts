import { describe, it, expect } from 'vitest';
import { buildPreprintQuery, coversTopic, extractTopicTerms } from './preprintQuery';

describe('extractTopicTerms', () => {
  it('keeps hyphenated biomedical terms and drops stopwords and punctuation', () => {
    expect(extractTopicTerms('Efficacy of GLP-1 agonists in the (elderly)?')).toEqual([
      'efficacy',
      'glp-1',
      'agonists',
      'elderly',
    ]);
  });

  it('keeps words that carry the question, such as treatment or risk', () => {
    expect(extractTopicTerms('risk factors and treatment of stroke')).toEqual([
      'risk',
      'factors',
      'treatment',
      'stroke',
    ]);
  });

  it('keeps two-letter terms such as AI', () => {
    expect(extractTopicTerms('AI in radiology')).toContain('ai');
  });

  it('falls back to every word when the topic is only stopwords', () => {
    expect(extractTopicTerms('of the')).toEqual(['of', 'the']);
  });

  it('cannot inject query operators', () => {
    const query = buildPreprintQuery(extractTopicTerms('cancer") OR SRC:("x'));
    expect(query).not.toContain('SRC:(');
    expect(query.startsWith('(TITLE:"cancer" OR ABSTRACT:"cancer"')).toBe(true);
    expect(query.endsWith(') AND SRC:PPR')).toBe(true);
  });
});

describe('coversTopic', () => {
  const terms = extractTopicTerms('hypertension treatment');

  it('requires two topic terms for a multi-term topic', () => {
    expect(coversTopic('Treatment regimes for hypertension', terms)).toBe(true);
    expect(coversTopic('Title and abstract screening with LLMs', terms)).toBe(false);
    expect(coversTopic('A new treatment for migraine', terms)).toBe(false);
  });

  it('requires the single term of a one-word topic', () => {
    expect(coversTopic('Hypertension in adults', ['hypertension'])).toBe(true);
    expect(coversTopic('Two-dimensional magnetic interactions', ['hypertension'])).toBe(false);
  });

  it('asks for more than two generic words on a long topic', () => {
    const long = extractTopicTerms(
      'efficacy of GLP-1 receptor agonists on cardiovascular outcomes in type 2 diabetes',
    );
    expect(coversTopic('Allosteric control of receptor agonist affinity', long)).toBe(false);
    expect(coversTopic('GLP-1 receptor agonists and cardiovascular risk', long)).toBe(true);
  });

  it('matches plural and hyphenation variants', () => {
    expect(coversTopic('A GLP1 receptor agonist study', ['glp-1', 'agonists'])).toBe(true);
  });

  it('matches singular and plural in both directions', () => {
    expect(coversTopic('Screening for cancers', ['cancer'])).toBe(true);
    expect(coversTopic('A cancer registry', ['cancers'])).toBe(true);
    expect(coversTopic('A stem cell atlas', extractTopicTerms('stem cells'))).toBe(true);
    expect(coversTopic('Cancer risk prediction', extractTopicTerms('cancer risks'))).toBe(true);
    expect(coversTopic('Two viruses', ['virus'])).toBe(true);
  });

  it.each([
    ['analysis', 'analyses'],
    ['diagnosis', 'diagnoses'],
    ['basis', 'bases'],
    ['study', 'studies'],
    ['therapy', 'therapies'],
    ['calorie', 'calories'],
    ['headache', 'headaches'],
    ['virus', 'viruses'],
    ['disease', 'diseases'],
    ['dose', 'doses'],
    ['rate', 'rates'],
    ['age', 'ages'],
    ['lens', 'lenses'],
    ['bias', 'biases'],
    ['atlas', 'atlases'],
    ['box', 'boxes'],
    ['tumor', 'tumors'],
  ])('treats %s and %s as the same word', (one, many) => {
    expect(coversTopic(`About ${many} today`, [one])).toBe(true);
    expect(coversTopic(`About ${one} today`, [many])).toBe(true);
  });

  it.each([
    ['cancer', 'cancellation'],
    ['rate', 'rat'],
    ['pain', 'paint'],
  ])('keeps %s apart from %s', (term, other) => {
    expect(coversTopic(`About ${other} today`, [term])).toBe(false);
  });

  it('counts variants of one word once', () => {
    expect(extractTopicTerms('cancer cancers screening')).toEqual(['cancer', 'screening']);
  });

  it('does not glue articles or stray numbers to their neighbour', () => {
    expect(extractTopicTerms('a cell atlas')).toEqual(['cell', 'atlas']);
    const years = extractTopicTerms('hypertension 5 years');
    expect(years).toEqual(['hypertension', 'years']);
    expect(coversTopic('Hypertension in children aged 5 years', years)).toBe(true);
    expect(extractTopicTerms('type 2 diabetes')).toEqual(['type 2', 'diabetes']);
  });

  it.each(["Alzheimer's disease", 'Parkinson’s disease'])(
    'reads the possessive in %s as part of the name',
    (topic) => {
      const terms = extractTopicTerms(topic);
      const name = topic.split(/['’]/)[0] as string;
      expect(terms).toEqual([name.toLowerCase(), 'disease']);
      expect(coversTopic(`${name} disease biomarkers`, terms)).toBe(true);
      expect(coversTopic(`${topic} biomarkers`, terms)).toBe(true);
    },
  );

  it('matches hyphenated, spaced and joined spellings', () => {
    const breast = extractTopicTerms('breast-cancer treatment');
    expect(coversTopic('New treatment for breast cancer', breast)).toBe(true);
    const covid = extractTopicTerms('COVID-19 treatment');
    expect(coversTopic('Treatment of COVID 19', covid)).toBe(true);
    expect(coversTopic('COVID19 treatment options', covid)).toBe(true);
    expect(coversTopic('A breast-cancer cohort', ['breast', 'cancer'])).toBe(true);
  });

  it('keeps the letter that tells vitamins and hepatitis types apart', () => {
    const hepatitis = extractTopicTerms('hepatitis B');
    expect(hepatitis).toEqual(['hepatitis b']);
    expect(coversTopic('Modelling hepatitis B transmission', hepatitis)).toBe(true);
    expect(coversTopic('Modelling hepatitis C transmission', hepatitis)).toBe(false);

    const vitamin = extractTopicTerms('vitamin D');
    expect(coversTopic('Serum vitamin-D levels', vitamin)).toBe(true);
    expect(coversTopic('Serum vitamin C levels', vitamin)).toBe(false);
    expect(buildPreprintQuery(vitamin)).toBe(
      '(TITLE:"vitamin d" OR ABSTRACT:"vitamin d") AND SRC:PPR',
    );
  });

  it('keeps the letter after a plural, as in vitamins D', () => {
    const vitamins = extractTopicTerms('vitamins D');
    expect(vitamins).toEqual(['vitamin d']);
    expect(coversTopic('Serum vitamin C levels', vitamins)).toBe(false);
    expect(coversTopic('Vitamins D in serum', vitamins)).toBe(true);
    expect(extractTopicTerms('classes I')).toEqual(['class i']);
  });

  it('keeps the letter in front of cell and protein names', () => {
    const lymphoma = extractTopicTerms('relapsed B cell lymphoma');
    expect(lymphoma).toEqual(['relapsed', 'b cell', 'lymphoma']);
    expect(coversTopic('B-cell lymphoma after relapse, relapsed cases', lymphoma)).toBe(true);
    expect(coversTopic('A B cell lymphoma atlas', extractTopicTerms('B cell lymphoma'))).toBe(true);
    expect(coversTopic('A T cell lymphoma atlas', extractTopicTerms('B cell lymphoma'))).toBe(
      false,
    );
  });

  it('does not match a term inside an unrelated word', () => {
    expect(coversTopic('Noise cancellation techniques', ['cancer'])).toBe(false);
    expect(coversTopic('Painting and maintenance', ['pain'])).toBe(false);
    expect(coversTopic('Pains in the lower back', ['pain'])).toBe(true);
  });
});
