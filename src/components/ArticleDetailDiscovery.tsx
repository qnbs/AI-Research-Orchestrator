import React from 'react';
import type { OnlineFindings, SimilarArticle } from '../types';
import type { TranslationKey } from '../hooks/useTranslation';
import { SparklesIcon } from './icons/SparklesIcon';
import { GlobeAltIcon } from './icons/GlobeAltIcon';
import { legacyArticleKeyUrl } from '../lib/sourceIdentifier';

type TranslateFn = (key: TranslationKey, params?: Record<string, string | number>) => string;

const SkeletonLines: React.FC<{ lines: number }> = ({ lines }) => (
  <div className="space-y-3 animate-pulse">
    {Array.from({ length: lines }).map((_, idx) => (
      <div key={idx} className="bg-background/50 p-3 rounded-md border border-border">
        <div className="h-4 bg-border rounded w-3/4 mb-2" />
        <div className="h-3 bg-border rounded w-full" />
      </div>
    ))}
  </div>
);

interface TldrCardProps {
  tldr: string | null;
  isGenerating: boolean;
  error: TranslationKey | null;
  onGenerate: () => void;
  t: TranslateFn;
}

const TldrCard: React.FC<TldrCardProps> = ({ tldr, isGenerating, error, onGenerate, t }) => (
  <div className="glass-panel p-4 rounded-lg shadow-none bg-surface/30 hover:bg-surface/50 transition-colors">
    <div className="flex justify-between items-center mb-3">
      <h4 className="font-semibold text-text-primary">{t('article.tldr')}</h4>
      <button
        type="button"
        onClick={onGenerate}
        disabled={isGenerating}
        className="text-xs font-medium text-brand-accent hover:text-brand-secondary disabled:opacity-50"
      >
        {isGenerating ? t('article.generating') : t('article.generate')}
      </button>
    </div>
    {isGenerating && <div className="h-4 w-3/4 rounded bg-border animate-pulse" />}
    {error && <p className="text-xs text-red-400">{t(error)}</p>}
    {tldr && <p className="text-sm text-text-secondary italic">“{tldr}”</p>}
  </div>
);

interface SimilarArticlesCardProps {
  articles: SimilarArticle[] | null;
  isFinding: boolean;
  error: TranslationKey | null;
  onFind: () => void;
  t: TranslateFn;
}

const SimilarArticlesCard: React.FC<SimilarArticlesCardProps> = ({
  articles,
  isFinding,
  error,
  onFind,
  t,
}) => (
  <div className="glass-panel p-4 rounded-lg shadow-none bg-surface/30 hover:bg-surface/50 transition-colors">
    <div className="flex justify-between items-center mb-3">
      <h4 className="font-semibold text-text-primary flex items-center gap-2">
        <SparklesIcon className="h-4 w-4 text-accent-cyan" /> {t('article.similar')}
      </h4>
      <button
        type="button"
        onClick={onFind}
        disabled={isFinding}
        className="text-xs font-medium text-brand-accent hover:text-brand-secondary disabled:opacity-50"
      >
        {isFinding ? t('article.finding') : t('article.find')}
      </button>
    </div>
    <div className="space-y-3">
      {isFinding && <SkeletonLines lines={2} />}
      {error && <p className="text-red-400 text-sm">{t(error)}</p>}
      {articles?.map((similar) => (
        <div key={similar.pmid} className="bg-background/50 p-3 rounded-md border border-border">
          <a
            href={legacyArticleKeyUrl(similar.pmid)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-text-primary hover:text-brand-accent block mb-1"
          >
            {similar.title}
          </a>
          <p className="text-xs text-text-secondary">
            <strong>{t('article.why')}</strong> {similar.reason}
          </p>
        </div>
      ))}
    </div>
  </div>
);

interface OnlineFindingsCardProps {
  findings: OnlineFindings | null;
  isFinding: boolean;
  error: TranslationKey | null;
  onFind: () => void;
  t: TranslateFn;
}

const OnlineFindingsCard: React.FC<OnlineFindingsCardProps> = ({
  findings,
  isFinding,
  error,
  onFind,
  t,
}) => (
  <div className="glass-panel p-4 rounded-lg shadow-none bg-surface/30 hover:bg-surface/50 transition-colors">
    <div className="flex justify-between items-center mb-3">
      <h4 className="font-semibold text-text-primary flex items-center gap-2">
        <GlobeAltIcon className="h-4 w-4 text-accent-amber" /> {t('article.online')}
      </h4>
      <button
        type="button"
        onClick={onFind}
        disabled={isFinding}
        className="text-xs font-medium text-brand-accent hover:text-brand-secondary disabled:opacity-50"
      >
        {isFinding ? t('article.searching') : t('article.search')}
      </button>
    </div>
    <div>
      {isFinding && <SkeletonLines lines={1} />}
      {error && <p className="text-red-400 text-sm">{t(error)}</p>}
      {findings && (
        <div className="bg-background/50 p-3 rounded-md border border-border">
          <p className="text-sm text-text-secondary mb-3">{findings.summary}</p>
          <ul className="space-y-1">
            {findings.sources.map((source) => (
              <li key={source.uri}>
                <a
                  href={source.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-brand-accent hover:underline truncate block"
                >
                  {source.title || source.uri}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  </div>
);

export interface ArticleDetailDiscoveryProps {
  enableTldr: boolean;
  tldr: string | null;
  isGeneratingTldr: boolean;
  tldrError: TranslationKey | null;
  onGenerateTldr: () => void;
  similarArticles: SimilarArticle[] | null;
  isFindingSimilar: boolean;
  findError: TranslationKey | null;
  onFindSimilar: () => void;
  onlineFindings: OnlineFindings | null;
  isFindingOnline: boolean;
  onlineError: TranslationKey | null;
  onFindOnline: () => void;
  t: TranslateFn;
}

export const ArticleDetailDiscovery: React.FC<ArticleDetailDiscoveryProps> = ({
  enableTldr,
  tldr,
  isGeneratingTldr,
  tldrError,
  onGenerateTldr,
  similarArticles,
  isFindingSimilar,
  findError,
  onFindSimilar,
  onlineFindings,
  isFindingOnline,
  onlineError,
  onFindOnline,
  t,
}) => (
  <div className="pt-6 border-t border-border">
    <h3 className="text-lg font-bold brand-gradient-text mb-6">{t('article.discovery')}</h3>
    <div className="grid grid-cols-1 gap-6">
      {enableTldr && (
        <TldrCard
          tldr={tldr}
          isGenerating={isGeneratingTldr}
          error={tldrError}
          onGenerate={onGenerateTldr}
          t={t}
        />
      )}
      <SimilarArticlesCard
        articles={similarArticles}
        isFinding={isFindingSimilar}
        error={findError}
        onFind={onFindSimilar}
        t={t}
      />
      <OnlineFindingsCard
        findings={onlineFindings}
        isFinding={isFindingOnline}
        error={onlineError}
        onFind={onFindOnline}
        t={t}
      />
    </div>
  </div>
);
