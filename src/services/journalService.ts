import { Article, JournalCandidate, JournalProfile } from '../types';
import {
  disambiguateJournal as disambiguateJournalWithAI,
  generateJournalProfileAnalysis as generateProfileWithGemini,
  suggestJournals as suggestJournalsWithAI,
} from './geminiService';
import { searchPubMedForIds, fetchArticleDetails } from './pubmedUtils';
import { buildQueryLadder, FREE_FULL_TEXT_FILTER } from './nonAi/queryBuilder';
import type { JournalArticlesContext } from './nonAi/journalProfiler';
import type { Settings } from '../types';
import { safeLogError } from '../lib/safeLog';

const JOURNAL_ARTICLE_LIMIT = 50;
/** Stop widening the topic query ladder once at least this many articles match (#570). */
const ENOUGH_JOURNAL_ARTICLES = 10;

function buildJournalSearchQueries(journalName: string, topic: string, onlyOa: boolean): string[] {
  const journalClause = `"${journalName}"[Journal]`;
  // PMC-linked free full text — aligns with `isOpenAccess` (PMC id present), not journal-level OA policy.
  const filterClause = onlyOa ? FREE_FULL_TEXT_FILTER : 'hasabstract[text]';
  const trimmedTopic = topic.trim();

  if (!trimmedTopic) {
    return [`${journalClause} AND (${filterClause})`];
  }

  return buildQueryLadder(trimmedTopic, { language: 'all' }).map(
    (step) => `(${journalClause}) AND (${step.query}) AND (${filterClause})`,
  );
}

async function collectJournalPmids(queries: string[], signal?: AbortSignal): Promise<string[]> {
  const collected = new Set<string>();
  for (const query of queries) {
    const ids = await searchPubMedForIds(query, JOURNAL_ARTICLE_LIMIT, signal);
    for (const id of ids) {
      collected.add(id);
      if (collected.size >= JOURNAL_ARTICLE_LIMIT) break;
    }
    if (collected.size >= ENOUGH_JOURNAL_ARTICLES) break;
  }
  return Array.from(collected);
}

/**
 * Searches for articles on a topic within a specific journal.
 * Reuses the step-by-step query broadening ladder (#570) so multi-word topics do not require one rigid phrase.
 * @param journalName - The name of the journal.
 * @param topic - The user-provided research topic (optional).
 * @param onlyOa - Whether to restrict results to articles with free full text in PMC.
 * @returns A promise that resolves to an array of `Article` objects.
 */
export const findArticlesInJournal = async (
  journalName: string,
  topic: string,
  onlyOa = true,
  signal?: AbortSignal,
): Promise<Article[]> => {
  const queries = buildJournalSearchQueries(journalName, topic, onlyOa);

  try {
    const pmids = await collectJournalPmids(queries, signal);
    if (pmids.length === 0) {
      return [];
    }
    const articles = await fetchArticleDetails(pmids, signal);

    const mapped = articles.map(
      (a) =>
        ({
          ...a,
          relevanceScore: 0, // Not applicable for this type of search
          relevanceExplanation: 'N/A',
          keywords: [],
        }) as Article,
    );

    if (onlyOa) {
      return mapped.filter((a) => a.isOpenAccess);
    }

    return mapped;
  } catch (error) {
    safeLogError('Error finding articles in journal:', error);
    throw error;
  }
};

/**
 * Generates an AI-powered analysis for a journal.
 * @param journalName - The name of the journal.
 * @param aiSettings - The AI settings from context.
 * @param signal - Optional abort signal.
 * @param articles - Recently fetched articles used to ground focus areas and metrics.
 * @param options - Context on how `articles` were filtered (prevents circular OA rate computation).
 * @returns A promise that resolves to a `JournalProfile` object.
 */
export const generateJournalProfileAnalysis = async (
  journalName: string,
  aiSettings: Settings['ai'],
  signal?: AbortSignal,
  articlesContext: JournalArticlesContext = [],
): Promise<JournalProfile> => {
  try {
    return await generateProfileWithGemini(journalName, aiSettings, signal, articlesContext);
  } catch (error) {
    safeLogError('Error in journal profile generation service call:', error);
    throw error;
  }
};

/**
 * Disambiguates a journal name into candidate journals (name variants, abbreviations).
 */
export const disambiguateJournal = async (
  journalName: string,
  aiSettings: Settings['ai'],
  signal?: AbortSignal,
): Promise<JournalCandidate[]> => {
  try {
    return await disambiguateJournalWithAI(journalName, aiSettings, signal);
  } catch (error) {
    safeLogError('Error in journal disambiguation service call:', error);
    throw error;
  }
};

/**
 * Suggests prominent journals for a field of study.
 */
export const suggestJournals = async (
  fieldOfStudy: string,
  aiSettings: Settings['ai'],
  signal?: AbortSignal,
): Promise<{ name: string; description: string }[]> => {
  try {
    return await suggestJournalsWithAI(fieldOfStudy, aiSettings, signal);
  } catch (error) {
    safeLogError('Error in journal suggestion service call:', error);
    throw error;
  }
};
