import { isRated } from '../lib/relevanceScore';
import { AggregatedArticle, ResearchReport, Settings, type CsvExportColumn } from '../types';
import { csvPartialProvenanceRow } from '../lib/reportExportProvenance';
import { articleExternalUrl } from '../lib/sourceIdentifier';
import { exportIdentifiers, formatSourceList } from '../lib/exportIdentifiers';
import { downloadUtf8File, sanitizeCsvFormulaInjection } from '../lib/exportSafety';

/** Quote when a delimiter, quote, or line break would split or unmask a cell. */
function quoteCsvField(str: string, delimiter: string): string {
  if (str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Column choices saved before `doi` and `identifier` existed would drop the identifier
 * of every article without a PMID, so the typed identifier is added next to the PMID.
 */
function withIdentifierColumn(
  columns: readonly CsvExportColumn[],
  articles: readonly AggregatedArticle[],
): readonly CsvExportColumn[] {
  const losesIdentifier =
    columns.includes('pmid') &&
    !columns.includes('identifier') &&
    articles.some((article) => !exportIdentifiers(article).pmid);
  return losesIdentifier
    ? columns.flatMap((column) => (column === 'pmid' ? [column, 'identifier' as const] : [column]))
    : columns;
}

/** Not rated is not the same as rated with 0. */
const scoreCell = (article: AggregatedArticle): number | string =>
  isRated(article) ? article.relevanceScore : '';

const reasonCell = (article: AggregatedArticle): string =>
  isRated(article) ? article.relevanceExplanation : '';

/** What a file has to say about its report. */
type ExportFacts = { partial?: boolean; generatedBy?: string };

export const exportToCsv = (
  articlesToExport: AggregatedArticle[],
  topic: string,
  settings: Settings['export']['csv'],
  options?: ExportFacts,
): void => {
  const escapeCsvField = (field: unknown): string => {
    if (field === null || field === undefined) return '';
    const str = sanitizeCsvFormulaInjection(String(field));
    return quoteCsvField(str, settings.delimiter);
  };

  const headers = withIdentifierColumn(settings.columns, articlesToExport);
  // Who rated and summarized belongs to the data, whatever columns were chosen.
  const reportOrigin = options?.generatedBy;
  const hasOrigin = [{ generatedBy: reportOrigin }, ...articlesToExport].some(
    ({ generatedBy }) => generatedBy,
  );
  const rows = articlesToExport.map((article) => {
    const articleUrl = articleExternalUrl(article);
    const ids = exportIdentifiers(article);
    const pmcidUrl = ids.pmcid ? `https://www.ncbi.nlm.nih.gov/pmc/articles/${ids.pmcid}/` : '';

    const rowData: Record<CsvExportColumn, string | number | boolean> = {
      pmid: ids.pmid,
      doi: ids.doi,
      identifier: ids.label,
      pmcId: ids.pmcid,
      title: article.title,
      authors: article.authors,
      journal: article.journal,
      pubYear: article.pubYear,
      summary: article.summary,
      aiSummary: article.aiSummary ?? '',
      relevanceScore: scoreCell(article),
      relevanceExplanation: reasonCell(article),
      keywords: (article.keywords || []).join('; '),
      customTags: article.customTags?.join('; ') || '',
      sourceTitle: article.sourceTitle || topic,
      isOpenAccess: article.isOpenAccess,
      articleType: article.articleType || 'N/A',
      URL: articleUrl,
      PMCID_URL: pmcidUrl,
    };

    return [
      ...headers.map((header) => escapeCsvField(rowData[header])),
      ...(hasOrigin ? [escapeCsvField(article.generatedBy)] : []),
    ].join(settings.delimiter);
  });

  // Without articles the origin still needs a row of its own.
  if (articlesToExport.length === 0 && hasOrigin) {
    rows.push([...headers.map(() => ''), escapeCsvField(reportOrigin)].join(settings.delimiter));
  }

  const headerNames = [...headers, ...(hasOrigin ? ['generatedBy'] : [])];
  const headerLine = headerNames.join(settings.delimiter);
  const watermarkRow = csvPartialProvenanceRow(
    Boolean(options?.partial),
    headerNames.length,
    settings.delimiter,
  );
  const csvContent = [headerLine, ...(watermarkRow ? [watermarkRow] : []), ...rows].join('\n');
  downloadUtf8File(
    csvContent,
    `report_export_${topic.substring(0, 20).replace(/\s/g, '_')}.csv`,
    'text/csv;charset=utf-8;',
  );
};

export const exportInsightsToCsv = (
  insights: ResearchReport['aiGeneratedInsights'],
  topic: string,
  options?: ExportFacts,
): void => {
  const generatedBy = options?.generatedBy;
  const escapeCsvField = (field: unknown): string => {
    if (field === null || field === undefined) return '';
    const str = sanitizeCsvFormulaInjection(String(field));
    return quoteCsvField(str, ',');
  };

  const headers = [
    'ReportTopic',
    'Question',
    'Answer',
    'Supporting Sources',
    ...(generatedBy ? ['generatedBy'] : []),
  ];
  // Without insights the origin still needs a row of its own.
  const noInsight = { question: '', answer: '', supportingArticles: [] };
  const listed = insights.length === 0 && generatedBy ? [noInsight] : insights;
  const rows = listed.map((insight) =>
    [
      topic,
      insight.question,
      insight.answer,
      formatSourceList(insight.supportingArticles),
      ...(generatedBy ? [generatedBy] : []),
    ]
      .map(escapeCsvField)
      .join(','),
  );

  const headerLine = headers.join(',');
  const watermarkRow = csvPartialProvenanceRow(Boolean(options?.partial), headers.length, ',');
  const csvContent = [headerLine, ...(watermarkRow ? [watermarkRow] : []), ...rows].join('\n');
  downloadUtf8File(
    csvContent,
    `ai_insights_${topic.substring(0, 20).replace(/\s/g, '_')}.csv`,
    'text/csv;charset=utf-8;',
  );
};
