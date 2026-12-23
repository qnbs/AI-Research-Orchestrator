/**
 * Retriever for the Non-AI Programmatic Research Engine.
 * Orchestrates PubMed E-utilities and Europe PMC preprint retrieval with batching and rate limiting.
 */

import type { GeneratedQuery, RankedArticle } from '../../types';
import type { RetrievalResult, BuiltQuery } from './types';
import { searchPubMed, fetchArticleDetails } from '../pubmedUtils';
import {
  describePreprintSearch,
  searchPreprints,
  isPreprintRetrievalFailure,
  type PreprintFetchOutcome,
} from '../europePmcUtils';
import { getNcbiApiKey } from '../apiKeyService';
import { AppError, toAppError, isAbortError } from '../../lib/errors';
import { withCircuitBreaker } from '../../lib/circuitBreaker';
import { safeLogWarn } from '../../lib/safeLog';

/** Retrieval options. */
export interface RetrievalOptions {
  /** Research topic in natural language; preprints are searched with this, not the PubMed query. */
  topic: string;
  /** Maximum articles to retrieve from PubMed. */
  maxPubmed?: number;
  /** Maximum preprints to retrieve. */
  maxPreprints?: number;
  /** First publication year of preprints; PubMed gets its range through the built query. */
  minYear?: number;
  /**
   * Treats the queries as steps from strict to wide and stops at the first one that
   * brings the total to this number. Without it every query is sent.
   */
  enoughPubmed?: number;
  /** Include related articles via elink. */
  includeRelated?: boolean;
  /** Signal for cancellation. */
  signal?: AbortSignal;
}

/**
 * Retrieve articles from PubMed and preprint servers based on built queries.
 */
export async function retrieveArticles(
  queries: BuiltQuery[],
  options: RetrievalOptions,
): Promise<RetrievalResult> {
  const maxPubmed = options.maxPubmed ?? 20;
  const maxPreprints = options.maxPreprints ?? 10;
  const allPmids = new Set<string>();
  const allArticles: RankedArticle[] = [];
  const searches: GeneratedQuery[] = [];
  let apiCalls = 0;
  let retrievalErrorCount = 0;

  // Get NCBI API key if available
  let ncbiApiKey: string | null = null;
  try {
    ncbiApiKey = await getNcbiApiKey();
  } catch {
    // Continue without API key
  }

  const enoughPubmed = Math.min(options.enoughPubmed ?? Infinity, maxPubmed);
  const isLadder = options.enoughPubmed !== undefined;

  // Search PubMed for each query
  for (const builtQuery of queries) {
    if (isLadder && allPmids.size >= enoughPubmed) break;
    if (options.signal?.aborted) {
      throw new AppError({
        code: 'STREAM_ABORTED',
        message: 'Retrieval aborted',
        retryable: false,
      });
    }

    const sent = {
      query: builtQuery.query,
      explanation: builtQuery.explanation,
      source: 'pubmed' as const,
      ...(builtQuery.untranslated && { untranslated: builtQuery.untranslated }),
      ...(builtQuery.unverified && { unverified: builtQuery.unverified }),
    };
    try {
      const found = await withCircuitBreaker('pubmed-search', () =>
        searchPubMed(builtQuery.query, maxPubmed, options.signal, ncbiApiKey ?? undefined),
      );
      apiCalls++;
      searches.push({ ...sent, hits: found.total });

      for (const pmid of found.ids) {
        if (!allPmids.has(pmid)) {
          allPmids.add(pmid);
        }
      }
    } catch (error) {
      if (isAbortError(error)) throw toAppError(error, 'pubmed');
      // Continue with other queries on failure
      searches.push({ ...sent, status: 'failed' });
      retrievalErrorCount += 1;
      safeLogWarn(`Query failed: ${builtQuery.query}`, error);
      // An outage says nothing about how many articles exist, so it is no reason to widen.
      if (isLadder) break;
    }
  }

  // Fetch article details in batches
  const pmidArray = [...allPmids].slice(0, maxPubmed);
  if (pmidArray.length > 0) {
    try {
      const articles = await withCircuitBreaker('pubmed-fetch', () =>
        fetchArticleDetails(pmidArray, options.signal, ncbiApiKey ?? undefined),
      );
      apiCalls++;
      // Convert Partial<RankedArticle> to RankedArticle with defaults
      allArticles.push(
        ...articles.map((a) => ({
          // Keeps DOI, publication types, abstract status and retrieval stamps.
          ...a,
          pmid: a.pmid ?? '',
          pmcId: a.pmcId,
          title: a.title ?? '',
          authors: a.authors ?? '',
          journal: a.journal ?? '',
          pubYear: a.pubYear ?? '',
          summary: a.summary ?? '',
          relevanceScore: a.relevanceScore ?? 0,
          relevanceExplanation: a.relevanceExplanation ?? '',
          keywords: a.keywords ?? [],
          isOpenAccess: a.isOpenAccess ?? false,
          articleType: a.articleType,
        })),
      );
    } catch (error) {
      if (isAbortError(error)) throw toAppError(error, 'pubmed');
      // Isolate this failure like the per-query search failures above — a details-fetch
      // error must not block preprint retrieval; the caller records empty retrieval without
      // substituting synthetic demo fixtures (ADR 0016).
      retrievalErrorCount += 1;
      safeLogWarn('PubMed article-detail fetch failed:', error);
    }
  }

  // Search preprint servers through Europe PMC
  let preprintArticles: RankedArticle[] = [];
  let preprintFetchOutcome: PreprintFetchOutcome | undefined;
  if (maxPreprints > 0 && !options.signal?.aborted) {
    try {
      const fetched = await searchPreprints(
        options.topic,
        maxPreprints,
        options.signal,
        options.minYear,
      );
      apiCalls++;
      preprintFetchOutcome = fetched.outcome;
      searches.push(...describePreprintSearch(fetched));
      if (isPreprintRetrievalFailure(fetched.outcome)) {
        retrievalErrorCount += 1;
        safeLogWarn('Preprint retrieval unavailable:', fetched.outcome, fetched.httpStatus);
      }
      preprintArticles = fetched.articles.map((article) => ({
        ...article,
        relevanceScore: 50, // Default score, will be re-ranked
        relevanceExplanation: 'Preprint (initial score)',
      }));
    } catch (error) {
      if (options.signal?.aborted) {
        throw toAppError(new DOMException('Aborted', 'AbortError'), 'europepmc');
      }
      if (isAbortError(error)) throw toAppError(error, 'europepmc');
      retrievalErrorCount += 1;
      preprintFetchOutcome = 'network_error';
      safeLogWarn('Preprint search failed:', error);
    }
  }

  return {
    pubmedArticles: allArticles,
    preprintArticles,
    pubmedCount: allArticles.length,
    preprintCount: preprintArticles.length,
    searches,
    apiCalls,
    retrievalErrorCount,
    preprintFetchOutcome,
  };
}
