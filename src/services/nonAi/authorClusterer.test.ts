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
    expect(() => disambiguateAuthorHeuristic('X', [], controller.signal)).toThrow(
      expect.objectContaining({ code: 'STREAM_ABORTED' }),
    );
  });

  it('splits genuinely distinct co-author/topic fingerprints while still merging same-author papers', () => {
    const clusters = disambiguateAuthorHeuristic('Smith J', [
      makeArticle({
        pmid: '1',
        authors: 'Smith J, Alpha A',
        journal: 'Physical Review Letters',
        title: 'Quantum computing advances',
      }),
      makeArticle({
        pmid: '1b',
        authors: 'Smith J, Alpha A',
        journal: 'Physical Review Letters',
        title: 'Quantum computing advances part two',
      }),
      makeArticle({
        pmid: '2',
        authors: 'Smith J, Beta B',
        journal: 'Marine Ecology Progress',
        title: 'Marine biology conservation efforts',
      }),
    ]);
    expect(clusters).toHaveLength(2);
    expect(clusters.some((c) => c.pmids.includes('1') && c.pmids.includes('1b'))).toBe(true);
    for (const cluster of clusters) {
      expect(cluster.nameVariant).toBe('Smith J');
      expect(cluster.nameVariant).not.toMatch(/\(cluster\s+\d+\)/i);
    }
  });

  it('never auto-merges conflicting full first names, middle initials, unmatched authors, or ambiguous co-authored papers', () => {
    const clusters = disambiguateAuthorHeuristic('Smith J', [
      makeArticle({
        pmid: '10',
        authors: 'John Smith, Patel R',
        journal: 'The Lancet',
        title: 'Aspirin for cardiovascular prevention',
      }),
      makeArticle({
        pmid: '10b',
        authors: 'John Smith, Patel R',
        journal: 'The Lancet',
        title: 'Aspirin for cardiovascular prevention extended',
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
      makeArticle({
        pmid: '14',
        authors: 'John Smith, Jane Smith, Patel R',
        journal: 'The Lancet',
        title: 'Aspirin for cardiovascular prevention joint letter',
      }),
      makeArticle({
        pmid: '15',
        authors: 'Unrelated X, Patel R',
        journal: 'The Lancet',
        title: 'Aspirin for cardiovascular prevention commentary',
      }),
    ]);

    const findClusterIndex = (pmid: string) => clusters.findIndex((c) => c.pmids.includes(pmid));
    // Two papers by the same John Smith still merge together.
    expect(findClusterIndex('10')).toBe(findClusterIndex('10b'));
    // Conflicting people, ambiguous co-authored paper, and unmatched author stay separated.
    expect(findClusterIndex('10')).not.toBe(findClusterIndex('11'));
    expect(findClusterIndex('12')).not.toBe(findClusterIndex('13'));
    expect(findClusterIndex('14')).not.toBe(findClusterIndex('10'));
    expect(findClusterIndex('14')).not.toBe(findClusterIndex('11'));
    expect(findClusterIndex('15')).not.toBe(findClusterIndex('10'));
    expect(clusters[findClusterIndex('10')].nameVariant).toBe('John Smith');
    expect(clusters[findClusterIndex('11')].nameVariant).toBe('Jane Smith');
  });

  it('handles semicolon-delimited comma-formatted author names during clustering', () => {
    const clusters = disambiguateAuthorHeuristic('Smith JA', [
      makeArticle({
        pmid: '20',
        authors: 'Smith, John A; Patel, R',
      }),
    ]);
    expect(clusters).toHaveLength(1);
    expect(clusters[0].topCoAuthors).toContain('Patel, R');
    expect(clusters[0].topCoAuthors).not.toContain('Smith, John A');
  });

  it('prefers concrete diacritic spelling on ties, picks the longest compatible variant, and tolerates missing text fields', () => {
    const diacritic = disambiguateAuthorHeuristic('Muller A', [
      makeArticle({
        pmid: '30',
        authors: 'Müller A, Patel R',
      }),
    ]);
    expect(diacritic[0].nameVariant).toBe('Müller A');

    const mixedLength = disambiguateAuthorHeuristic('Smith J', [
      makeArticle({
        pmid: '31',
        authors: 'John Smith, Patel R',
        title: 'Aspirin trial alpha',
      }),
      makeArticle({
        pmid: '32',
        authors: 'Smith J, Patel R',
        title: 'Aspirin trial beta',
      }),
    ]);
    expect(mixedLength).toHaveLength(1);
    expect(mixedLength[0].nameVariant).toBe('John Smith');

    const shorterFirst = disambiguateAuthorHeuristic('Jennifer Doudna', [
      makeArticle({
        pmid: '34',
        authors: 'Doudna J, Patel R',
        title: 'CRISPR gene editing alpha',
      }),
      makeArticle({
        pmid: '35',
        authors: 'Doudna JA, Patel R',
        title: 'CRISPR gene editing beta',
      }),
    ]);
    expect(shorterFirst).toHaveLength(1);
    expect(shorterFirst[0].nameVariant).toBe('Jennifer Doudna');

    const sparse = disambiguateAuthorHeuristic('Smith J', [
      { pmid: '33', authors: 'Smith J, Patel R' },
    ]);
    expect(sparse).toHaveLength(1);
    expect(sparse[0].pmids).toEqual(['33']);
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
    expect(() => suggestAuthorsHeuristic('cancer', controller.signal)).toThrow(
      expect.objectContaining({ code: 'STREAM_ABORTED' }),
    );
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
