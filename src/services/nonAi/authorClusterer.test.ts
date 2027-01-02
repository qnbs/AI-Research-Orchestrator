import { describe, it, expect } from 'vitest';
import type { RankedArticle } from '../../types';
import {
  disambiguateAuthorHeuristic,
  generateAuthorProfileHeuristic,
  suggestAuthorsHeuristic,
  getAuthorProfileSummary,
} from './authorClusterer';

function makeArticle(overrides: Partial<RankedArticle> = {}): RankedArticle {
  return {
    pmid: '1',
    title: 'Aspirin for cardiovascular prevention',
    authors: 'Chen L, Patel R, Nguyen T, Alvarez M',
    journal: 'The Lancet',
    pubYear: '2023',
    summary: 'A study of aspirin in primary prevention.',
    relevanceScore: 80,
    relevanceExplanation: '',
    keywords: ['aspirin'],
    isOpenAccess: true,
    ...overrides,
  };
}

describe('disambiguateAuthorHeuristic', () => {
  it("clusters an author's articles and surfaces real co-authors", () => {
    const clusters = disambiguateAuthorHeuristic('Chen L', [
      makeArticle({ pmid: '1' }),
      makeArticle({ pmid: '2', title: 'Aspirin and bleeding risk' }),
    ]);
    expect(clusters.length).toBeGreaterThanOrEqual(1);
    expect(clusters[0].publicationCount).toBeGreaterThan(0);
  });

  it('uses exact identity matching, not substring matching, for excluding the searched author', () => {
    // "L" as an initial must not accidentally match "Alvarez" or other unrelated names.
    const clusters = disambiguateAuthorHeuristic('Chen L', [makeArticle()]);
    expect(clusters[0].topCoAuthors.some((a) => /Patel|Nguyen|Alvarez/i.test(a))).toBe(true);
    expect(clusters[0].topCoAuthors.some((a) => /Chen/i.test(a))).toBe(false);
  });

  it('returns a placeholder cluster with zero publications when there are no articles', () => {
    const clusters = disambiguateAuthorHeuristic('Unknown Author', []);
    expect(clusters).toHaveLength(1);
    expect(clusters[0].publicationCount).toBe(0);
    expect(clusters[0].pmids).toEqual([]);
  });

  it('throws a STREAM_ABORTED AppError when the signal is already aborted', () => {
    const controller = new AbortController();
    controller.abort();
    expect(() => disambiguateAuthorHeuristic('X', [], controller.signal)).toThrow();
  });

  it('splits genuinely distinct co-author/topic fingerprints without appending cluster suffixes to nameVariant', () => {
    const clusters = disambiguateAuthorHeuristic('Smith J', [
      makeArticle({
        pmid: '1',
        authors: 'Smith J, Alpha A',
        journal: 'Physical Review Letters',
        title: 'Quantum computing advances',
      }),
      makeArticle({
        pmid: '2',
        authors: 'Smith J, Beta B',
        journal: 'Marine Ecology Progress',
        title: 'Marine biology conservation efforts',
      }),
    ]);
    expect(clusters.length).toBeGreaterThanOrEqual(2);
    for (const cluster of clusters) {
      expect(cluster.nameVariant).toBe('Smith J');
      expect(cluster.nameVariant).not.toMatch(/\(cluster\s+\d+\)/i);
    }
  });

  it('never auto-merges conflicting full first names or middle initials under an initials-only query', () => {
    const clusters = disambiguateAuthorHeuristic('Smith J', [
      makeArticle({
        pmid: '10',
        authors: 'John Smith, Patel R',
        journal: 'The Lancet',
        title: 'Aspirin for cardiovascular prevention',
      }),
      makeArticle({
        pmid: '11',
        authors: 'Jane Smith, Patel R',
        journal: 'The Lancet',
        title: 'Aspirin for cardiovascular prevention follow-up',
      }),
      makeArticle({
        pmid: '12',
        authors: 'Smith JA, Patel R',
        journal: 'The Lancet',
        title: 'Aspirin for cardiovascular prevention meta-analysis',
      }),
      makeArticle({
        pmid: '13',
        authors: 'Smith JB, Patel R',
        journal: 'The Lancet',
        title: 'Aspirin for cardiovascular prevention cohort',
      }),
    ]);

    const findClusterIndex = (pmid: string) => clusters.findIndex((c) => c.pmids.includes(pmid));
    expect(findClusterIndex('10')).not.toBe(findClusterIndex('11'));
    expect(findClusterIndex('12')).not.toBe(findClusterIndex('13'));
  });
});

describe('generateAuthorProfileHeuristic', () => {
  it('generates a career summary without citation metrics', () => {
    const profile = generateAuthorProfileHeuristic('Chen L', [makeArticle()]);
    expect(profile.careerSummary).toContain('Chen L');
    expect(profile.coreConcepts.length).toBeGreaterThan(0);
  });

  it('extracts core concepts from titles and summaries', () => {
    const profile = generateAuthorProfileHeuristic('Chen L', [
      makeArticle({ pmid: '1' }),
      makeArticle({ pmid: '2' }),
    ]);
    expect(profile.coreConcepts.length).toBeGreaterThan(0);
  });

  it('handles articles with no parseable year gracefully', () => {
    const profile = generateAuthorProfileHeuristic('Chen L', [makeArticle({ pubYear: '' })]);
    expect(profile.careerSummary).toContain('unspecified period');
  });
});

describe('suggestAuthorsHeuristic', () => {
  it('returns no placeholder researchers without AI for unknown fields', () => {
    const suggestions = suggestAuthorsHeuristic('underwater basket weaving');
    expect(suggestions).toEqual([]);
  });

  it('returns no fabricated or static placeholder researchers without AI for biomedical fields', () => {
    expect(suggestAuthorsHeuristic('diabetes research')).toEqual([]);
    expect(suggestAuthorsHeuristic('cancer research')).toEqual([]);
  });

  it('throws STREAM_ABORTED when the signal is already aborted', () => {
    const controller = new AbortController();
    controller.abort();
    expect(() => suggestAuthorsHeuristic('cancer', controller.signal)).toThrow();
  });
});

describe('getAuthorProfileSummary', () => {
  it('computes basic publication/venue/relevance stats', () => {
    const summary = getAuthorProfileSummary('Chen L', [
      makeArticle({ pmid: '1', relevanceScore: 80 }),
      makeArticle({ pmid: '2', relevanceScore: 60 }),
    ]);
    expect(summary.totalPapers).toBe(2);
    expect(summary.avgRelevance).toBe(70);
    expect(summary.topVenue).toBe('The Lancet');
  });

  it('returns zero/Unknown defaults for an empty article list', () => {
    const summary = getAuthorProfileSummary('X', []);
    expect(summary.totalPapers).toBe(0);
    expect(summary.topVenue).toBe('Unknown');
  });
});
