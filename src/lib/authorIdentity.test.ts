import { describe, expect, it } from 'vitest';
import type { AuthorCluster, RankedArticle } from '../types';
import {
  buildAuthorMetricsFromCorpus,
  computePublicationsPerYear,
  intersectClustersWithCorpus,
  isSameAuthorIdentity,
  normalizeAuthorNameForMatch,
  resolveAuthorshipPosition,
  sanitizeLegacyAuthorMetrics,
  splitAuthorField,
} from './authorIdentity';

describe('isSameAuthorIdentity', () => {
  it('matches full names and PubMed-style initials', () => {
    expect(isSameAuthorIdentity('Doudna J', 'Jennifer Doudna')).toBe(true);
    expect(isSameAuthorIdentity('J Doudna', 'Jennifer Doudna')).toBe(true);
  });

  it('rejects same surname different people', () => {
    expect(isSameAuthorIdentity('John Smith', 'Jane Smith')).toBe(false);
  });

  it('handles hyphenated surnames', () => {
    expect(isSameAuthorIdentity('Marie Curie', 'M Curie')).toBe(true);
    expect(isSameAuthorIdentity('García-López M', 'María García-López')).toBe(true);
  });

  it('distinguishes different diacritic surnames instead of stripping non-ASCII to spaces', () => {
    expect(normalizeAuthorNameForMatch('Müller A')).not.toBe(
      normalizeAuthorNameForMatch('Möller A'),
    );
    expect(isSameAuthorIdentity('Müller A', 'Möller A')).toBe(false);
  });

  it('recognizes diacritic, multi-initial, and short-surname PubMed forms as the same person', () => {
    expect(isSameAuthorIdentity('Pääbo S', 'Svante Pääbo')).toBe(true);
    expect(isSameAuthorIdentity('Smith JA', 'John A Smith')).toBe(true);
    expect(isSameAuthorIdentity('Smith JA', 'John B Smith')).toBe(false);
    expect(isSameAuthorIdentity('Li W', 'Wei Li')).toBe(true);
  });

  it('handles comma-formatted names, dotted/spaced/long initials, ambiguous casing, and invalid inputs', () => {
    expect(isSameAuthorIdentity('Smith, John A', 'Smith JA')).toBe(true);
    expect(isSameAuthorIdentity('Smith, JA', 'John A Smith')).toBe(true);
    expect(isSameAuthorIdentity('JA Smith', 'John A Smith')).toBe(true);
    expect(isSameAuthorIdentity('Smith, JA', 'John B Smith')).toBe(false);
    expect(isSameAuthorIdentity('García-López, María', 'García-López M')).toBe(true);
    expect(isSameAuthorIdentity('J.A. Smith', 'Smith JA')).toBe(true);
    expect(isSameAuthorIdentity('Smith J A', 'Smith JA')).toBe(true);
    expect(isSameAuthorIdentity('Smith J. A.', 'John A Smith')).toBe(true);
    expect(isSameAuthorIdentity('Smith ABCD', 'A B C D Smith')).toBe(true);
    expect(isSameAuthorIdentity('smith ja', 'John A Smith')).toBe(true);
    expect(isSameAuthorIdentity('John DOE', 'Doe J')).toBe(true);
    expect(isSameAuthorIdentity('JOHN Smith', 'Jane Smith')).toBe(false);
    expect(isSameAuthorIdentity('EVA Smith', 'Eve Smith')).toBe(false);
    expect(isSameAuthorIdentity('JOHN Smith', 'John Smith')).toBe(true);
    expect(isSameAuthorIdentity('JOHN Smith', 'Smith J')).toBe(true);
    expect(isSameAuthorIdentity('SMITH, JOHN', 'Smith, Jane')).toBe(false);
    expect(isSameAuthorIdentity('Smith', 'Smith J')).toBe(true);
    expect(isSameAuthorIdentity('Søren Østergaard', 'S Ostergaard')).toBe(true);
    expect(isSameAuthorIdentity('von, John', 'John Smith')).toBe(false);
    expect(isSameAuthorIdentity('von', 'Smith J')).toBe(false);
    expect(isSameAuthorIdentity('Smith J', 'von')).toBe(false);
    expect(isSameAuthorIdentity('', 'Smith J')).toBe(false);
    expect(isSameAuthorIdentity('---', 'Smith J')).toBe(false);
    expect(isSameAuthorIdentity('123 Smith', 'John Smith')).toBe(false);
    expect(isSameAuthorIdentity('Smith 123', 'Smith J')).toBe(false);
  });
});

