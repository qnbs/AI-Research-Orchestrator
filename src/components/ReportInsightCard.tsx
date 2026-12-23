import React from 'react';
import { useTranslation } from '../hooks/useTranslation';
import {
  formatSourceIdentifierValue,
  legacyArticleKeyUrl,
  parseLegacyArticleKey,
  sourceIdentifierLabelKey,
} from '../lib/sourceIdentifier';
import type { ResearchReport } from '../types';

/** A question about the articles with its answer and evidence. */
export const ReportInsightCard: React.FC<{
  insight: ResearchReport['aiGeneratedInsights'][number];
}> = ({ insight }) => {
  const { t } = useTranslation();
  return (
    <div className="bg-background p-3 rounded-md border border-border print:break-inside-avoid">
      <p className="font-semibold text-brand-accent text-sm">{insight.question}</p>
      <p className="mt-1 max-w-[70ch] text-sm text-text-primary leading-relaxed">
        {insight.answer}
      </p>
      <div className="mt-3 pt-2 border-t border-border/50">
        <p className="text-xs text-text-secondary font-semibold mb-1">
          {t('report.insights.supportingEvidence')}
        </p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 items-center">
          {(insight.supportingArticles || []).map((pmid) => {
            const id = parseLegacyArticleKey(pmid);
            const href = legacyArticleKeyUrl(pmid);
            const label = `${t(sourceIdentifierLabelKey(id))}: ${formatSourceIdentifierValue(id)}`;
            return href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                key={pmid}
                className="text-xs text-text-secondary hover:text-brand-accent hover:underline"
              >
                {label}
              </a>
            ) : (
              <span key={pmid} className="text-xs text-text-secondary">
                {label}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
