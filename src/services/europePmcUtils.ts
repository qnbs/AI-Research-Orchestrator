/**
 * Preprint retrieval from Europe PMC (medRxiv, bioRxiv, Research Square and
 * other servers). Chosen over arXiv, whose API does not allow browser requests.
 * https://europepmc.org/RestfulWebService
 */
import type { GeneratedQuery, RankedArticle } from '../types';
import { fetchWithExternalPolicy } from '../lib/externalFetch';
import { isAbortError } from '../lib/errors';
import { withCircuitBreaker } from '../lib/circuitBreaker';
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
  /** The query as it was sent; absent when the topic has no searchable word. */
  query?: string;
  /** All matches at the source, before the coverage filter. */
  total?: number;
}

/** The search as it appears in the report. */
export function describePreprintSearch(result: PreprintFetchResult): GeneratedQuery[] {
  const { query, outcome, total, articles } = result;
  if (!query) return [];
  const search = { query, source: 'europepmc' as const };
  const scope = "Preprints that name any of the topic's words";
  if (isPreprintRetrievalFailure(outcome)) {
    return [{ ...search, explanation: `${scope}.`, status: 'failed' }];
  }
  const used = `${scope}; ${articles.length} that cover enough of the topic were used.`;
  // Without a total from the source there is no number to report.
  return [{ ...search, explanation: used, ...(total === undefined ? {} : { hits: total }) }];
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
/**
 * A "<" that does not open a complete, known tag is a comparison ("n<nMax",
 * "a<b and c>d"), not markup.
 */
const LITERAL_LT =
  /<(?!\/?(?:a|b|bold|br|div|em|h\d|i|italic|li|math|ol|p|sc|sec|span|strong|sub|sup|table|td|th|title|tr|u|ul|(?:jats|mml):[a-z-]+)(?:\s+[\w:-]+=(?:"[^"<>]*"|'[^'<>]*'))*\s*\/?>)/gi;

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

const authorList = (record: EuropePmcRecord): string =>
  (record.authorString ?? '').replace(/\.$/, '');

function serverLabel(record: EuropePmcRecord): string {
  const server = record.bookOrReportDetails?.publisher?.trim();
  return server ? `${server} (preprint)` : 'Preprint';
}

const publicationYear = (record: EuropePmcRecord): string =>
  record.pubYear ?? record.firstPublicationDate?.slice(0, 4) ?? '';

const keywordList = (record: EuropePmcRecord): string[] => record.keywordList?.keyword ?? [];

/** A record without DOI or title cannot be cited or checked, so it is dropped. */
function toArticle(record: EuropePmcRecord): RankedArticle | undefined {
  const doi = record.doi?.trim();
  const title = plainText(record.title ?? '');
  if (!doi || !title) return undefined;

  const summary = plainText(record.abstractText ?? '');

  return ensureArticleIdentifiers({
    authors: authorList(record),
    journal: serverLabel(record),
    pubYear: publicationYear(record),
    keywords: keywordList(record),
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

interface RecordPage {
  records: EuropePmcRecord[];
  total?: number;
}

/** The records in a successful response, or why they cannot be read. */
async function readRecords(
  res: Response,
  signal: AbortSignal | undefined,
): Promise<RecordPage | PreprintFetchResult> {
  let payload: { hitCount?: unknown; resultList?: { result?: unknown } } | null;
  try {
    payload = (await res.json()) as typeof payload;
  } catch (error) {
    // A cancellation while the body is read is not a malformed answer.
    if (signal?.aborted) throw error;
    return failure('parse_error');
  }
  const records = payload?.resultList?.result;
  if (!Array.isArray(records)) return failure('parse_error');
  const total = payload?.hitCount;
  return {
    records: records as EuropePmcRecord[],
    total: typeof total === 'number' ? total : undefined,
  };
}

/** The raw records, or the reason there are none. */
async function requestRecords(
  url: string,
  signal: AbortSignal | undefined,
): Promise<RecordPage | PreprintFetchResult> {
  try {
    const res = await fetchWithExternalPolicy(
      url,
      {},
      { retries: 3, baseMs: 1200, timeoutMs: TIMEOUT_MS, signal },
    );
    return res.ok ? await readRecords(res, signal) : failure('http_error', res.status);
  } catch (error) {
    // The breaker must see a cancellation as one, not as a failure of the source.
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    throw error;
  }
}

/** Records that can be cited and that cover the topic, up to the requested number. */
function selectPreprints(
  records: EuropePmcRecord[],
  terms: string[],
  maxResults: number,
): PreprintFetchResult {
  const articles = records
    .map(toArticle)
    .filter((article): article is RankedArticle => article !== undefined)
    .filter((article) => coversTopic(`${article.title} ${article.summary}`, terms))
    .slice(0, maxResults);
  return { articles, outcome: articles.length > 0 ? 'success_with_results' : 'success_empty' };
}

/** A cancellation is passed on; anything else means the source could not be reached. */
function unreachable(error: unknown, signal: AbortSignal | undefined): PreprintFetchResult {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (isAbortError(error)) throw error;
  return failure('network_error');
}

/**
 * Search preprints with an explicit outcome (empty results vs unavailable source).
 * `topic` is the research topic in natural language, not a PubMed query.
 */
export async function searchPreprints(
  topic: string,
  maxResults: number,
  signal?: AbortSignal,
  minYear?: number,
): Promise<PreprintFetchResult> {
  const terms = extractTopicTerms(topic);
  if (terms.length === 0) return failure('success_empty');

  const query = buildPreprintQuery(terms, minYear);
  const parameters = new URLSearchParams({
    query,
    format: 'json',
    resultType: 'core',
    pageSize: String(Math.min(maxResults * OVERFETCH, MAX_FETCH)),
  });

  try {
    // One breaker for both pipeline paths, so an outage is not retried on every run.
    const page = await withCircuitBreaker(
      'europepmc',
      () => requestRecords(`${EUROPE_PMC_SEARCH}?${parameters.toString()}`, signal),
      { isFailure: (result) => 'outcome' in result },
    );
    if ('outcome' in page) return { ...page, query };

    return { ...selectPreprints(page.records, terms, maxResults), query, total: page.total };
  } catch (error) {
    return { ...unreachable(error, signal), query };
  }
}
