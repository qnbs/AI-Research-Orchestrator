/**
 * Types for the Non-AI Programmatic Research Engine.
 * Provides shared interfaces for deterministic, offline-capable literature research.
 */

import type { GeneratedQuery, RankedArticle } from '../../types';
import type { PreprintFetchOutcome } from '../europePmcUtils';

/** Badge string for Non-AI (deterministic) mode outputs. */
export const HEURISTIC_BADGE = 'Heuristic mode';

/** Query builder output with explanation. */
export interface BuiltQuery {
  /** The constructed PubMed E-utilities query string. */
  query: string;
  /** Human-readable explanation of query construction. */
  explanation: string;
  /** Detected MeSH terms used in query. */
  meshTerms: string[];
  /** Detected synonyms/phrases expanded. */
  expandedTerms: string[];
  /** German topic words that are missing from the query, see `GeneratedQuery`. */
  untranslated?: string[];
  /** Words of a German topic that were sent as they are. */
  unverified?: string[];
}

/** Retrieval result from PubMed and preprint servers. */
export interface RetrievalResult {
  /** Articles fetched from PubMed. */
  pubmedArticles: RankedArticle[];
  /** Preprints fetched. */
  preprintArticles: RankedArticle[];
  /** Total count from PubMed. */
  pubmedCount: number;
  /** Total count of preprints. */
  preprintCount: number;
  /** Every search that was sent, in order, with its number of matches. */
  searches: GeneratedQuery[];
  /** API calls made (for rate limiting awareness). */
  apiCalls: number;
  /** Non-abort retrieval errors swallowed while attempting sources (P0 quarantine). */
  retrievalErrorCount?: number;
  /** Last preprint fetch outcome when preprints were requested. */
  preprintFetchOutcome?: PreprintFetchOutcome;
}

/** Ranking feature weights for BM25/TF-IDF hybrid. */
export interface RankingWeights {
  /** Weight for MeSH overlap score (0-1). */
  meshOverlap: number;
  /** Weight for publication type boost (0-1). */
  pubTypeBoost: number;
  /** Weight for recency decay (0-1). */
  recencyDecay: number;
  /** Weight for open access preference (0-1). */
  openAccess: number;
  /** Weight for keyword density (0-1). */
  keywordDensity: number;
}

/** Default ranking weights optimized for systematic reviews. */
export const DEFAULT_RANKING_WEIGHTS: RankingWeights = {
  meshOverlap: 0.3,
  pubTypeBoost: 0.25,
  recencyDecay: 0.2,
  openAccess: 0.15,
  keywordDensity: 0.1,
};

/**
 * Feature weights zeroed so prompt pre-rank is BM25+ term match only
 * (no recency / pub-type / OA / density mix).
 */
export const LEXICAL_ONLY_RANKING_WEIGHTS: RankingWeights = {
  meshOverlap: 0,
  pubTypeBoost: 0,
  recencyDecay: 0,
  openAccess: 0,
  keywordDensity: 0,
};

/** Scoring explanation for a ranked article. */
export interface ScoringExplanation {
  /** Uncalibrated BM25+ term contribution (not a 0–100 probability). */
  baseScore: number;
  /** MeSH overlap contribution. */
  meshOverlap: number;
  /** Publication type boost applied. */
  pubTypeBoost: number;
  /** Recency decay factor. */
  recencyDecay: number;
  /** Open access bonus. */
  openAccess: number;
  /** Keyword density score. */
  keywordDensity: number;
  /** Human-readable explanation. */
  explanation: string;
}

/** Extractive synthesis result. */
export interface ExtractiveSynthesis {
  /** TL;DR summary (extracted sentences). */
  tldr: string;
  /** Key findings with PMID citations. */
  keyFindings: Array<{
    pmid: string;
    sentence: string;
    score: number;
  }>;
  /** Synthesis mode identifier. */
  synthesisMode: 'extractive-template';
}

/** Chat session interface shared by live-provider and Non-AI adapters. */
export interface ReportChatSession {
  sendMessageStream(params: {
    message: string;
  }): Promise<AsyncGenerator<{ text?: string }, void, unknown>>;
}

/** Template-based narrative section. */
export interface NarrativeSection {
  /** Section title. */
  title: string;
  /** Section content with embedded citations. */
  content: string;
  /** PMIDs referenced in this section. */
  pmids: string[];
}
