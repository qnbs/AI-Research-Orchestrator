/**
 * RTK Query API Slice — AI Research Orchestrator
 * Endpoints: PubMed E-utilities + arXiv API + static data
 * Features: caching, exponential backoff, infinite queries, error boundaries,
 *           deduplication via serializeQueryArgs
 */
import { createApi, fetchBaseQuery, retry } from '@reduxjs/toolkit/query/react';
import type { RankedArticle, FeaturedAuthorCategory, FeaturedJournalCategory } from '../../types';
import { fetchWithExternalPolicy } from '../../lib/externalFetch';

// ── PubMed E-utilities base URLs ──────────────────────────────────────────────
const PUBMED_BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildPubMedUrl(endpoint: string, params: Record<string, string | number>): string {
  const p = new URLSearchParams({
    db: 'pubmed',
    retmode: 'json',
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
  });
  return `${PUBMED_BASE}/${endpoint}.fcgi?${p.toString()}`;
}

/** Parse PubMed XML summary to RankedArticle */
function parsePubMedSummary(uid: string, docsum: Record<string, unknown>): RankedArticle {
  const authors =
    (docsum.authors as Array<{ name: string }> | undefined)?.map((a) => a.name).join(', ') ??
    'Unknown';
  return {
    pmid: uid,
    title: String(docsum.title ?? ''),
    authors,
    journal: String(docsum.source ?? ''),
    pubYear: String(docsum.pubdate ?? '').substring(0, 4),
    summary: String(docsum.title ?? ''),
    relevanceScore: 0,
    relevanceExplanation: '',
    keywords: [],
    isOpenAccess: false,
    articleType: String((docsum.pubtype as string[] | undefined)?.[0] ?? ''),
    source: 'pubmed' as const,
  } as RankedArticle;
}

// ── RTK Query base with retry ─────────────────────────────────────────────────
const baseQueryWithRetry = retry(fetchBaseQuery({ baseUrl: '/' }), { maxRetries: 3 });

// ── Request/Response types ────────────────────────────────────────────────────
export interface PubMedSearchArgs {
  query: string;
  maxResults?: number;
  dateRange?: string; // e.g. "5" → last 5 years
  articleTypes?: string[];
}

export interface SearchPubMedIdsArgs {
  query: string;
  maxResults: number;
}

export interface GetArticleDetailsFullArgs {
  pmids: string[];
}

export interface PubMedInfiniteArgs {
  query: string;
  pageSize?: number;
}

export interface PubMedSearchResult {
  pmids: string[];
  total: number;
  query: string;
}

export interface PubMedDetailsArgs {
  pmids: string[];
}

