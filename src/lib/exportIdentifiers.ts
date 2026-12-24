/** Article identifiers for export files, each under its real type. */

import type { RankedArticle, SourceIdentifier } from '../types';
import {
  canonicalArticleKey,
  formatLegacyArticleKeyLabel,
  formatSourceIdentifierValue,
  normalizePmcidValue,
  resolveArticleId,
} from './sourceIdentifier';

export interface ExportIdentifiers {
  primary: SourceIdentifier;
  /** The primary identifier with its type, for example `DOI: 10.1101/x`. */
  label: string;
  /** Empty unless the article has this identifier. */
  pmid: string;
  doi: string;
  pmcid: string;
  arxiv: string;
}

const bareDoi = (raw: string): string =>
  raw.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '');

export const exportIdentifiers = (article: RankedArticle): ExportIdentifiers => {
  const primary = resolveArticleId(article);
  const primaryValue = (type: SourceIdentifier['type']): string =>
    primary.type === type ? primary.value : '';
  // The primary identifier wins over a stored field that contradicts it.
  const pmcid = primaryValue('pmcid') || article.pmcId;
  return {
    primary,
    label: formatLegacyArticleKeyLabel(canonicalArticleKey(primary)),
    pmid: primaryValue('pmid'),
    doi: bareDoi(primaryValue('doi') || article.doi || ''),
    pmcid: pmcid ? `PMC${normalizePmcidValue(pmcid)}` : '',
    arxiv: primaryValue('arxiv'),
  };
};

/** The sources of an insight as one typed list. */
export const formatSourceList = (keys: readonly string[] | undefined): string =>
  (keys ?? [])
    .filter((key) => key.trim() !== '')
    .map(formatLegacyArticleKeyLabel)
    .join('; ');

const CITATION_KEY_PREFIX: Record<SourceIdentifier['type'], string> = {
  pmid: 'PMID',
  pmcid: 'PMCID',
  doi: 'DOI',
  arxiv: 'arXiv',
  demo: 'Demo',
};

/** BibTeX citation key; characters that BibTeX reserves become hyphens. */
export const bibtexCitationKey = (id: SourceIdentifier): string =>
  `${CITATION_KEY_PREFIX[id.type]}:${formatSourceIdentifierValue(id).replace(/[^\w.:/+-]+/g, '-')}`;