describe('splitAuthorField and resolveAuthorshipPosition', () => {
  it('preserves comma-formatted author names in single-author and semicolon-delimited fields', () => {
    expect(splitAuthorField('Smith, John A')).toEqual(['Smith, John A']);
    expect(splitAuthorField('Le Blanc, Marie')).toEqual(['Le Blanc, Marie']);
    expect(splitAuthorField('Le BLANC, Marie')).toEqual(['Le BLANC, Marie']);
    expect(splitAuthorField('Van der Berg, Jan')).toEqual(['Van der Berg, Jan']);
    expect(splitAuthorField('VAN DER BERG, Jan')).toEqual(['VAN DER BERG, Jan']);
    expect(splitAuthorField('Le W, Smith J')).toEqual(['Le W', 'Smith J']);
    expect(splitAuthorField('Anonymous, Smith J')).toEqual(['Anonymous', 'Smith J']);
    expect(splitAuthorField('Smith, John A; Doe, Jane')).toEqual(['Smith, John A', 'Doe, Jane']);
    expect(splitAuthorField('Smith J, Doe A and Roe B')).toEqual(['Smith J', 'Doe A', 'Roe B']);
    expect(splitAuthorField('Smith J, Doe A, and Roe B')).toEqual(['Smith J', 'Doe A', 'Roe B']);
    expect(splitAuthorField('Smith J, Doe A; Roe B')).toEqual(['Smith J', 'Doe A', 'Roe B']);
    expect(splitAuthorField('Smith, John, and Doe, Jane')).toEqual(['Smith, John', 'Doe, Jane']);
    expect(splitAuthorField(' ; ')).toEqual([]);
    expect(resolveAuthorshipPosition('Smith, John A', 'Smith JA')).toBe('single');
    expect(resolveAuthorshipPosition('Le Blanc, Marie', 'Le Blanc M')).toBe('single');
    expect(resolveAuthorshipPosition('Van der Berg, Jan', 'Van der Berg J')).toBe('single');
    expect(resolveAuthorshipPosition('Le W, Smith J', 'Smith J')).toBe('last');
    expect(resolveAuthorshipPosition('Anonymous, Smith J', 'Smith J')).toBe('last');
    expect(resolveAuthorshipPosition('Smith, John A; Doe, Jane', 'Smith JA')).toBe('first');
    expect(resolveAuthorshipPosition('Smith J, Doe A and Roe B', 'Smith J')).toBe('first');
    expect(resolveAuthorshipPosition('Smith J, Doe A and Roe B', 'Roe B')).toBe('last');
  });

  it('detects first, last, middle, single, and unresolved positions', () => {
    expect(resolveAuthorshipPosition('Smith J, Doe A', 'Smith J')).toBe('first');
    expect(resolveAuthorshipPosition('Doe A, Smith J', 'Smith J')).toBe('last');
    expect(resolveAuthorshipPosition('Doe A, Smith J, Roe B', 'Smith J')).toBe('middle');
    expect(resolveAuthorshipPosition('Smith J', 'Smith J')).toBe('single');
    expect(resolveAuthorshipPosition('', 'Smith J')).toBe('unresolved');
    expect(resolveAuthorshipPosition('et al.', 'Smith J')).toBe('unresolved');
    expect(resolveAuthorshipPosition('Smith J, Smith J', 'Smith J')).toBe('unresolved');
    expect(resolveAuthorshipPosition('Doe A, Roe B', 'Smith J')).toBe('unresolved');
  });
});

describe('computePublicationsPerYear', () => {
  it('counts publications per year without randomness and ignores invalid years', () => {
    const counts = computePublicationsPerYear([
      { pubYear: '2020' },
      { pubYear: '2020' },
      { pubYear: '2021' },
      { pubYear: undefined },
      { pubYear: '999' },
      { pubYear: 'not-a-year' },
    ] as Partial<RankedArticle>[]);
    expect(counts).toEqual({ '2020': 2, '2021': 1 });
  });
});

describe('intersectClustersWithCorpus', () => {
  it('drops out-of-corpus PMIDs from model clusters', () => {
    const clusters: AuthorCluster[] = [
      {
        nameVariant: 'Test Author',
        primaryAffiliation: 'Lab',
        topCoAuthors: [],
        coreTopics: [],
        publicationCount: 3,
        pmids: ['1', '99', '2'],
      },
    ];
    const articles = [{ pmid: '1' }, { pmid: '2' }] as Partial<RankedArticle>[];
    const filtered = intersectClustersWithCorpus(clusters, articles);
    expect(filtered[0].pmids).toEqual(['1', '2']);
    expect(filtered[0].publicationCount).toBe(2);
  });
});

describe('buildAuthorMetricsFromCorpus', () => {
  it('never fabricates h-index or citations and counts first and last positions', () => {
    const metrics = buildAuthorMetricsFromCorpus(
      [
        { pubYear: '2020', authors: 'Smith J, Doe A', pmid: '1' },
        { pubYear: '2021', authors: 'Doe A, Smith J', pmid: '2' },
        { pubYear: '2022', authors: 'Doe A, Smith J, Roe B', pmid: '3' },
      ],
      'Smith J',
      3,
    );
    expect(metrics.hIndex).toBeNull();
    expect(metrics.totalCitations).toBeNull();
    expect(metrics.publicationsPerYear).toEqual({ '2020': 1, '2021': 1, '2022': 1 });
    expect(metrics.publicationsAsFirstAuthor).toBe(1);
    expect(metrics.publicationsAsLastAuthor).toBe(1);
  });
});

describe('sanitizeLegacyAuthorMetrics', () => {
  it('removes legacy fabricated citation timelines', () => {
    const sanitized = sanitizeLegacyAuthorMetrics(
      {
        hIndex: 42,
        totalCitations: 999,
        publicationCount: 1,
        publicationsPerYear: {},
        citationsPerYear: { '2020': 100 },
        publicationsAsFirstAuthor: 0,
        publicationsAsLastAuthor: 0,
      },
      [{ pubYear: '2020', authors: 'Smith J', pmid: '1' }],
      'Smith J',
    );
    expect(sanitized.hIndex).toBeNull();
    expect(sanitized.totalCitations).toBeNull();
    expect(sanitized.citationsPerYear).toBeUndefined();
    expect(sanitized.publicationsPerYear).toEqual({ '2020': 1 });
  });
});
