import { describe, expect, it } from 'vitest';
import type { GeneratedQuery } from '../types';
import { pubmedFoundNothing } from './searchLog';

const search = (extra: Partial<GeneratedQuery>): GeneratedQuery => ({
  query: 'q',
  explanation: '',
  ...extra,
});
const nothing = (...generatedQueries: GeneratedQuery[]) => pubmedFoundNothing({ generatedQueries });

describe('pubmedFoundNothing', () => {
  it('needs a PubMed search, and every one of them without a match', () => {
    expect(nothing(search({ source: 'pubmed', hits: 0 }))).toBe(true);
    expect(
      nothing(search({ source: 'pubmed', hits: 0 }), search({ source: 'europepmc', hits: 9 })),
    ).toBe(true);
    expect(
      nothing(search({ source: 'pubmed', hits: 0 }), search({ source: 'pubmed', hits: 3 })),
    ).toBe(false);
  });

  it('does not call a failed, unsent or unlogged search empty', () => {
    expect(nothing(search({ source: 'pubmed', status: 'failed' }))).toBe(false);
    expect(nothing(search({ source: 'pubmed', status: 'not-sent' }))).toBe(false);
    expect(nothing(search({}))).toBe(false);
    expect(nothing(search({ source: 'europepmc', hits: 0 }))).toBe(false);
  });
});
