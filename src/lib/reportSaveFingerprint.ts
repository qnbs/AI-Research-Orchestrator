import type { ResearchInput, ResearchReport } from '../types';

function canonicalizeReport(report: ResearchReport): ResearchReport {
  return {
    ...report,
    rankedArticles: (report.rankedArticles ?? []).map((article) => ({
      ...article,
      customTags: article.customTags ? [...article.customTags].sort() : article.customTags,
    })),
  };
}

/**
 * Stable snapshot key for “which report snapshot was persisted” — used so a late-finishing
 * save cannot mark a newer or edited in-memory report as saved (CodeRabbit F-02 follow-up).
 * Includes full `ResearchInput` and the complete `ResearchReport` with sorted per-article
 * custom tag arrays so omitted fields and delimiter-containing tags remain distinct.
 */
export function computeReportSaveFingerprint(
  input: ResearchInput | null,
  report: ResearchReport | null,
): string | null {
  if (!input || !report) return null;
  return JSON.stringify({
    input,
    report: canonicalizeReport(report),
  });
}
