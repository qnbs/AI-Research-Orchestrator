import type { ResearchInput, ResearchReport } from '../types';

function rankedArticleTagEntries(report: ResearchReport): [string, string[]][] {
  return (report.rankedArticles ?? [])
    .map((a): [string, string[]] => [a.pmid, [...(a.customTags ?? [])].sort()])
    .sort(([pmidA], [pmidB]) => pmidA.localeCompare(pmidB));
}

/**
 * Stable digest for “which report snapshot was persisted” — used so a late-finishing
 * save cannot mark a newer in-memory report as saved (CodeRabbit F-02 follow-up).
 * Includes full `ResearchInput`, full synthesis (not only length — catches same-length edits),
 * and structured per-article tag sets so delimiter-containing tags stay distinct.
 */
export function computeReportSaveFingerprint(
  input: ResearchInput | null,
  report: ResearchReport | null,
): string | null {
  if (!input || !report) return null;
  return JSON.stringify({
    input,
    synthesis: report.synthesis,
    rankedPmids: (report.rankedArticles ?? []).map((a) => a.pmid),
    tags: rankedArticleTagEntries(report),
    completion: report.completionStatus ?? null,
    cancelledAt: report.cancelledAt ?? null,
  });
}
