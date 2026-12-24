import type { AggregatedArticle, KnowledgeBaseEntry, RankedArticle } from '../types';
import { describeReportOrigin } from './reportOrigin';

/** An article together with the library entry it comes from. */
export function aggregateArticle(
  article: RankedArticle,
  entry: KnowledgeBaseEntry,
): AggregatedArticle {
  const generatedBy =
    entry.sourceType === 'research'
      ? describeReportOrigin(entry.report?.generationProvenance)
      : undefined;
  return {
    ...article,
    sourceId: entry.id,
    sourceTitle: entry.title,
    ...(generatedBy ? { generatedBy } : {}),
  };
}
