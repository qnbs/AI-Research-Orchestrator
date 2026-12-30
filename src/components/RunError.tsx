import React from 'react';
import { useSettings } from '../contexts/SettingsContext';
import { useTranslation } from '../hooks/useTranslation';

/** Why a run stopped, and for OpenRouter the way to its models and rules. */
export const RunError: React.FC<{ message: string }> = ({ message }) => {
  const { t } = useTranslation();
  const { settings } = useSettings();
  return (
    <div
      role="alert"
      className="text-center text-danger font-semibold p-8 bg-surface rounded-lg border border-danger/20"
    >
      <p>{message}</p>
      {settings.ai.provider === 'openrouter' && (
        <a
          href="#settings"
          className="mt-3 inline-flex min-h-11 items-center text-brand-accent underline focus-ring-aa"
        >
          {t('openrouter.openSettings')}
        </a>
      )}
    </div>
  );
};