// ── Main API Slice ────────────────────────────────────────────────────────────
export const researchApi = createApi({
  reducerPath: 'researchApi',
  baseQuery: baseQueryWithRetry,
  tagTypes: ['PubMed', 'ArticleDetails'],
  keepUnusedDataFor: 600, // Cache for 10 minutes
  endpoints: (builder) => ({
    // ── PubMed: Search (esearch) ───────────────────────────────────────────
    searchPubMed: builder.query<PubMedSearchResult, PubMedSearchArgs>({
      queryFn: async ({ query, maxResults = 100, dateRange, articleTypes }, api) => {
        try {
          let fullQuery = query;
          if (dateRange) {
            const fromYear = new Date().getFullYear() - parseInt(dateRange, 10);
            fullQuery += ` AND ("${fromYear}"[PDAT] : "3000"[PDAT])`;
          }
          if (articleTypes?.length) {
            const typeFilters = articleTypes.map((t) => `"${t}"[pt]`).join(' OR ');
            fullQuery += ` AND (${typeFilters})`;
          }
          const url = buildPubMedUrl('esearch', {
            term: fullQuery,
            retmax: maxResults,
            usehistory: 'y',
          });
          const response = await fetchWithBackoff(url, { signal: api.signal });
          const data = await response.json();
          return {
            data: {
              pmids: data.esearchresult?.idlist ?? [],
              total: parseInt(data.esearchresult?.count ?? '0', 10),
              query: fullQuery,
            },
          };
        } catch (error) {
          return { error: { status: 'CUSTOM_ERROR', error: String(error) } };
        }
      },
      providesTags: (result, error, arg) => [{ type: 'PubMed', id: arg.query }],
    }),

    // ── PubMed: Fetch article summaries (esummary) ─────────────────────────
    getPubMedDetails: builder.query<RankedArticle[], PubMedDetailsArgs>({
      queryFn: async ({ pmids }, api) => {
        if (!pmids.length) return { data: [] };
        try {
          const url = buildPubMedUrl('esummary', {
            id: pmids.join(','),
            retmax: pmids.length,
          });
          const response = await fetchWithBackoff(url, { signal: api.signal });
          const data = await response.json();
          const result = pmids
            .map((uid) => {
              const docsum = data.result?.[uid];
              if (!docsum) return null;
              return parsePubMedSummary(uid, docsum);
            })
            .filter((a): a is RankedArticle => a !== null);
          return { data: result };
        } catch (error) {
          return { error: { status: 'CUSTOM_ERROR', error: String(error) } };
        }
      },
      providesTags: (result) =>
        result
          ? result.map(({ pmid }) => ({ type: 'ArticleDetails' as const, id: pmid }))
          : ['ArticleDetails'],
    }),

    // ── PubMed: Abstract fetch ─────────────────────────────────────────────
    getPubMedAbstract: builder.query<string, string>({
      queryFn: async (pmid, api) => {
        try {
          const url = buildPubMedUrl('efetch', { id: pmid, rettype: 'abstract', retmode: 'text' });
          const response = await fetchWithBackoff(url, { signal: api.signal });
          const text = await response.text();
          return { data: text.trim() };
        } catch (error) {
          return { error: { status: 'CUSTOM_ERROR', error: String(error) } };
        }
      },
      providesTags: (result, error, pmid) => [{ type: 'ArticleDetails', id: `abstract-${pmid}` }],
    }),

    // ── PubMed: ID-only search (for author/journal pipelines) ─────────────
    searchPubMedIds: builder.query<string[], SearchPubMedIdsArgs>({
      queryFn: async ({ query, maxResults }, api) => {
        try {
          const url = `${PUBMED_BASE}/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=${maxResults}&sort=relevance&retmode=json`;
          const response = await fetchWithBackoff(url, { signal: api.signal });
          const data = await response.json();
          return { data: data.esearchresult?.idlist ?? [] };
        } catch (error) {
          return { error: { status: 'CUSTOM_ERROR', error: String(error) } };
        }
      },
      serializeQueryArgs: ({ queryArgs }) => `${queryArgs.query}__${queryArgs.maxResults}`,
      providesTags: (result, error, arg) => [{ type: 'PubMed', id: `ids__${arg.query}` }],
    }),

    // ── PubMed: Full article details via POST (pmcId, abstract, etc.) ──────
    getArticleDetailsFull: builder.query<Partial<RankedArticle>[], GetArticleDetailsFullArgs>({
      queryFn: async ({ pmids }, api) => {
        if (!pmids.length) return { data: [] };
        try {
          const { fetchArticleDetails } = await import('../../services/pubmedUtils');
          const articles = await fetchArticleDetails(pmids, api.signal);
          return { data: articles };
        } catch (error) {
          return { error: { status: 'CUSTOM_ERROR', error: String(error) } };
        }
      },
      serializeQueryArgs: ({ queryArgs }) => queryArgs.pmids.slice().sort().join(','),
      providesTags: (result) =>
        result
          ? result.map((a) => ({ type: 'ArticleDetails' as const, id: `full-${a.pmid}` }))
          : ['ArticleDetails'],
    }),

    // ── Static: Featured authors JSON ─────────────────────────────────────
    getFeaturedAuthors: builder.query<FeaturedAuthorCategory[], void>({
      queryFn: async () => {
        try {
          const response = await fetch('/src/data/featuredAuthors.json');
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data: FeaturedAuthorCategory[] = await response.json();
          return { data };
        } catch (error) {
          return { error: { status: 'CUSTOM_ERROR', error: String(error) } };
        }
      },
      keepUnusedDataFor: 86400, // cache for 24 h — static data
    }),

    // ── Static: Featured journals JSON (categorized) ──────────────────────
    getFeaturedJournals: builder.query<FeaturedJournalCategory[], void>({
      queryFn: async () => {
        try {
          const response = await fetch('/src/data/featuredJournals.json');
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data: FeaturedJournalCategory[] = await response.json();
          return { data };
        } catch (error) {
          return { error: { status: 'CUSTOM_ERROR', error: String(error) } };
        }
      },
      keepUnusedDataFor: 86400,
    }),

    // ── PubMed: Infinite/paginated search ─────────────────────────────────
    searchPubMedInfinite: builder.infiniteQuery<
      { pmids: string[]; total: number },
      PubMedInfiniteArgs,
      number // page cursor (0-based retstart)
    >({
      infiniteQueryOptions: {
        initialPageParam: 0,
        getNextPageParam: (lastPage, allPages) => {
          const loaded = allPages.flatMap((p) => p.pmids).length;
          return loaded < lastPage.total ? loaded : undefined;
        },
      },
      queryFn: async ({ queryArg, pageParam }, api) => {
        const pageSize = queryArg.pageSize ?? 20;
        try {
          const url = buildPubMedUrl('esearch', {
            term: queryArg.query,
            retmax: pageSize,
            retstart: pageParam,
          });
          const response = await fetchWithBackoff(url, { signal: api.signal });
          const data = await response.json();
          return {
            data: {
              pmids: data.esearchresult?.idlist ?? [],
              total: parseInt(data.esearchresult?.count ?? '0', 10),
            },
          };
        } catch (error) {
          return { error: { status: 'CUSTOM_ERROR', error: String(error) } };
        }
      },
      serializeQueryArgs: ({ queryArgs }) => queryArgs.query,
      providesTags: (result, error, arg) => [{ type: 'PubMed', id: `infinite__${arg.query}` }],
    }),
  }),
});

// ── Exponential backoff fetch ─────────────────────────────────────────────────
async function fetchWithBackoff(url: string, init?: RequestInit): Promise<Response> {
  return fetchWithExternalPolicy(url, init ?? {}, {
    retries: 3,
    baseMs: 1000,
    timeoutMs: 15_000,
    signal: init?.signal ?? undefined,
  });
}

// ── Export hooks ──────────────────────────────────────────────────────────────
export const {
  useSearchPubMedQuery,
  useLazySearchPubMedQuery,
  useGetPubMedDetailsQuery,
  useLazyGetPubMedDetailsQuery,
  useGetPubMedAbstractQuery,
  useLazyGetPubMedAbstractQuery,
  // New endpoints
  useSearchPubMedIdsQuery,
  useLazySearchPubMedIdsQuery,
  useGetArticleDetailsFullQuery,
  useLazyGetArticleDetailsFullQuery,
  useGetFeaturedAuthorsQuery,
  useGetFeaturedJournalsQuery,
  useSearchPubMedInfiniteInfiniteQuery,
} = researchApi;
