import type { ReportStatus, ResearchReport } from '../types';

/** High-level Orchestrator task phases (master prompt §10). */
export type OrchestratorTaskPhase =
  | 'compose'
  | 'running'
  | 'streaming'
  | 'partial'
  | 'complete'
  | 'no_results'
  | 'retrieval_failed'
  | 'offline'
  | 'error';

/** End states of a finished run that retrieved no literature; it must never read as "complete". */
const EMPTY_RUN_PHASES: Partial<
  Record<NonNullable<ResearchReport['retrievalOutcome']>, OrchestratorTaskPhase>
> = {
  zero_results: 'no_results',
  retrieval_failed: 'retrieval_failed',
  offline_without_demo: 'offline',
};

/** End states where the same search can succeed later. */
export const canRetryRun = (phase: OrchestratorTaskPhase): boolean =>
  phase === 'retrieval_failed' || phase === 'offline' || phase === 'error';

export function resolveOrchestratorTaskPhase(args: {
  reportStatus: ReportStatus;
  hasReport: boolean;
  /** Reserved for future brief-aware compose detection; idle always maps to compose. */
  hasBrief?: boolean;
  retrievalOutcome?: ResearchReport['retrievalOutcome'];
}): OrchestratorTaskPhase {
  const { reportStatus, hasReport, retrievalOutcome } = args;
  if (reportStatus === 'generating') return 'running';
  if (reportStatus === 'streaming') return 'streaming';
  if (reportStatus === 'partial') return 'partial';
  if (reportStatus === 'error') return 'error';
  if (reportStatus === 'done' || hasReport) {
    return (retrievalOutcome && EMPTY_RUN_PHASES[retrievalOutcome]) ?? 'complete';
  }
  return 'compose';
}

export function orchestratorBriefStatusKey(
  phase: OrchestratorTaskPhase,
  isSaved: boolean,
): `orchestrator.brief.status.${string}` {
  switch (phase) {
    case 'running':
      return 'orchestrator.brief.status.running';
    case 'streaming':
      return 'orchestrator.brief.status.streaming';
    case 'partial':
      return 'orchestrator.brief.status.partial';
    case 'error':
      return 'orchestrator.brief.status.error';
    case 'no_results':
      return 'orchestrator.brief.status.no_results';
    case 'retrieval_failed':
      return 'orchestrator.brief.status.retrieval_failed';
    case 'offline':
      return 'orchestrator.brief.status.offline';
    case 'complete':
      return isSaved
        ? 'orchestrator.brief.status.complete_saved'
        : 'orchestrator.brief.status.complete_unsaved';
    default:
      return 'orchestrator.brief.status.running';
  }
}

export function shouldShowResearchBrief(args: {
  researchTopic: string | null | undefined;
  reportStatus: ReportStatus;
  hasReport: boolean;
  editingBrief: boolean;
}): boolean {
  if (args.editingBrief) return false;
  const topic = args.researchTopic?.trim();
  if (!topic) return false;
  return (
    args.reportStatus === 'generating' ||
    args.reportStatus === 'streaming' ||
    args.reportStatus === 'partial' ||
    args.reportStatus === 'error' ||
    args.hasReport
  );
}

export function shouldShowComposeForm(args: {
  showBrief: boolean;
  editingBrief: boolean;
  reportStatus: ReportStatus;
  hasReport: boolean;
}): boolean {
  if (args.editingBrief) return true;
  if (args.showBrief) return false;
  if (args.reportStatus === 'idle' && !args.hasReport) return true;
  return false;
}
