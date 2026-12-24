import React from 'react';
import { motion } from 'framer-motion';
import type { AgentPipelineTrace } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';
import { StatusDot } from './StatusDot';
import { DatabaseIcon } from '../icons/DatabaseIcon';
import { HistoryIcon } from '../icons/HistoryIcon';

export const HistoryRow: React.FC<{
  trace: AgentPipelineTrace;
  index: number;
  isSelected: boolean;
  onSelect: () => void;
}> = ({ trace, index, isSelected, onSelect }) => {
  const { t } = useTranslation();
  const dur =
    trace.completedAt && trace.startedAt
      ? `${((trace.completedAt - trace.startedAt) / 1000).toFixed(1)}s`
      : '–';
  const date = new Date(trace.startedAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      onClick={onSelect}
      aria-pressed={isSelected}
      className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors border ${
        isSelected
          ? 'bg-brand-accent/10 border-brand-accent/30'
          : 'hover:bg-surface-hover border-transparent'
      }`}
    >
      <div className="flex items-center gap-2">
        <StatusDot
          status={trace.status === 'done' ? 'done' : trace.status === 'error' ? 'error' : 'running'}
        />
        <span className="text-xs font-medium text-text-primary truncate flex-1">{trace.topic}</span>
        <span className="text-xs text-text-secondary flex-shrink-0">{date}</span>
      </div>
      <div className="flex gap-3 mt-0.5 text-xs font-mono text-text-secondary">
        <span className="inline-flex items-center gap-1">
          <DatabaseIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {trace.totalTokens.toLocaleString()}
        </span>
        <span>${trace.totalCostUsd.toFixed(4)}</span>
        <span className="inline-flex items-center gap-1">
          <HistoryIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {dur}
        </span>
        <span className="ml-auto">
          {trace.events.length === 1
            ? t('debugger.steps_one', { count: trace.events.length })
            : t('debugger.steps_other', { count: trace.events.length })}
        </span>
      </div>
    </motion.button>
  );
};
