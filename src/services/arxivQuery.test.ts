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

  it('requires the single term of a one-word topic, including word variants', () => {
    expect(coversTopic('Outcomes in hypertensive adults', ['hypertension'])).toBe(true);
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
});
