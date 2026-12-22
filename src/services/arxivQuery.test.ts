import { describe, it, expect } from 'vitest';
import { buildArxivSearchQuery, coversTopic, extractArxivTerms } from './arxivQuery';

describe('extractArxivTerms', () => {
  it('keeps hyphenated biomedical terms and drops stopwords and punctuation', () => {
    expect(extractArxivTerms('Efficacy of GLP-1 agonists in the (elderly)?')).toEqual([
      'efficacy',
      'glp-1',
      'agonists',
      'elderly',
    ]);
  });

  it('keeps words that carry the question, such as treatment or risk', () => {
    expect(extractArxivTerms('risk factors and treatment of stroke')).toEqual([
      'risk',
      'factors',
      'treatment',
      'stroke',
    ]);
  });

  it('keeps two-letter terms such as AI', () => {
    expect(extractArxivTerms('AI in radiology')).toContain('ai');
  });

  it('falls back to every word when the topic is only stopwords', () => {
    expect(extractArxivTerms('of the')).toEqual(['of', 'the']);
  });

  it('cannot inject arXiv query operators', () => {
    const query = buildArxivSearchQuery(extractArxivTerms('cancer") OR ti:("x'));
    expect(query).not.toContain('ti:');
    expect(query.startsWith('all:"cancer"')).toBe(true);
  });
});

describe('coversTopic', () => {
  const terms = extractArxivTerms('hypertension treatment');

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
    const long = extractArxivTerms(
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
    expect(coversTopic('A stem cell atlas', extractArxivTerms('stem cells'))).toBe(true);
    expect(coversTopic('Cancer risk prediction', extractArxivTerms('cancer risks'))).toBe(true);
    expect(coversTopic('Two viruses', ['virus'])).toBe(true);
  });

  it('matches hyphenated, spaced and joined spellings', () => {
    const breast = extractArxivTerms('breast-cancer treatment');
    expect(coversTopic('New treatment for breast cancer', breast)).toBe(true);
    const covid = extractArxivTerms('COVID-19 treatment');
    expect(coversTopic('Treatment of COVID 19', covid)).toBe(true);
    expect(coversTopic('COVID19 treatment options', covid)).toBe(true);
    expect(coversTopic('A breast-cancer cohort', ['breast', 'cancer'])).toBe(true);
  });

  it('keeps the letter that tells vitamins and hepatitis types apart', () => {
    const hepatitis = extractArxivTerms('hepatitis B');
    expect(hepatitis).toEqual(['hepatitis b']);
    expect(coversTopic('Modelling hepatitis B transmission', hepatitis)).toBe(true);
    expect(coversTopic('Modelling hepatitis C transmission', hepatitis)).toBe(false);

    const vitamin = extractArxivTerms('vitamin D');
    expect(coversTopic('Serum vitamin-D levels', vitamin)).toBe(true);
    expect(coversTopic('Serum vitamin C levels', vitamin)).toBe(false);
    expect(buildArxivSearchQuery(vitamin)).toBe('all:"vitamin d"');
  });

  it('keeps the letter in front of cell and protein names', () => {
    const lymphoma = extractArxivTerms('relapsed B cell lymphoma');
    expect(lymphoma).toEqual(['relapsed', 'b cell', 'lymphoma']);
    expect(coversTopic('B-cell lymphoma after relapse, relapsed cases', lymphoma)).toBe(true);
    expect(coversTopic('A B cell lymphoma atlas', extractArxivTerms('B cell lymphoma'))).toBe(true);
    expect(coversTopic('A T cell lymphoma atlas', extractArxivTerms('B cell lymphoma'))).toBe(
      false,
    );
  });

  it('does not match a term inside an unrelated word', () => {
    expect(coversTopic('Noise cancellation techniques', ['cancer'])).toBe(false);
    expect(coversTopic('Painting and maintenance', ['pain'])).toBe(false);
    expect(coversTopic('Pains in the lower back', ['pain'])).toBe(true);
  });
});
