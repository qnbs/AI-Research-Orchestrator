/**
 * Agent Debugger panel — live pipeline trace & token-budget visualizer.
 */
import React, { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppSelector, useAppDispatch } from '../../store/hooks';
import { togglePinned, clearHistory, setDebuggerVisible } from '../../store/slices/agentDebugSlice';
import { useTranslation } from '../../hooks/useTranslation';
import { useMotionSafeLoop } from '../../hooks/useMotionSafeLoop';
import { TokenBudgetBar } from './TokenBudgetBar';
import { EventRow } from './EventRow';
import { HistoryRow } from './HistoryRow';
import { BugAntIcon } from '../icons/BugAntIcon';
import { HistoryIcon } from '../icons/HistoryIcon';
import { PinIcon } from '../icons/PinIcon';
import { SearchIcon } from '../icons/SearchIcon';
import { XIcon } from '../icons/XIcon';

const LIVE_PULSE_ANIMATE = { opacity: [1, 0.5, 1] };
const LIVE_PULSE_TRANSITION = { duration: 1.4, repeat: Infinity };
const PROCESSING_PULSE_ANIMATE = { opacity: [1, 0.4, 1] };
const PROCESSING_PULSE_TRANSITION = { duration: 1.5, repeat: Infinity };

const AgentDebuggerPanel: React.FC = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { isVisible, currentTrace, history, isPinned } = useAppSelector((s) => s.agentDebug);
  const [activeTab, setActiveTab] = useState<'trace' | 'history'>('trace');
  const [selectedHistory, setSelectedHistory] = useState<number | null>(null);

  const handleClose = useCallback(() => dispatch(setDebuggerVisible(false)), [dispatch]);
  const handlePin = useCallback(() => dispatch(togglePinned()), [dispatch]);
  const handleClearHistory = useCallback(() => {
    dispatch(clearHistory());
    setSelectedHistory(null);
  }, [dispatch]);

  useEffect(() => {
    if (!isVisible || isPinned) return;
    const fn = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [isVisible, isPinned, handleClose]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- auto-switches to the trace tab when a new run starts; activeTab remains independently user-controlled afterward, so this can't be a pure render derivation.
    if (currentTrace?.status === 'running') setActiveTab('trace');
  }, [currentTrace?.sessionId, currentTrace?.status]);

  // Arrays start/end at full opacity (not the pulse's dim midpoint) so
  // useMotionSafeLoop's reduced-motion collapse - which settles on the last
  // keyframe - leaves these status indicators fully visible instead of
  // permanently dim; the looping animation's rhythm is unaffected either way.
  const livePulse = useMotionSafeLoop(LIVE_PULSE_ANIMATE, LIVE_PULSE_TRANSITION);
  const processingPulse = useMotionSafeLoop(PROCESSING_PULSE_ANIMATE, PROCESSING_PULSE_TRANSITION);

  if (!isVisible) return null;

  const displayTrace =
    activeTab === 'history' && selectedHistory !== null ? history[selectedHistory] : currentTrace;

  const totalSec =
    displayTrace?.completedAt && displayTrace.startedAt
      ? (displayTrace.completedAt - displayTrace.startedAt) / 1000
      : null;

  const panelCls = isPinned
    ? 'fixed right-4 top-16 w-80 max-h-[85vh] z-50'
    : 'fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-lg max-h-[80vh] z-50';

  const sessionsLabel =
    history.length === 1
      ? t('debugger.sessions_archived_one', { count: history.length })
      : t('debugger.sessions_archived_other', { count: history.length });

  return (
    <AnimatePresence>
      <>
        {!isPinned && (
          <motion.div
            key="dbg-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/55"
            onClick={handleClose}
            aria-hidden="true"
          />
        )}

        <motion.div
          key="agent-debugger"
          role="dialog"
          aria-modal="true"
          aria-label={t('debugger.title')}
          initial={isPinned ? { opacity: 0, x: 40 } : { opacity: 0, scale: 0.94, y: 18 }}
          animate={isPinned ? { opacity: 1, x: 0 } : { opacity: 1, scale: 1, y: 0 }}
          exit={isPinned ? { opacity: 0, x: 40 } : { opacity: 0, scale: 0.94, y: 18 }}
          transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className={`${panelCls} flex flex-col glass-elevated rounded-2xl overflow-hidden`}
          style={{
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-border flex-shrink-0">
            <div className="flex items-center gap-2">
              <BugAntIcon className="h-5 w-5 text-brand-accent" aria-hidden="true" />
              <span className="text-sm font-semibold text-text-primary">{t('debugger.title')}</span>
              {currentTrace?.status === 'running' && (
                <motion.span
                  animate={livePulse.animate}
                  transition={livePulse.transition}
                  className="flex items-center gap-1 text-xs text-brand-accent bg-brand-accent/10 px-2 py-0.5 rounded-full border border-brand-accent/30"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-accent" />
                  {t('debugger.live')}
                </motion.span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePin}
                title={isPinned ? t('debugger.pin.expand') : t('debugger.pin.side')}
                aria-label={isPinned ? t('debugger.pin.expand') : t('debugger.pin.side')}
                className={`p-1.5 rounded-md text-xs transition-colors ${
                  isPinned
                    ? 'text-brand-accent bg-brand-accent/10'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
                aria-pressed={isPinned}
              >
                <PinIcon className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 rounded-md text-text-secondary hover:text-danger transition-colors"
                aria-label={t('debugger.close')}
              >
                <XIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            className="flex border-b border-border flex-shrink-0 px-4 bg-surface"
            role="tablist"
            aria-label={t('debugger.title')}
            tabIndex={-1}
          >
            {(['trace', 'history'] as const).map((tab) => (
              <button
                type="button"
                key={tab}
                id={`agent-debugger-tab-${tab}`}
                role="tab"
                onClick={() => setActiveTab(tab)}
                aria-selected={activeTab === tab}
                aria-controls={`agent-debugger-panel-${tab}`}
                tabIndex={activeTab === tab ? 0 : -1}
                className={`py-2.5 px-3 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  activeTab === tab
                    ? 'text-brand-accent border-brand-accent'
                    : 'text-text-secondary border-transparent hover:text-text-primary'
                }`}
              >
                {tab === 'trace' ? t('debugger.tab.trace') : t('debugger.tab.history')}
                {tab === 'history' && history.length > 0 && (
                  <span className="ml-1.5 text-xs bg-brand-accent/20 text-brand-accent px-1.5 py-0.5 rounded-full">
                    {history.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {displayTrace && (
            <div className="px-4 py-3 border-b border-border bg-surface flex-shrink-0">
              <p
                className="text-xs font-medium text-text-primary truncate mb-2"
                title={displayTrace.topic}
              >
                {displayTrace.topic}
              </p>
              <TokenBudgetBar
                used={displayTrace.totalTokens}
                cost={displayTrace.totalCostUsd}
                durationSec={totalSec}
                isRunning={displayTrace.status === 'running'}
              />
            </div>
          )}

          <div className="flex-1 overflow-y-auto min-h-0 scrollbar-thin">
            {activeTab === 'trace' && (
              <div
                id="agent-debugger-panel-trace"
                role="tabpanel"
                aria-labelledby="agent-debugger-tab-trace"
                className="px-4 py-4"
              >
                {!currentTrace?.events.length ? (
                  <div className="text-center text-text-secondary text-xs py-12">
                    <SearchIcon className="mx-auto mb-3 h-10 w-10" aria-hidden="true" />
                    <p className="font-medium text-text-primary">{t('debugger.empty.title')}</p>
                    <p className="mt-1 max-w-xs mx-auto">{t('debugger.empty')}</p>
                  </div>
                ) : (
                  <>
                    {currentTrace.events.map((ev, i) => (
                      <EventRow
                        key={ev.id}
                        event={ev}
                        index={i}
                        isLast={
                          i === currentTrace.events.length - 1 && currentTrace.status !== 'running'
                        }
                      />
                    ))}
                    {currentTrace.status === 'running' && (
                      <motion.div
                        animate={processingPulse.animate}
                        transition={processingPulse.transition}
                        className="flex items-center gap-2 text-xs text-brand-accent pl-12 py-1 mt-1"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-brand-accent" />
                        {t('debugger.processing')}
                      </motion.div>
                    )}
                  </>
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <div
                id="agent-debugger-panel-history"
                role="tabpanel"
                aria-labelledby="agent-debugger-tab-history"
              >
                {history.length === 0 ? (
                  <div className="text-center text-text-secondary text-xs py-12">
                    <HistoryIcon className="mx-auto mb-3 h-10 w-10" aria-hidden="true" />
                    <p>{t('debugger.history.empty')}</p>
                  </div>
                ) : (
                  <>
                    <div className="px-3 py-2 space-y-1">
                      {history.map((trace, i) => (
                        <HistoryRow
                          key={trace.sessionId}
                          trace={trace}
                          index={i}
                          isSelected={selectedHistory === i}
                          onSelect={() => setSelectedHistory((s) => (s === i ? null : i))}
                        />
                      ))}
                    </div>
                    {selectedHistory !== null && (
                      <div className="border-t border-border px-4 py-4">
                        <p className="text-xs font-semibold uppercase tracking-widest text-text-secondary mb-3">
                          {t('debugger.trace_detail')}
                        </p>
                        {history[selectedHistory].events.map((ev, i) => (
                          <EventRow
                            key={ev.id}
                            event={ev}
                            index={i}
                            isLast={i === history[selectedHistory].events.length - 1}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {history.length > 0 && (
            <div className="px-4 py-2.5 border-t border-border flex items-center justify-between flex-shrink-0 bg-surface">
              <span className="text-xs text-text-secondary">{sessionsLabel}</span>
              <button
                type="button"
                onClick={handleClearHistory}
                className="text-xs text-text-secondary hover:text-danger transition-colors"
              >
                {t('debugger.clear')}
              </button>
            </div>
          )}
        </motion.div>
      </>
    </AnimatePresence>
  );
};

export default AgentDebuggerPanel;
