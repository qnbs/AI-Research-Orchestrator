import { AggregatedArticle, KnowledgeBaseEntry } from '../types';
import { sanitizeReportForExport } from '../lib/reportExportProvenance';
import { getAppReleaseInfo } from '../lib/appReleaseInfo';
import { downloadUtf8File } from '../lib/exportSafety';
import { APP_NAME } from './exportText';

export { sanitizeCsvFormulaInjection } from '../lib/exportSafety';
export { exportToPdf, exportKnowledgeBaseToPdf } from './exportPdf';
export { exportToCsv, exportInsightsToCsv } from './exportCsv';
export { exportCitations } from './exportCitations';

const createJsonExport = <T>(data: T, type: string, count: number) => {
  const release = getAppReleaseInfo();
  const exportObject = {
    meta: {
      appName: APP_NAME,
      appVersion: release.appVersion,
      buildCommitSha: release.buildCommitSha,
      dexieSchemaVersion: release.dexieSchemaVersion,
      swCacheVersion: release.swCacheVersion,
      exportDate: new Date().toISOString(),
      importEnvelopeVersion: 1,
      type,
      count,
    },
    data,
  };
  const jsonString = JSON.stringify(exportObject, null, 2);
  const date = new Date().toISOString().split('T')[0];
  downloadUtf8File(
    jsonString,
    `ai_research_orchestration_author_${type}_${date}.json`,
    'application/json;charset=utf-8',
  );
};

export const exportHistoryToJson = (entries: KnowledgeBaseEntry[]): void => {
  const sanitized = entries.map((entry) => {
    if (entry.sourceType === 'research' && entry.report) {
      const { report } = sanitizeReportForExport(entry.report);
      return { ...entry, report };
    }
    return entry;
  });
  createJsonExport(sanitized, 'history', sanitized.length);
};

export const exportKnowledgeBaseToJson = (articles: AggregatedArticle[]): void => {
  createJsonExport(articles, 'knowledge-base-articles', articles.length);
};
