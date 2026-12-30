import type {
  AggregatedArticle,
  KnowledgeBaseEntry,
  RankedArticle,
  ResearchReport,
} from '../types';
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

/** What every table exported from a report has to say about it. */
export const exportFacts = ({
  completionStatus,
  generationProvenance,
}: Pick<ResearchReport, 'completionStatus' | 'generationProvenance'>) => ({
  partial: completionStatus === 'partial',
  generatedBy: describeReportOrigin(generationProvenance),
});

/** The articles of an open report, which has no library entry yet. */
export function articlesForExport(report: ResearchReport, topic: string): AggregatedArticle[] {
  const { generatedBy } = exportFacts(report);
  return report.rankedArticles.map((article) => ({
    ...article,
    sourceTitle: topic,
    sourceId: `current-report-${article.pmid}`,
    generatedBy,
  }));
}
