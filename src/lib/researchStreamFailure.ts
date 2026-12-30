import type { Dispatch, SetStateAction } from 'react';
import type { AgentName, ReportStatus, ResearchInput, ResearchReport } from '../types';
import type { AppDispatch } from '../store/store';
import { completeTrace, setAgentStatus } from '../store/slices/agentDebugSlice';
import { saveResearchCheckpoint } from '../services/databaseService';
import { createResearchCheckpoint, isResumableCheckpoint } from './researchCheckpoint';
import { isAbortError, isAppError, toAppError } from './errors';
import { safeLogError } from './safeLog';

export interface ResearchFailureNotification {
  id: number;
  message: string;
  type: 'success' | 'error';
}

export interface HandleResearchStreamFailureParams {
  error: unknown;
  currentGenerationId: number;
  getActiveGenerationId: () => number;
  input: ResearchInput;
  phase: string;
  finalReport: ResearchReport | null;
  finalSynthesis: string;
  /**
   * Adds who answered and what it cost so far. A failed or cancelled run has used
   * the model all the same, so its report and checkpoint must say so.
   */
  stampReport?: (report: ResearchReport) => ResearchReport;
  previousAgent: AgentName | null;
  dispatch: AppDispatch;
  setReport: Dispatch<SetStateAction<ResearchReport | null>>;
  setReportStatus: (status: ReportStatus) => void;
  setError: (message: string | null) => void;
  setNotification: (notification: ResearchFailureNotification | null) => void;
  persistCheckpoint?: typeof saveResearchCheckpoint;
}

const asItIs = (report: ResearchReport): ResearchReport => report;

export async function handleResearchStreamFailure({
  error,
  currentGenerationId,
  getActiveGenerationId,
  input,
  phase,
  finalReport: unstampedReport,
  finalSynthesis,
  stampReport = asItIs,
  previousAgent,
  dispatch,
  setReport,
  setReportStatus,
  setError,
  setNotification,
  persistCheckpoint = saveResearchCheckpoint,
}: HandleResearchStreamFailureParams): Promise<void> {
  if (getActiveGenerationId() !== currentGenerationId) {
    return;
  }

  const finalReport = unstampedReport && stampReport(unstampedReport);
  const aborted = isAbortError(error);
  const appErr = toAppError(error, phase);
  const mergedSynthesis = finalSynthesis || (finalReport?.synthesis ?? '');
  // Stamped once so every place that surfaces this report (the visible one, the checkpoint
  // and reportStatus) agrees it is incomplete, whether the user cancelled the run or an
  // error or a limit ended it. Neither passes the finalization of a finished run (claim
  // extraction, grounded-synthesis assessment in useResearchSession.ts); without the mark
  // the report would be saved, exported and opened again like a finished one.
  const partialReport: ResearchReport | null = finalReport && {
    ...finalReport,
    synthesis: mergedSynthesis,
    completionStatus: 'partial',
    cancelledAtPhase: phase,
    cancelledAt: Date.now(),
  };

  // Shown now, in the same tick as the entry check above and before the checkpoint is
  // stored: the mark, who answered and what it cost must reach the screen even if there is
  // nothing to resume or storing fails, and the UI must leave `streaming` at once. The
  // generation-id guard below still protects the notification after the await.
  if (partialReport) {
    setReport(partialReport);
    setReportStatus('partial');
  }

  const checkpoint = createResearchCheckpoint({
    input,
    phase,
    reason: aborted ? 'abort' : 'error',
    report: partialReport,
    synthesisSoFar: finalSynthesis,
    errorMessage: aborted ? undefined : appErr.toUserMessage(),
  });

  if (isResumableCheckpoint(checkpoint)) {
    try {
      await persistCheckpoint(checkpoint);
      // Re-check after the async persist gap: a new run may have started (and
      // already set its own report/notification) while this one's checkpoint
      // write was still in flight - never let a stale run overwrite it.
      if (getActiveGenerationId() === currentGenerationId) {
        setNotification({
          id: Date.now(),
          type: aborted ? 'success' : 'error',
          message: aborted
            ? 'Partial research saved locally. You can review ranked articles already collected.'
            : `Research failed — partial results saved locally. ${appErr.toUserMessage()}`,
        });
      }
    } catch (saveErr) {
      safeLogError('Failed to persist research checkpoint', saveErr);
      if (getActiveGenerationId() === currentGenerationId) {
        setNotification({
          id: Date.now(),
          type: 'error',
          message:
            'Research stopped, but partial results could not be saved locally. Please export or copy any visible results before leaving this page.',
        });
      }
    }
  }

  if (aborted) {
    if (getActiveGenerationId() === currentGenerationId) {
      dispatch(completeTrace({ status: 'error' }));
      // Never 'done' here - that status means the success path's
      // finalization actually ran. A cancelled run with a partial report
      // already flipped to 'partial' above (pre-persist). With nothing at
      // all, return to 'idle'.
      if (!partialReport) {
        setReportStatus('idle');
      }
    }
    return;
  }

  if (getActiveGenerationId() === currentGenerationId) {
    if (previousAgent !== null) {
      dispatch(setAgentStatus({ agentName: previousAgent, status: 'error' }));
    }
    dispatch(completeTrace({ status: 'error' }));
    setError(isAppError(error) ? error.toUserMessage() : appErr.toUserMessage());
    // Finished parts stay on screen, next to the error.
    if (!partialReport) setReportStatus('error');
  }
}
