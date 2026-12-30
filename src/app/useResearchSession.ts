import {
  useState,
  useCallback,
  useRef,
  useEffect,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useStore } from 'react-redux';
import { useAppDispatch } from '../store/hooks';
import type { RootState } from '../store/store';
import { refreshSettings } from '../store/settingsPersistence';
import {
  startNewTrace,
  addTraceEvent,
  setAgentStatus,
  completeTrace,
  setDebuggerVisible,
} from '../store/slices/agentDebugSlice';
import {
  ResearchInput,
  ResearchReport,
  KnowledgeBaseEntry,
  type AgentName,
  type ReportStatus,
  type Settings,
} from '../types';
import { generateResearchReportStream } from '../services/geminiService';
import { handleResearchStreamFailure } from '../lib/researchStreamFailure';
import { estimateResearchRunCost, shouldWarnAboutResearchCost } from '../lib/researchCostEstimate';
import { reportFromCheckpoint, type ResearchCheckpoint } from '../lib/researchCheckpoint';
import {
  extractGroundedClaimsFromMarkdown,
  buildAssessedGroundedSynthesis,
} from '../lib/groundedSynthesis';
import { deleteResearchCheckpoint } from '../services/databaseService';
import { isAbortError, toAppError } from '../lib/errors';
import type { View } from '../types/ui';
import type { TranslationKey } from '../i18n/translations';
import type { HapticPreset } from '../hooks/useHaptic';
import { getAgentForPhaseId } from './getAgentForPhase';
import { stampReportWithProvenance } from '../lib/appReleaseInfo';
import {
  EXECUTION_PROVENANCE_PHASE,
  type ResearchExecutionContext,
} from '../lib/researchExecutionContext';
import type { PipelinePhaseId, ResearchStreamEvent } from '../types/pipelineEvents';
import { PIPELINE_PHASE_LABEL, PIPELINE_TIMELINE_INDEX } from '../types/pipelineEvents';
import type { RunUsage } from '../lib/runMeter';
import { safeLogError } from '../lib/safeLog';
import { computeReportSaveFingerprint } from '../lib/reportSaveFingerprint';

interface NotificationState {
  id: number;
  message: string;
  type: 'success' | 'error';
}

export interface UseResearchSessionArgs {
  aiSettings: Settings['ai'];
  autoSaveReports: boolean;
  setCurrentView: (view: View) => void;
  saveReport: (
    input: ResearchInput,
    report: ResearchReport,
    options?: { notifyOnError?: boolean },
  ) => Promise<void>;
  setNotification: (n: NotificationState | null) => void;
  t: (key: TranslationKey | (string & {}), values?: Record<string, string | number>) => string;
  haptic: (kind?: HapticPreset) => void;
  updateTags: (pmid: string, newTags: string[]) => Promise<void>;
  onCheckpointsChanged: () => void;
}

/** Surfaces a preflight cost notice when the estimated run cost meets the threshold. */
function notifyPreflightCost(
  aiSettings: Settings['ai'],
  data: ResearchInput,
  t: UseResearchSessionArgs['t'],
  setNotification: UseResearchSessionArgs['setNotification'],
): void {
  const costEstimate = estimateResearchRunCost({
    provider: aiSettings.provider ?? 'gemini',
    model: aiSettings.model,
    customBaseUrl: aiSettings.customBaseUrl,
    topic: data.researchTopic,
    maxArticlesToScan: data.maxArticlesToScan,
    topNToSynthesize: data.topNToSynthesize,
  });
  if (!shouldWarnAboutResearchCost(costEstimate)) return;
  setNotification({
    id: Date.now(),
    type: 'success',
    message: t('orchestrator.cost_preflight', {
      usd: costEstimate.estimatedUsd?.toFixed(3) ?? '0',
      provider: costEstimate.providerLabel,
      model: costEstimate.model,
    }),
  });
}

/** The latest facts of a run that are needed if it stops before its end. */
type RunProgress = Pick<ResearchStreamEvent, 'runUsage' | 'collected'>;

