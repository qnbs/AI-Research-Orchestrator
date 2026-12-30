import type {
  AggregatedArticle,
  KnowledgeBaseEntry,
  RankedArticle,
  ResearchReport,
} from '../types';
import { describeReportOrigin } from './reportOrigin';

const entryOrigin = (entry: KnowledgeBaseEntry): string | undefined =>
  entry.sourceType === 'research'
    ? describeReportOrigin(entry.report?.generationProvenance)
    : undefined;

/** Taken over earlier, or absent. Imported files can hold anything in this place. */
const takenRating = ({ ratedBy }: RankedArticle): string | undefined =>
  typeof ratedBy === 'string' && ratedBy ? ratedBy : undefined;

/** The origin of a report, and of the rating if that came from another one. */
function withTakenRating(origin: string | undefined, article: RankedArticle): string | undefined {
  const ratedBy = takenRating(article);
  if (!ratedBy) return origin;
  const taken = `rating taken from another report (${ratedBy})`;
  return origin ? `${origin}; ${taken}` : taken;
}

/** Who gave the rating of an article in the library. */
export const ratingOrigin = (article: RankedArticle, entry: KnowledgeBaseEntry): string =>
  takenRating(article) ?? entryOrigin(entry) ?? 'origin not recorded';

/** An article together with the library entry it comes from. */
export function aggregateArticle(
  article: RankedArticle,
  entry: KnowledgeBaseEntry,
): AggregatedArticle {
  const generatedBy = withTakenRating(entryOrigin(entry), article);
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
    generatedBy: withTakenRating(generatedBy, article),
  }));
}
