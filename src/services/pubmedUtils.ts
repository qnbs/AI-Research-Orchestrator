/**
 * PubMed plain-fetch utilities
 *
 * Used ONLY by service-layer code (geminiService, journalService, etc.) that
 * runs inside async generators or plain async functions where React hooks
 * cannot be used. React components should use the RTK Query endpoints in
 * `src/store/slices/apiSlice.ts` instead, which add caching and deduplication.
 */
import type { AbstractStatus, RankedArticle } from '../types';
import { withCircuitBreaker, CircuitOpenError } from '../lib/circuitBreaker';
import { AppError, isAbortError } from '../lib/errors';
import { fetchWithExternalPolicy } from '../lib/externalFetch';
import { ensureArticleIdentifiers } from '../lib/sourceIdentifier';
import { batchPmids, parsePubMedEfetchXml } from './pubmedXmlParser';

const PUBMED_BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
const PUBMED_CIRCUIT = 'pubmed';
const PUBMED_RETRIES = 3;
const PUBMED_TIMEOUT_MS = 15_000;
const EFETCH_BATCH_SIZE = 200;

/** Append NCBI api_key when provided (higher rate limits). */
export function withNcbiApiKey(url: string, apiKey?: string): string {
  const key = apiKey?.trim();
  if (!key) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}api_key=${encodeURIComponent(key)}`;
}

function isRetryablePubMedStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function pubMedHttpError(response: Response): AppError {
  if (response.status === 429) {
    return new AppError({
      code: 'NCBI_RATE_LIMIT',
      message: 'PubMed rate limit (429)',
      retryable: true,
      context: 'pubmed',
      status: 429,
    });
  }

  return new AppError({
    code: 'NCBI_NETWORK',
    message: `PubMed API error: ${response.statusText || response.status}`,
    retryable: response.status >= 500,
    context: 'pubmed',
    status: response.status,
  });
}

async function fetchWithRetry(url: string, init: RequestInit = {}): Promise<Response> {
  return fetchWithExternalPolicy(url, init, {
    retries: PUBMED_RETRIES,
    baseMs: 1000,
    maxMs: 15_000,
    jitter: 0,
    timeoutMs: PUBMED_TIMEOUT_MS,
    signal: init.signal ?? undefined,
  });
}

async function pubmedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await withCircuitBreaker(
      PUBMED_CIRCUIT,
      async () => {
        const response = await fetchWithRetry(url, init);
        if (isRetryablePubMedStatus(response.status)) {
          throw pubMedHttpError(response);
        }
        return response;
      },
      {
        failureThreshold: 5,
        cooldownMs: 30_000,
      },
    );
  } catch (err) {
    if (err instanceof CircuitOpenError) {
      throw new AppError({
        code: 'CIRCUIT_OPEN',
        message: err.message,
        retryable: true,
        context: 'pubmed',
        cause: err,
      });
    }
    throw err;
  }
}

/** Search PubMed and return an array of PMIDs. */
export interface PubMedSearchResult {
  ids: string[];
  /** All matches in PubMed; `ids` holds at most `retmax` of them. */
  total: number;
}

export async function searchPubMedForIds(
  query: string,
  retmax: number,
  signal?: AbortSignal,
  apiKey?: string,
): Promise<string[]> {
  return (await searchPubMed(query, retmax, signal, apiKey)).ids;
}

export async function searchPubMed(
  query: string,
  retmax: number,
  signal?: AbortSignal,
  apiKey?: string,
): Promise<PubMedSearchResult> {
  const url = withNcbiApiKey(
    `${PUBMED_BASE}/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=${retmax}&sort=relevance&retmode=json`,
    apiKey,
  );
  try {
    const response = await pubmedFetch(url, { signal });
    if (!response.ok) throw pubMedHttpError(response);
    const data = await response.json();
    const ids: string[] = data.esearchresult?.idlist ?? [];
    const total = Number(data.esearchresult?.count);
    return { ids, total: Number.isInteger(total) ? Math.max(total, ids.length) : ids.length };
  } catch (error) {
    if (isAbortError(error) || error instanceof AppError) throw error;
    if (error instanceof Error) {
      throw new AppError({
        code: 'NCBI_NETWORK',
        message: `Failed to fetch from PubMed: ${error.message}`,
        retryable: true,
        context: 'pubmed',
        cause: error,
      });
    }
    throw new AppError({
      code: 'NCBI_NETWORK',
      message: 'An unknown network error occurred while searching PubMed.',
      retryable: true,
      context: 'pubmed',
      cause: error,
    });
  }
}

type ESummaryArticle = {
  title?: string;
  authors?: Array<{ name: string }>;
  fulljournalname?: string;
  pubdate?: string;
  articleids?: Array<{ idtype: string; value: string }>;
};

const mapEsummaryMetadata = (pmid: string, art: ESummaryArticle): Partial<RankedArticle> => {
  const pmcEntry = (art.articleids ?? []).find((entry) => entry.idtype === 'pmc');
  const yearRaw = (art.pubdate ?? '').split(' ')[0];
  const pubYear = /^\d{4}$/.test(yearRaw) ? yearRaw : '0000';
  return {
    pmid,
    articleId: { type: 'pmid', value: pmid },
    pmcId: pmcEntry?.value,
    title: art.title ?? '',
    authors: (art.authors ?? []).map((author) => author.name).join(', '),
    journal: art.fulljournalname ?? '',
    pubYear,
    summary: '',
    abstractStatus: 'missing' as AbstractStatus,
    isOpenAccess: Boolean(pmcEntry?.value),
    keywords: [],
    relevanceScore: 0,
    relevanceExplanation: '',
  };
};

const fetchPubMedAbstractsByEfetch = async (
  pmids: string[],
  signal?: AbortSignal,
  apiKey?: string,
): Promise<
  Map<
    string,
    { abstract?: string; abstractStatus: AbstractStatus; publicationTypes: string[]; doi?: string }
  >
> => {
  const merged = new Map<
    string,
    { abstract?: string; abstractStatus: AbstractStatus; publicationTypes: string[]; doi?: string }
  >();

  for (const batch of batchPmids(pmids, EFETCH_BATCH_SIZE)) {
    const url = withNcbiApiKey(
      `${PUBMED_BASE}/efetch.fcgi?db=pubmed&id=${batch.join(',')}&retmode=xml`,
      apiKey,
    );
    try {
      const response = await pubmedFetch(url, { signal });
      if (!response.ok) {
        continue;
      }
      const xml = await response.text();
      const parsed = parsePubMedEfetchXml(xml);
      for (const [id, rec] of parsed) {
        merged.set(id, {
          abstract: rec.abstract,
          abstractStatus: rec.abstractStatus,
          publicationTypes: rec.publicationTypes,
          doi: rec.doi,
        });
      }
    } catch (error) {
      if (isAbortError(error)) throw error;
      // Partial batch failure: metadata-only records remain with missing abstract status.
    }
  }

  return merged;
};

/**
 * Fetch article metadata (ESummary) and source abstracts (EFetch XML).
 * Never writes placeholder text into `summary` when an abstract is absent.
 */
export const fetchArticleDetails = async (
  pmids: string[],
  signal?: AbortSignal,
  apiKey?: string,
): Promise<Partial<RankedArticle>[]> => {
  if (!pmids.length) return [];

  const retrievedAt = Date.now();
  const esummaryUrl = withNcbiApiKey(`${PUBMED_BASE}/esummary.fcgi?db=pubmed&retmode=json`, apiKey);
  const formData = new FormData();
  formData.append('id', pmids.join(','));
  const response = await pubmedFetch(esummaryUrl, { method: 'POST', body: formData, signal });
  if (!response.ok) {
    throw pubMedHttpError(response);
  }
  const data = await response.json();
  if (!data.result || !Array.isArray(data.result.uids)) {
    throw new AppError({
      code: 'NCBI_NETWORK',
      message: 'Invalid response format from PubMed.',
      retryable: false,
      context: 'pubmed',
    });
  }

  const metadataByPmid = new Map<string, Partial<RankedArticle>>();
  for (const pmid of data.result.uids as string[]) {
    const art = data.result[pmid] as ESummaryArticle | undefined;
    if (!art) continue;
    metadataByPmid.set(pmid, mapEsummaryMetadata(pmid, art));
  }

  const abstractMap = await fetchPubMedAbstractsByEfetch(
    [...metadataByPmid.keys()],
    signal,
    apiKey,
  );

  const articles: Partial<RankedArticle>[] = [];
  for (const pmid of pmids) {
    const base = metadataByPmid.get(pmid);
    if (!base) continue;

    const efetch = abstractMap.get(pmid);
    const abstractStatus = efetch?.abstractStatus ?? 'missing';
    const summary = efetch?.abstract ?? '';
    const retrievalSource = efetch ? 'pubmed_efetch' : 'pubmed_esummary';

    articles.push({
      ...base,
      summary,
      abstractStatus,
      retrievalSource,
      retrievedAt,
      doi: efetch?.doi,
      publicationTypes: efetch?.publicationTypes ?? [],
      articleType: efetch?.publicationTypes?.[0],
    });
  }

  return articles.map((article) => ensureArticleIdentifiers(article as RankedArticle));
};
