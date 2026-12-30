import React from 'react';
import { useTranslation } from '../hooks/useTranslation';

/** The topic of a report. It can be edited until the report is saved. */
export const ReportTopic: React.FC<{
  topic: string;
  isReadOnly: boolean;
  onChange: (topic: string) => void;
}> = ({ topic, isReadOnly, onChange }) => {
  const { t } = useTranslation();
  return (
    <div className="mt-1 text-text-secondary max-w-xl flex items-center gap-2">
      <span>{t('report.topicLabel')}</span>
      {isReadOnly ? (
        <span className="font-semibold text-text-primary">{topic}</span>
      ) : (
        <>
          <input
            type="text"
            value={topic}
            onChange={(e) => onChange(e.target.value)}
            className="w-full print:hidden bg-input-bg border border-border rounded-md py-1 px-2 text-base font-semibold text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-accent"
            aria-label={t('report.topic.editAria')}
          />
          <span className="hidden font-semibold text-text-primary print:inline">{topic}</span>
        </>
      )}
    </div>
  );
};
