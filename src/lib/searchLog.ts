/** What the logged searches of a report say about its sources. */

import type { GeneratedQuery, ResearchReport } from '../types';

/** True when PubMed answered every search and none had a match. */
export const pubmedFoundNothing = ({
  generatedQueries,
}: Pick<ResearchReport, 'generatedQueries'>): boolean => {
  const pubmed = generatedQueries.filter((search) => search.source === 'pubmed');
  return pubmed.length > 0 && pubmed.every((search) => search.hits === 0);
};

export type SearchOutcome = 'hits' | 'failed' | 'not-sent';

/** Undefined for reports saved before searches were logged. */
export const searchOutcome = ({ status, hits }: GeneratedQuery): SearchOutcome | undefined =>
  status ?? (typeof hits === 'number' ? 'hits' : undefined);

const SOURCE_NAMES = { pubmed: 'PubMed', europepmc: 'Europe PMC' } as const;

export const searchSourceName = ({ source }: GeneratedQuery): string | undefined =>
  source && SOURCE_NAMES[source];
