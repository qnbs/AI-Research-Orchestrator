import React from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from '../../hooks/useTranslation';
import { TOKEN_BUDGET } from './constants';
import { HistoryIcon } from '../icons/HistoryIcon';

export const TokenBudgetBar: React.FC<{
  used: number;
  cost: number;
  durationSec: number | null;
  isRunning: boolean;
}> = ({ used, cost, durationSec, isRunning }) => {
  const { t } = useTranslation();
  const pct = Math.min((used / TOKEN_BUDGET) * 100, 100);
  const barClass = pct < 30 ? 'bg-success' : pct < 70 ? 'bg-brand-accent' : 'bg-warning';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs font-mono">
        <span className="text-text-secondary">
          <span className="text-text-primary font-semibold">{used.toLocaleString()}</span> /{' '}
          {TOKEN_BUDGET.toLocaleString()} {t('debugger.tokens')}
        </span>
        <div className="flex items-center gap-3 text-text-secondary">
          <span className="text-accent-amber">${cost.toFixed(5)}</span>
          {durationSec !== null && (
            <span className="inline-flex items-center gap-1">
              <HistoryIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {durationSec.toFixed(1)}s
            </span>
          )}
          <span
            className={`font-medium ${
              pct < 30 ? 'text-accent-green' : pct < 70 ? 'text-brand-accent' : 'text-accent-amber'
            }`}
          >
            {pct.toFixed(1)}%
          </span>
        </div>
      </div>
      <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${barClass}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{
            duration: isRunning ? 30 : 0.8,
            ease: isRunning ? 'linear' : 'easeOut',
          }}
        />
      </div>
    </div>
  );
};
