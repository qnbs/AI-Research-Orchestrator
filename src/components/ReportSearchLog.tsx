import React from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { pubmedFoundNothing, searchOutcome, searchSourceName } from '../lib/searchLog';
import type { GeneratedQuery, ResearchReport } from '../types';
import { SearchIcon } from './icons/SearchIcon';
import { TopicWordNotes } from './TopicWordNotes';

/** Says plainly that PubMed had no match, whatever the other sources returned. */
export const PubmedEmptyNotice: React.FC<{ report: ResearchReport }> = ({ report }) => {
  const { t } = useTranslation();
  if (!pubmedFoundNothing(report)) return null;
  return (
    <div
      role="status"
      className="mb-4 rounded-md border border-warning/60 bg-warning/10 px-3 py-2 text-sm font-semibold text-warning"
    >
      {t('report.pubmedEmpty.banner')}
      {report.rankedArticles.length > 0 && ` ${t('report.pubmedEmpty.preprintsOnly')}`}
    </div>
  );
};

const SearchResult: React.FC<{ search: GeneratedQuery }> = ({ search }) => {
  const { t, lang } = useTranslation();
  const source = searchSourceName(search);
  const outcome = searchOutcome(search);
  if (!source || !outcome) return null;
  const result = {
    hits: () =>
      search.hits === 1
        ? t('report.queries.oneHit')
        : t('report.queries.hits', { count: (search.hits ?? 0).toLocaleString(lang) }),
    failed: () => t('report.queries.failed'),
    'not-sent': () => t('report.queries.notSent'),
  }[outcome]();
  return (
    <p className="mt-2 text-sm font-semibold text-text-primary">
      {source}: {result}
    </p>
  );
};

const distinct = (words: (string[] | undefined)[]): string[] => [
  ...new Set(words.flatMap((list) => list ?? [])),
];

/** Every search of the report in the order it was sent, with its number of matches. */
export const ReportSearchLog: React.FC<{ searches: readonly GeneratedQuery[] }> = ({
  searches,
}) => (
  <div className="space-y-4">
    <TopicWordNotes
      untranslated={distinct(searches.map((search) => search.untranslated))}
      unverified={distinct(searches.map((search) => search.unverified))}
    />
    {searches.map((search, index) => (
      <div
        key={`${index}-${search.query}`}
        className="bg-background p-3 rounded-md border border-border"
      >
        <div className="flex items-start">
          <SearchIcon className="h-5 w-5 text-brand-accent mr-3 mt-0.5 flex-shrink-0" />
          <div className="min-w-0">
            <p className="font-mono text-sm break-words text-text-primary bg-surface border border-border rounded px-2 py-1">
              {search.query}
            </p>
            <SearchResult search={search} />
            <p className="mt-2 text-xs text-text-secondary">{search.explanation}</p>
          </div>
        </div>
      </div>
    ))}
  </div>
);
