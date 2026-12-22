/**
 * Preprint retrieval from Europe PMC (medRxiv, bioRxiv, Research Square and
 * other servers). Chosen over arXiv, whose API does not allow browser requests.
 * https://europepmc.org/RestfulWebService
 */
import type { RankedArticle } from '../types';
import { fetchWithExternalPolicy } from '../lib/externalFetch';
import { isAbortError } from '../lib/errors';
import { ensureArticleIdentifiers } from '../lib/sourceIdentifier';
import { buildPreprintQuery, coversTopic, extractTopicTerms } from './preprintQuery';

const EUROPE_PMC_SEARCH = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';
const TIMEOUT_MS = 18_000;
/** The coverage filter drops entries, so ask for more than the caller wants. */
const OVERFETCH = 3;
const MAX_FETCH = 50;

/** Typed preprint retrieval outcome (WS-07 / #401). */
export type PreprintFetchOutcome =
  | 'success_with_results'
  | 'success_empty'
  | 'http_error'
  | 'network_error'
  | 'parse_error'
  | 'cancelled';

export interface PreprintFetchResult {
  articles: RankedArticle[];
  outcome: PreprintFetchOutcome;
  /** Present when outcome is `http_error`. */
  httpStatus?: number;
}

/** True when preprints were requested but could not be retrieved (not a zero-hit search). */
export function isPreprintRetrievalFailure(outcome: PreprintFetchOutcome): boolean {
  return outcome !== 'success_with_results' && outcome !== 'success_empty';
}

/** The fields used from a `resultType=core` record. */
interface EuropePmcRecord {
  doi?: string;
  title?: string;
  authorString?: string;
  abstractText?: string;
  pubYear?: string;
  firstPublicationDate?: string;
  bookOrReportDetails?: { publisher?: string };
  keywordList?: { keyword?: string[] };
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', '#39': "'" };
const MARKUP =
  /<\/?(?:h\d|p|i|b|u|em|strong|sec|title|br|ul|ol|li|a|span|div|sub|jats:[\w-]+)\b[^<>]*>/gi;

/**
 * Europe PMC text with inline markup removed. Superscripts keep a caret, so
 * 10<sup>9</sup> does not turn into 109. Comparisons such as "p<0.05" stay.
 */
export function plainText(markup: string): string {
  return markup
    .replace(/<sup\b[^<>]*>(.*?)<\/sup>/gi, '^$1')
    .replace(/<\/(?:h\d|p|sec|title|li)>/gi, ' ')
    .replace(MARKUP, '')
    .replace(/&(lt|gt|amp|quot|#39);/g, (_match, name: string) => ENTITIES[name] as string)
    .replace(/\s+/g, ' ')
    .trim();
}

/** A record without DOI or title cannot be cited or checked, so it is dropped. */
function toArticle(record: EuropePmcRecord): RankedArticle | undefined {
  const doi = record.doi?.trim();
  const title = plainText(record.title ?? '');
  if (!doi || !title) return undefined;

  const summary = plainText(record.abstractText ?? '');
  const server = record.bookOrReportDetails?.publisher?.trim();

  return ensureArticleIdentifiers({
    pmid: `doi:${doi}`, // canonical key; preprints have no PMID
    articleId: { type: 'doi', value: doi },
    doi,
    title,
    authors: (record.authorString ?? '').replace(/\.$/, ''),
    journal: server ? `${server} (preprint)` : 'Preprint',
    pubYear: record.pubYear ?? record.firstPublicationDate?.slice(0, 4) ?? '',
    summary,
    abstractStatus: summary ? 'available' : 'missing',
    retrievedAt: Date.now(),
    sourceClass: 'preprint-retrieved',
    isOpenAccess: true, // preprint servers are free to read
    keywords: record.keywordList?.keyword ?? [],
    relevanceScore: 0,
    relevanceExplanation: '',
    articleType: 'Preprint',
    publicationTypes: ['Preprint'],
  });
}

/**
 * Search preprints with an explicit outcome (empty results vs unavailable source).
 * `topic` is the research topic in natural language, not a PubMed query.
 */
export async function searchPreprints(
  topic: string,
  maxResults: number,
  signal?: AbortSignal,
): Promise<PreprintFetchResult> {
  const empty = (outcome: PreprintFetchOutcome, httpStatus?: number): PreprintFetchResult => ({
    articles: [],
    outcome,
    httpStatus,
  });

  const terms = extractTopicTerms(topic);
  if (terms.length === 0) return empty('success_empty');

  const parameters = new URLSearchParams({
    query: buildPreprintQuery(terms),
    format: 'json',
    resultType: 'core',
    pageSize: String(Math.min(maxResults * OVERFETCH, MAX_FETCH)),
  });

  try {
    const res = await fetchWithExternalPolicy(
      `${EUROPE_PMC_SEARCH}?${parameters.toString()}`,
      {},
      { retries: 3, baseMs: 1200, timeoutMs: TIMEOUT_MS, signal },
    );
    if (!res.ok) return empty('http_error', res.status);

    let records: unknown;
    try {
      records = ((await res.json()) as { resultList?: { result?: unknown } }).resultList?.result;
    } catch {
      return empty('parse_error');
    }
    if (!Array.isArray(records)) return empty('parse_error');

    const articles = (records as EuropePmcRecord[])
      .map(toArticle)
      .filter((article): article is RankedArticle => article !== undefined)
      .filter((article) => coversTopic(`${article.title} ${article.summary}`, terms))
      .slice(0, maxResults);
    return {
      articles,
      outcome: articles.length > 0 ? 'success_with_results' : 'success_empty',
    };
  } catch (error) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (isAbortError(error)) {
      throw error;
    }
    return empty('network_error');
  }
}
