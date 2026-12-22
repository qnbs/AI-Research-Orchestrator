import { describe, expect, it } from 'vitest';
import type { RankedArticle } from '../types';
import { newWorksOnly, normalizeDoi } from './dedupeWorks';

const work = (pmid: string, title: string, doi?: string) => ({ pmid, title, doi }) as RankedArticle;

describe('normalizeDoi', () => {
  it.each([
    '10.1101/ABC',
    'https://doi.org/10.1101/abc',
    'http://dx.doi.org/10.1101/abc',
    'doi:10.1101/abc',
  ])('reads %s', (doi) => {
    expect(normalizeDoi(doi)).toBe('10.1101/abc');
  });
});

describe('newWorksOnly', () => {
  const known = [work('1', 'Sleep and memory in older adults.', '10.1/X')];

  it('drops a candidate with a known DOI, whatever its title', () => {
    expect(newWorksOnly(known, [work('doi:10.1/x', 'Another title', '10.1/x')])).toEqual([]);
  });

  it('drops a candidate with a known title, whatever its DOI', () => {
    expect(
      newWorksOnly(known, [work('doi:10.2/y', 'Sleep and Memory in Older Adults', '10.2/y')]),
    ).toEqual([]);
  });

  it('keeps one of two repeated candidates', () => {
    const twice = [work('a', 'New work', '10.3/z'), work('b', 'New work', '10.3/z')];

    expect(newWorksOnly(known, twice)).toHaveLength(1);
  });

  it('does not treat two records without DOI or title as one work', () => {
    expect(newWorksOnly([], [work('a', ''), work('b', '')])).toHaveLength(2);
  });

  it.each([
    ['a generic title', 'Editorial', 'Editorial'],
    ['a letter heading', 'Letter to the editor', 'Letter to the editor'],
    [
      'opposite comparisons',
      'Outcomes in adults with BMI < 25',
      'Outcomes in adults with BMI > 25',
    ],
  ])('keeps two works apart despite %s', (_case, knownTitle, title) => {
    const found = newWorksOnly([work('1', knownTitle, '10.1/x')], [work('a', title, '10.2/y')]);

    expect(found).toHaveLength(1);
  });

  it('ignores cosmetic punctuation and spacing around symbols', () => {
    const published = [work('1', 'Outcomes in adults with BMI<25: a cohort study', '10.1/x')];
    const preprint = work('a', 'Outcomes in adults with BMI < 25 - a cohort study.', '10.2/y');

    expect(newWorksOnly(published, [preprint])).toEqual([]);
  });

  it('counts words alike however a symbol is spaced', () => {
    const published = [work('1', 'BMI < 25 predicts adult mortality', '10.1/x')];
    const preprint = work('a', 'BMI<25 predicts adult mortality', '10.2/y');

    expect(newWorksOnly(published, [preprint])).toEqual([]);
  });
});