const nextProgress = (before: RunProgress, { runUsage, collected }: RunProgress): RunProgress => ({
  runUsage: runUsage ?? before.runUsage,
  collected: collected ?? before.collected,
});

/** A cancelled run without a rating stays empty, as the user asked for no result. */
const collectedBeforeFailure = (
  error: unknown,
  { collected }: RunProgress,
): ResearchReport | null => (isAbortError(error) ? null : (collected ?? null));

/** A run that stopped before it had a report still cost what its answers cost. */
function notifySpentWithoutReport(
  t: UseResearchSessionArgs['t'],
  setNotification: UseResearchSessionArgs['setNotification'],
  usage: RunUsage | undefined,
): void {
  if (usage?.costUsd === undefined) return;
  setNotification({
    id: Date.now(),
    type: 'error',
    message: t('openrouter.spentWithoutReport', {
      amount: usage.costUsd === 0 ? '0' : usage.costUsd.toFixed(4),
      models: usage.models.join(', '),
    }),
  });
}

/** The settings a run uses: the current ones, or what the caller passed without a settings store. */
function runSettings(
  { settings }: Partial<RootState>,
  passed: Pick<UseResearchSessionArgs, 'aiSettings' | 'autoSaveReports'>,
) {
  return {
    effectiveAiSettings: settings?.data.ai ?? passed.aiSettings,
    effectiveAutoSaveReports: settings?.data.defaults.autoSaveReports ?? passed.autoSaveReports,
  };
}

/**
 * Keeps the text of the producer when it carries run-specific detail (ranking counts,
 * offline or partial status). Only the default label is translated.
 */
function phaseLabel(phase: string, phaseId: PipelinePhaseId, t: UseResearchSessionArgs['t']) {
  const key = `orchestrator.pipeline.${phaseId}`;
  const localized = t(key);
  const defaultLabel = PIPELINE_PHASE_LABEL[phaseId];
  const usesDefaultLabel = phase === defaultLabel || phase.endsWith(` · ${defaultLabel}`);
  return usesDefaultLabel && localized !== key ? localized : phase;
}

/** Says before the first request that the cost limit works only in hindsight. */
function notifyPriceUnknown(
  t: UseResearchSessionArgs['t'],
  setNotification: UseResearchSessionArgs['setNotification'],
) {
  setNotification({
    id: Date.now(),
    type: 'error',
    message: t('openrouter.limit.priceUnknown'),
  });
}

/** Shows a phase in the agent debugger and returns the agent that is active after it. */
function traceAgent(
  dispatch: ReturnType<typeof useAppDispatch>,
  active: AgentName | null,
  { phase, phaseId, promptBudget }: Pick<ResearchStreamEvent, 'phase' | 'phaseId' | 'promptBudget'>,
): AgentName | null {
  const metadata = promptBudget ? { promptBudget } : undefined;
  const next = getAgentForPhaseId(phaseId);
  if (next !== null && next !== active) {
    if (active !== null) dispatch(setAgentStatus({ agentName: active, status: 'done' }));
    dispatch(
      addTraceEvent({
        agentName: next,
        status: 'running',
        message: phase,
        phaseId,
        startedAt: Date.now(),
        metadata,
      }),
    );
    return next;
  }
  if (active === null) return null;
  dispatch(
    setAgentStatus({
      agentName: active,
      status: 'running',
      message: phase,
      // A status phase has no agent: the message changes, the row keeps its phase.
      ...(next !== null ? { phaseId } : {}),
      // Always pass metadata so stale promptBudget does not linger.
      metadata: metadata ?? {},
    }),
  );
  return active;
}

/**
 * Orchestrator research session: streaming generation, report state, and checkpoints.
 */
