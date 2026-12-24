import React, { useEffect, useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import {
  onOpenRouterPauseChange,
  openRouterPausedUntil,
  resumeOpenRouter,
} from '../../services/providers/openrouterPause';

/** Shows the pause after repeated rate limits and lets the user end it. */
export const OpenRouterPauseNotice: React.FC = () => {
  const { t, lang } = useTranslation();
  const [pausedUntil, setPausedUntil] = useState(openRouterPausedUntil);

  // A run in the background can start a pause while Settings is open.
  useEffect(() => onOpenRouterPauseChange(() => setPausedUntil(openRouterPausedUntil())), []);

  useEffect(() => {
    if (pausedUntil === null) return undefined;
    const end = setTimeout(
      () => setPausedUntil(openRouterPausedUntil()),
      Math.max(0, pausedUntil - Date.now()),
    );
    return () => clearTimeout(end);
  }, [pausedUntil]);

  if (pausedUntil === null) return null;
  const time = new Date(pausedUntil).toLocaleTimeString(lang, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/60 bg-warning/10 px-3 py-2 text-sm text-text-primary"
    >
      <span>{t('settings.openrouter.paused', { time })}</span>
      <button
        type="button"
        onClick={resumeOpenRouter}
        className="min-h-11 rounded-md border border-border px-3 font-semibold text-brand-accent focus-ring-aa"
      >
        {t('settings.openrouter.resume')}
      </button>
    </div>
  );
};
