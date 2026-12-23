import React, { useDeferredValue, useMemo } from 'react';
import { useInferenceMode } from '../hooks/useInferenceMode';
import { useTranslation } from '../hooks/useTranslation';
import { readTopic } from '../services/nonAi/topicWords';

interface TopicWords {
  untranslated: readonly string[];
  unverified: readonly string[];
}

/** Names German topic words that a search leaves out or sends without a translation. */
export const TopicWordNotes: React.FC<TopicWords> = ({ untranslated, unverified }) => {
  const { t } = useTranslation();
  if (untranslated.length === 0 && unverified.length === 0) return null;
  return (
    <div className="rounded-md border border-warning/60 bg-warning/10 px-3 py-2 text-sm text-text-primary space-y-1">
      {untranslated.length > 0 && (
        <p>{t('topicWords.untranslated', { words: untranslated.join(', ') })}</p>
      )}
      {unverified.length > 0 && (
        <p>{t('topicWords.unverified', { words: unverified.join(', ') })}</p>
      )}
    </div>
  );
};

/** The same notes while the topic is typed. An AI provider translates the topic itself. */
export const TopicLanguageHint: React.FC<{ id: string; topic: string }> = ({ id, topic }) => {
  const { mode } = useInferenceMode();
  const settledTopic = useDeferredValue(topic);
  const { untranslated, unverified } = useMemo(() => readTopic(settledTopic), [settledTopic]);
  return (
    <div id={id} className="mt-2 empty:hidden">
      {mode === 'heuristic' && (
        <TopicWordNotes untranslated={untranslated} unverified={unverified} />
      )}
    </div>
  );
};