// skipcq: JS-0067 - standard ESM exported React hook
export function useResearchSession({
  aiSettings,
  autoSaveReports,
  setCurrentView,
  saveReport,
  setNotification,
  t,
  haptic,
  updateTags,
  onCheckpointsChanged,
}: UseResearchSessionArgs) {
  const dispatch = useAppDispatch();
  const providerStore = useStore<Partial<RootState>>();

  const [localResearchInput, setLocalResearchInput] = useState<ResearchInput | null>(null);
  const [report, setReport] = useState<ResearchReport | null>(null);
  const [reportStatus, setReportStatus] = useState<ReportStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [currentPhase, setCurrentPhase] = useState<string>('');
  const [currentPhaseId, setCurrentPhaseId] = useState<PipelinePhaseId | null>(null);
  const [timelineIndex, setTimelineIndex] = useState(0);
  const [isCurrentReportSaved, setIsCurrentReportSaved] = useState(false);
  const [resumeCheckpoints, setResumeCheckpoints] = useState<ResearchCheckpoint[]>([]);

  const generationIdRef = useRef(0);
  const streamAbortRef = useRef<AbortController | null>(null);
  const reportRef = useRef(report);
  const localResearchInputRef = useRef(localResearchInput);

  useEffect(() => {
    reportRef.current = report;
  }, [report]);

  useEffect(() => {
    localResearchInputRef.current = localResearchInput;
  }, [localResearchInput]);

  const invalidateAcknowledgedSave = useCallback(() => {
    setIsCurrentReportSaved(false);
  }, []);

  const persistAutoSavedReport = useCallback(
    async (data: ResearchInput, completeReport: ResearchReport, currentGenId: number) => {
      const fpAtQueue = computeReportSaveFingerprint(data, completeReport);
      try {
        await saveReport(data, completeReport, { notifyOnError: false });
      } catch {
        if (generationIdRef.current !== currentGenId) return;
        setNotification({
          id: Date.now(),
          type: 'error',
          message: t('settings.kb.notification.save_failed'),
        });
        return;
      }
      if (generationIdRef.current !== currentGenId) return;
      const fpNow = computeReportSaveFingerprint(
        localResearchInputRef.current,
        reportRef.current ?? completeReport,
      );
      if (fpAtQueue !== null && fpAtQueue === fpNow) {
        setIsCurrentReportSaved(true);
      }
    },
    [saveReport, setNotification, t],
  );

  const notifyCheckpointDeleteFailure = useCallback(
    (err: unknown) => {
      const appErr = toAppError(err, 'checkpoint_delete');
      setNotification({
        id: Date.now(),
        type: 'error',
        message: appErr.toUserMessage(),
      });
    },
    [setNotification],
  );

  const guardedDeleteCheckpoint = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        await deleteResearchCheckpoint(id);
        return true;
      } catch (err) {
        safeLogError('Failed to delete research checkpoint', err);
        notifyCheckpointDeleteFailure(err);
        return false;
      }
    },
    [notifyCheckpointDeleteFailure],
  );

  const handleDiscardCheckpoint = useCallback(
    async (id: string) => {
      const ok = await guardedDeleteCheckpoint(id);
      if (!ok) return;
      setResumeCheckpoints((prev) => prev.filter((c) => c.id !== id));
      setNotification({
        id: Date.now(),
        type: 'success',
        message: t('checkpoint.discarded'),
      });
    },
    [guardedDeleteCheckpoint, setNotification, t],
  );

  const handleRestoreCheckpoint = useCallback(
    async (ckpt: ResearchCheckpoint) => {
      const restored = reportFromCheckpoint(ckpt);
      if (!restored) return;
      // Invalidate in-flight work *before* awaiting IndexedDB so a concurrent
      // search/navigation cannot be overwritten when this continuation resumes.
      generationIdRef.current += 1;
      const restoreGenId = generationIdRef.current;
      streamAbortRef.current?.abort();
      const ok = await guardedDeleteCheckpoint(ckpt.id);
      if (!ok) return;
      if (generationIdRef.current !== restoreGenId) return;

      setLocalResearchInput(ckpt.input);
      setReport(restored);
      // 'partial', never 'done' - reportFromCheckpoint always stamps
      // completionStatus: 'partial' since a restored checkpoint is missing
      // groundedSynthesis/provenance/corpusClass by construction.
      setReportStatus('partial');
      setError(ckpt.errorMessage ?? null);
      setCurrentPhase(ckpt.phase);
      setIsCurrentReportSaved(false);
      setCurrentView('orchestrator');
      setResumeCheckpoints((prev) => prev.filter((c) => c.id !== ckpt.id));
      setNotification({
        id: Date.now(),
        type: 'success',
        message: t('checkpoint.restored'),
      });
    },
    [guardedDeleteCheckpoint, setCurrentView, setNotification, t],
  );

  const handleFormSubmit = useCallback(
    async (data: ResearchInput) => {
      generationIdRef.current += 1;
      const currentGenId = generationIdRef.current;

      setReportStatus('generating');
      setError(null);
      setReport(null);
      setLocalResearchInput(data);
      localResearchInputRef.current = data;
      setCurrentView('orchestrator');
      setIsCurrentReportSaved(false);
      setCurrentPhase('');
      setCurrentPhaseId(null);
      setTimelineIndex(0);

      streamAbortRef.current?.abort();
      streamAbortRef.current = new AbortController();
      const streamSignal = streamAbortRef.current.signal;

      // Rules changed in another tab apply even if its message has not arrived yet.
      await refreshSettings();
      if (generationIdRef.current !== currentGenId) return;
      if (streamSignal.aborted) {
        setReportStatus('idle');
        return;
      }
      const { effectiveAiSettings, effectiveAutoSaveReports } = runSettings(
        providerStore.getState(),
        { aiSettings, autoSaveReports },
      );

      notifyPreflightCost(effectiveAiSettings, data, t, setNotification);

      const sessionId = `sess_${currentGenId}_${Date.now()}`;
      dispatch(startNewTrace({ sessionId, topic: data.researchTopic }));
      dispatch(setDebuggerVisible(true));
      let prevAgent: AgentName | null = null;

      let finalSynthesis = '';
      let finalReport: ResearchReport | null = null;
      let lastPhase = 'Initializing...';
      let frozenExecutionContext: ResearchExecutionContext | undefined;
      let progress: RunProgress = {};

      try {
        const stream = generateResearchReportStream(data, effectiveAiSettings, streamSignal);
        let isFirstChunk = true;

        for await (const {
          report: partialReport,
          synthesisChunk,
          phase,
          phaseId,
          promptBudget,
          executionContext,
          runUsage,
          collected,
          isPriceUnknown,
        } of stream) {
          if (generationIdRef.current !== currentGenId) {
            streamAbortRef.current?.abort();
            return;
          }

          progress = nextProgress(progress, { runUsage, collected });
          if (isPriceUnknown) notifyPriceUnknown(t, setNotification);
          if (executionContext) {
            frozenExecutionContext = executionContext;
          }
          // Bootstrap provenance event — do not drive agent UI / phase chrome.
          if (phaseId === 'execution-provenance' || phase === EXECUTION_PROVENANCE_PHASE) {
            continue;
          }

          lastPhase = phase;
          setCurrentPhaseId(phaseId);
          setCurrentPhase(phaseLabel(phase, phaseId, t));
          const nextTimeline = PIPELINE_TIMELINE_INDEX[phaseId];
          if (nextTimeline >= 0) {
            // Monotonic — status notices must not rewind past retrieval/curation.
            setTimelineIndex((prev) => Math.max(prev, nextTimeline));
          }

          prevAgent = traceAgent(dispatch, prevAgent, { phase, phaseId, promptBudget });

          if (partialReport) {
            finalReport = partialReport;
            if (isFirstChunk) {
              setReport(finalReport);
              setReportStatus('streaming');
              isFirstChunk = false;
            }
          }

          // Accumulate chunks only — never seed from report.synthesis mid-stream
          // (Non-AI emits full synthesis on the report and again as chunks).
          if (synthesisChunk) {
            finalSynthesis += synthesisChunk;
            invalidateAcknowledgedSave();
            setReport((prev) => (prev ? { ...prev, synthesis: finalSynthesis } : null));
          }
        }

        if (generationIdRef.current !== currentGenId) return;

        if (!finalReport) {
          if (prevAgent !== null) {
            dispatch(setAgentStatus({ agentName: prevAgent, status: 'error' }));
          }
          dispatch(completeTrace({ status: 'error' }));
          setError(t('orchestrator.emptyStream'));
          setReportStatus('error');
          return;
        }

        if (prevAgent !== null) {
          dispatch(setAgentStatus({ agentName: prevAgent, status: 'done' }));
        }
        dispatch(completeTrace({ status: 'done' }));

        // Prefer streamed chunks; fall back to report.synthesis for report-only events.
        const synthesisText = finalSynthesis || finalReport.synthesis || '';
        // Stamp the frozen start-of-run context only — never re-resolve inference at completion
        // (online/key flips mid-run must not rewrite provenance; ADR 0017).
        // Educational demo is frozen as heuristic at stream start (ADR 0016).
        const completeReport = stampReportWithProvenance(
          { ...finalReport, synthesis: synthesisText },
          frozenExecutionContext
            ? { executionContext: frozenExecutionContext, runUsage: progress.runUsage }
            : {
                // Defensive fallback only if the stream omitted the freeze event.
                inferenceMode: 'heuristic',
                providerId: 'heuristic',
                model: effectiveAiSettings.model,
              },
        );
        const corpusPmids = completeReport.rankedArticles.map((a) => a.pmid);
        const extractedClaims = extractGroundedClaimsFromMarkdown(synthesisText, corpusPmids);
        if (extractedClaims.length > 0) {
          completeReport.groundedSynthesis = buildAssessedGroundedSynthesis(
            extractedClaims,
            completeReport.rankedArticles,
            'narrative-extracted',
          );
        }
        // Partial → final transitions (and any late grounded fields) must not keep a
        // prior fingerprint acknowledgement for an older snapshot (F-02).
        invalidateAcknowledgedSave();
        setReport(completeReport);
        // Keep ref in sync before the auto-save await — `useEffect` runs after commit,
        // so fingerprint checks would otherwise compare against a stale snapshot.
        reportRef.current = completeReport;
        setReportStatus('done');

        if (effectiveAutoSaveReports) {
          await persistAutoSavedReport(data, completeReport, currentGenId);
        }
      } catch (err) {
        const setReportOnFailure: Dispatch<SetStateAction<ResearchReport | null>> = (next) => {
          invalidateAcknowledgedSave();
          setReport(next);
        };
        const keptReport = finalReport ?? collectedBeforeFailure(err, progress);
        await handleResearchStreamFailure({
          error: err,
          currentGenerationId: currentGenId,
          getActiveGenerationId: () => generationIdRef.current,
          input: data,
          phase: lastPhase,
          finalReport: keptReport,
          finalSynthesis,
          // Only once a run has started can a model have answered. The usage is the
          // meter total at the last event of this run, so it counts once.
          stampReport: frozenExecutionContext
            ? (kept) =>
                stampReportWithProvenance(kept, {
                  executionContext: frozenExecutionContext,
                  runUsage: progress.runUsage,
                })
            : undefined,
          previousAgent: prevAgent,
          dispatch,
          setReport: setReportOnFailure,
          setReportStatus,
          setError,
          setNotification,
        });
        // No report to carry the usage: say what the stopped run has cost so far, so it is not lost.
        if (!keptReport && generationIdRef.current === currentGenId) {
          notifySpentWithoutReport(t, setNotification, progress.runUsage);
        }
        onCheckpointsChanged();
      }
    },
    [
      dispatch,
      providerStore,
      aiSettings,
      autoSaveReports,
      setCurrentView,
      persistAutoSavedReport,
      setNotification,
      t,
      onCheckpointsChanged,
      invalidateAcknowledgedSave,
    ],
  );

  const handleRerunCheckpoint = useCallback(
    async (ckpt: ResearchCheckpoint) => {
      const ok = await guardedDeleteCheckpoint(ckpt.id);
      if (!ok) return;
      setResumeCheckpoints((prev) => prev.filter((c) => c.id !== ckpt.id));
      await handleFormSubmit(ckpt.input);
    },
    [guardedDeleteCheckpoint, handleFormSubmit],
  );

  const handleSaveReport = useCallback(async () => {
    if (report && localResearchInput) {
      const inputSnap = localResearchInput;
      const reportSnap = report;
      const fpAtStart = computeReportSaveFingerprint(inputSnap, reportSnap);
      if (!fpAtStart) return;
      try {
        await saveReport(inputSnap, reportSnap, { notifyOnError: false });
        const fpAfter = computeReportSaveFingerprint(
          localResearchInputRef.current,
          reportRef.current,
        );
        if (fpAfter === fpAtStart) {
          setIsCurrentReportSaved(true);
          haptic('success');
        }
      } catch {
        setNotification({
          id: Date.now(),
          type: 'error',
          message: t('settings.kb.notification.save_failed'),
        });
        haptic('error');
      }
    }
  }, [report, localResearchInput, saveReport, haptic, setNotification, t]);

  /**
   * Cancels the in-flight stream without superseding it (generationIdRef is left
   * untouched) so the existing abort-handling path in handleFormSubmit's catch
   * block runs as usual: it persists a resumable checkpoint and surfaces a
   * "partial research saved" notification, exactly like the supersede-by-new-
   * search/new-report paths already do internally.
   */
  const handleCancelResearch = useCallback(() => {
    streamAbortRef.current?.abort();
  }, []);

  const handleNewSearch = useCallback(() => {
    generationIdRef.current += 1;
    streamAbortRef.current?.abort();
    setReport(null);
    setLocalResearchInput(null);
    setReportStatus('idle');
    setError(null);
    setIsCurrentReportSaved(false);
    setCurrentPhase('');
    setCurrentPhaseId(null);
    setTimelineIndex(0);
    setCurrentView('orchestrator');
  }, [setCurrentView]);

  const openStoredResearchEntry = useCallback(
    (entry: Extract<KnowledgeBaseEntry, { sourceType: 'research' }>) => {
      generationIdRef.current += 1;
      streamAbortRef.current?.abort();
      setLocalResearchInput(entry.input);
      setReport(entry.report);
      // A report saved while still partial (Save is not blocked for partial
      // reports - it's a legitimate way to keep cancelled work) must reopen
      // as 'partial' too, not silently promoted to 'done'.
      setReportStatus(entry.report.completionStatus === 'partial' ? 'partial' : 'done');
      setError(null);
      setIsCurrentReportSaved(true);
      setCurrentView('orchestrator');
    },
    [setCurrentView],
  );

  const handleTagsUpdate = useCallback(
    async (pmid: string, newTags: string[]) => {
      const genAtStart = generationIdRef.current;
      const reportAtStart = reportRef.current;
      const wasSaved = isCurrentReportSaved;
      try {
        await updateTags(pmid, newTags);
      } catch {
        return;
      }
      if (generationIdRef.current !== genAtStart || reportRef.current !== reportAtStart) {
        return;
      }
      setReport((prevReport) => {
        if (
          prevReport !== reportAtStart ||
          !prevReport ||
          !prevReport.rankedArticles.some((a) => a.pmid === pmid)
        ) {
          return prevReport;
        }
        return {
          ...prevReport,
          rankedArticles: prevReport.rankedArticles.map((a) =>
            a.pmid === pmid ? { ...a, customTags: newTags } : a,
          ),
        };
      });
      if (!wasSaved) {
        setIsCurrentReportSaved(false);
      }
    },
    [updateTags, isCurrentReportSaved],
  );

  return {
    localResearchInput,
    setLocalResearchInput,
    report,
    setReport,
    reportStatus,
    error,
    currentPhase,
    currentPhaseId,
    timelineIndex,
    isCurrentReportSaved,
    resumeCheckpoints,
    setResumeCheckpoints: setResumeCheckpoints as Dispatch<SetStateAction<ResearchCheckpoint[]>>,
    handleDiscardCheckpoint,
    handleRestoreCheckpoint,
    handleFormSubmit,
    handleRerunCheckpoint,
    handleSaveReport,
    handleCancelResearch,
    handleNewSearch,
    openStoredResearchEntry,
    handleTagsUpdate,
  };
}
