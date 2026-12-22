/**
 * Retriever for the Non-AI Programmatic Research Engine.
 * Orchestrates PubMed E-utilities and arXiv retrieval with batching and rate limiting.
 */

import type { RankedArticle } from '../../types';
import type { RetrievalResult, BuiltQuery } from './types';
import { searchPubMedForIds, fetchArticleDetails } from '../pubmedUtils';
import {
  searchAndFetchArxivDetailed,
  isArxivRetrievalFailure,
  type ArxivFetchOutcome,
} from '../arxivUtils';
import { getNcbiApiKey } from '../apiKeyService';
import { AppError, toAppError, isAbortError } from '../../lib/errors';
import { withCircuitBreaker } from '../../lib/circuitBreaker';
import { safeLogWarn } from '../../lib/safeLog';

/** Retrieval options. */
export interface RetrievalOptions {
  /** Research topic in natural language; arXiv is searched with this, not the PubMed query. */
  topic: string;
  /** Maximum articles to retrieve from PubMed. */
  maxPubmed?: number;
  /** Maximum articles to retrieve from arXiv. */
  maxArxiv?: number;
  /** Include related articles via elink. */
  includeRelated?: boolean;
  /** Signal for cancellation. */
  signal?: AbortSignal;
}

/**
 * Retrieve articles from PubMed and arXiv based on built queries.
 */
export async function retrieveArticles(
  queries: BuiltQuery[],
  options: RetrievalOptions,
): Promise<RetrievalResult> {
  const maxPubmed = options.maxPubmed ?? 20;
  const maxArxiv = options.maxArxiv ?? 10;
  const allPmids = new Set<string>();
  const allArticles: RankedArticle[] = [];
  let apiCalls = 0;
  let retrievalErrorCount = 0;

  // Get NCBI API key if available
  let ncbiApiKey: string | null = null;
  try {
    ncbiApiKey = await getNcbiApiKey();
  } catch {
    // Continue without API key
  }

  // Search PubMed for each query
  for (const builtQuery of queries) {
    if (options.signal?.aborted) {
      throw new AppError({
        code: 'STREAM_ABORTED',
        message: 'Retrieval aborted',
        retryable: false,
      });
    }

    try {
      const pmidBatch = await withCircuitBreaker('pubmed-search', () =>
        searchPubMedForIds(builtQuery.query, maxPubmed, options.signal, ncbiApiKey ?? undefined),
      );
      apiCalls++;

      for (const pmid of pmidBatch) {
        if (!allPmids.has(pmid)) {
          allPmids.add(pmid);
        }
      }
    } catch (error) {
      if (isAbortError(error)) throw toAppError(error, 'pubmed');
      // Continue with other queries on failure
      retrievalErrorCount += 1;
      safeLogWarn(`Query failed: ${builtQuery.query}`, error);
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
      // error must not block arXiv retrieval; the caller records empty retrieval without
      // substituting synthetic demo fixtures (ADR 0016).
      retrievalErrorCount += 1;
      safeLogWarn('PubMed article-detail fetch failed:', error);
    }
  }

  // Search arXiv
  let arxivArticles: RankedArticle[] = [];
  let arxivFetchOutcome: ArxivFetchOutcome | undefined;
  if (maxArxiv > 0 && !options.signal?.aborted) {
    try {
      const arxivFetch = await withCircuitBreaker(
        'arxiv',
        () => searchAndFetchArxivDetailed(options.topic, maxArxiv, options.signal),
        { isFailure: (result) => isArxivRetrievalFailure(result.outcome) },
      );
      apiCalls++;
      arxivFetchOutcome = arxivFetch.outcome;
      if (isArxivRetrievalFailure(arxivFetch.outcome)) {
        retrievalErrorCount += 1;
        safeLogWarn('arXiv retrieval unavailable:', arxivFetch.outcome, arxivFetch.httpStatus);
      }
      arxivArticles = arxivFetch.articles.map((article) => ({
        pmid: article.pmid ?? '',
        pmcId: article.pmcId,
        title: article.title ?? '',
        authors: article.authors ?? '',
        journal: article.journal ?? '',
        pubYear: article.pubYear ?? '',
        summary: article.summary ?? '',
        relevanceScore: 50, // Default score, will be re-ranked
        relevanceExplanation: 'arXiv preprint (initial score)',
        keywords: article.keywords ?? [],
        isOpenAccess: article.isOpenAccess ?? true,
        articleType: article.articleType ?? 'Preprint',
      }));
    } catch (error) {
      if (options.signal?.aborted) {
        throw toAppError(new DOMException('Aborted', 'AbortError'), 'arxiv');
      }
      if (isAbortError(error)) throw toAppError(error, 'arxiv');
      retrievalErrorCount += 1;
      arxivFetchOutcome = 'network_error';
      safeLogWarn('arXiv search failed:', error);
    }
  }

  return {
    pubmedArticles: allArticles,
    arxivArticles,
    pubmedCount: allArticles.length,
    arxivCount: arxivArticles.length,
    apiCalls,
    retrievalErrorCount,
    arxivFetchOutcome,
  };
}
