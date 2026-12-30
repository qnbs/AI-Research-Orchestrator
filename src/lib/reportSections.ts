import type { ResearchReport } from '../types';
import { isNothingRated } from './relevanceScore';

/** The sections in reading order; the sources are only listed when there are any. */
export const listSections = (report: ResearchReport): { key: string; count?: number }[] => [
  { key: 'synthesis' },
  { key: 'insights', count: report.aiGeneratedInsights.length },
  { key: 'visualization' },
  { key: 'keywords', count: report.overallKeywords.length },
  { key: 'articles', count: report.rankedArticles.length },
  { key: 'queries', count: report.generatedQueries.length },
  ...(report.sources?.length ? [{ key: 'sources', count: report.sources.length }] : []),
  { key: 'chat' },
];

/** The key of a section title. Articles that were not rated must not be called ranked. */
export const sectionTitleKey = (key: string, { rankedArticles }: ResearchReport) =>
  key === 'articles' && isNothingRated(rankedArticles)
    ? 'report.accordion.articlesFound'
    : `report.accordion.${key}`;
