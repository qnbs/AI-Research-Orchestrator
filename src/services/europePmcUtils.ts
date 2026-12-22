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

const INLINE_TAGS = new Set(
  'a b bold em i italic span strong sc sub sup u jats:bold jats:italic jats:sub jats:sup'.split(
    ' ',
  ),
);
/** A "<" that opens none of these is a comparison ("n<nMax"), not markup. */
const LITERAL_LT =
  /<(?!\/?(?:a|b|bold|br|div|em|h\d|i|italic|li|math|ol|p|sc|sec|span|strong|sub|sup|table|td|th|title|tr|u|ul|(?:jats|mml):[a-z-]+)\b)/gi;

/**
 * Europe PMC text without markup. Block boundaries become spaces, inline tags
 * join (H<sub>2</sub>O), and superscripts keep a caret so that 10<sup>9</sup>
 * does not turn into 109.
 */
export function plainText(markup: string): string {
  // Parsed into an inert document: nothing loads or runs. The explicit <body>
  // keeps a leading <title> in the text.
  const source = `<body>${markup.replace(LITERAL_LT, '&lt;')}`;
  const { body } = new DOMParser().parseFromString(source, 'text/html');
  for (const element of body.querySelectorAll('*')) {
    const tag = element.localName;
    if (tag === 'sup' || tag === 'jats:sup') element.prepend('^');
    if (!INLINE_TAGS.has(tag)) {
      element.before(' ');
      element.after(' ');
    }
  }
  return (body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Preprint server, publication year, authors and keywords as the report shows them. */
function bibliography(record: EuropePmcRecord) {
  const server = record.bookOrReportDetails?.publisher?.trim();
  return {
    authors: (record.authorString ?? '').replace(/\.$/, ''),
    journal: server ? `${server} (preprint)` : 'Preprint',
    pubYear: record.pubYear ?? record.firstPublicationDate?.slice(0, 4) ?? '',
    keywords: record.keywordList?.keyword ?? [],
  };
}

/** A record without DOI or title cannot be cited or checked, so it is dropped. */
function toArticle(record: EuropePmcRecord): RankedArticle | undefined {
  const doi = record.doi?.trim();
  const title = plainText(record.title ?? '');
  if (!doi || !title) return undefined;

  const summary = plainText(record.abstractText ?? '');

  return ensureArticleIdentifiers({
    ...bibliography(record),
    pmid: `doi:${doi}`, // canonical key; preprints have no PMID
    articleId: { type: 'doi', value: doi },
    doi,
    title,
    summary,
    abstractStatus: summary ? 'available' : 'missing',
    retrievedAt: Date.now(),
    sourceClass: 'preprint-retrieved',
    isOpenAccess: true, // preprint servers are free to read
    relevanceScore: 0,
    relevanceExplanation: '',
    articleType: 'Preprint',
    publicationTypes: ['Preprint'],
  });
}

const failure = (outcome: PreprintFetchOutcome, httpStatus?: number): PreprintFetchResult => ({
  articles: [],
  outcome,
  httpStatus,
});

/** The raw records, or the reason there are none. */
async function requestRecords(
  url: string,
  signal: AbortSignal | undefined,
): Promise<EuropePmcRecord[] | PreprintFetchResult> {
  const res = await fetchWithExternalPolicy(
    url,
    {},
    { retries: 3, baseMs: 1200, timeoutMs: TIMEOUT_MS, signal },
  );
  if (!res.ok) return failure('http_error', res.status);

  let payload: { resultList?: { result?: unknown } };
  try {
    payload = (await res.json()) as typeof payload;
  } catch (error) {
    // A cancellation while the body is read is not a malformed answer.
    if (signal?.aborted) throw error;
    return failure('parse_error');
  }
  const records = payload.resultList?.result;
  return Array.isArray(records) ? (records as EuropePmcRecord[]) : failure('parse_error');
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
  const terms = extractTopicTerms(topic);
  if (terms.length === 0) return failure('success_empty');

  const parameters = new URLSearchParams({
    query: buildPreprintQuery(terms),
    format: 'json',
    resultType: 'core',
    pageSize: String(Math.min(maxResults * OVERFETCH, MAX_FETCH)),
  });

  try {
    const records = await requestRecords(`${EUROPE_PMC_SEARCH}?${parameters.toString()}`, signal);
    if (!Array.isArray(records)) return records;

    const articles = records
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
    return failure('network_error');
  }
}
