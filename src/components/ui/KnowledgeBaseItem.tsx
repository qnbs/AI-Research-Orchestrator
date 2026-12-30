/**
 * KnowledgeBaseItem — Card for a research article.
 *
 * Features:
 *  • Opaque surface via `.kb-item` CSS class
 *  • Left accent bar coloured by relevance score (0–100 display scale → grey → cyan)
 *  • Hover shadow, selected state ring
 *  • Staggered Framer Motion entry when rendered in a list
 *  • Accessible: keyboard navigable, aria-selected, role="option"
 *    (aria-selected is only valid on option/row/tab/etc. roles per the ARIA
 *    spec, not "article" - the parent container should carry role="listbox"
 *    or role="grid" for this to be a fully correct selection widget)
 */
import React, { memo } from 'react';
import { motion } from 'framer-motion';
import type { RankedArticle } from '../../types';
import { useTranslation, type TranslationKey } from '../../hooks/useTranslation';
import { isRated, relevanceBand, RELEVANCE_BAND_THRESHOLDS } from '../../lib/relevanceScore';
import { UnlockIcon } from '../icons/UnlockIcon';

// ─── Relevance colour helper ──────────────────────────────────────────────────

/** Maps a 0–100 display-scale score to a CSS colour string. */
const relevanceColor = (score: number): string => {
  const band = relevanceBand(score);
  if (band === 'high') return 'var(--color-accent-green)';
  if (band === 'medium') return 'var(--color-brand-accent)';
  if (band === 'possible') return 'var(--color-accent-cyan)';
  if (score >= RELEVANCE_BAND_THRESHOLDS.accent) return 'var(--color-accent-amber)';
  // Lowest relevance tier renders as a plain, decorative accent bar rather
  // than a semantic color - --color-border-subtle, not the WCAG-AA-bumped
  // --color-border, matches index.css's own fallback for this same bar.
  return 'var(--color-border-subtle)';
};

/** Short human-readable label for the 0–100 display-scale relevance score. */
const relevanceLabel = (score: number): { labelKey: TranslationKey; className: string } => {
  const band = relevanceBand(score);
  if (band === 'high')
    return {
      labelKey: 'chrome.kb_item.relevance.high',
      className: 'bg-accent-green/10 text-accent-green border-accent-green/30',
    };
  if (band === 'medium')
    return {
      labelKey: 'chrome.kb_item.relevance.medium',
      className: 'bg-brand-accent/10 text-brand-accent border-brand-accent/30',
    };
  if (band === 'possible')
    return {
      labelKey: 'chrome.kb_item.relevance.possible',
      className: 'bg-accent-cyan/10 text-accent-cyan border-accent-cyan/30',
    };
  return {
    labelKey: 'chrome.kb_item.relevance.low',
    className: 'bg-text-secondary/10 text-text-secondary border-border',
  };
};

const ratingLabel = (article: RankedArticle): ReturnType<typeof relevanceLabel> => {
  const label = relevanceLabel(article.relevanceScore);
  return isRated(article) ? label : { ...label, labelKey: 'report.relevance.none' };
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const OABadge: React.FC<{ label: string }> = ({ label }) => {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded bg-accent-green/10 text-accent-green border border-accent-green/30">
      <UnlockIcon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
};

const SourcePill: React.FC<{ type?: string }> = ({ type }) => {
  if (!type) return null;
  return <span className="source-pill-pubmed">{type}</span>;
};

const TagList: React.FC<{ tags: string[]; max?: number }> = ({ tags, max = 5 }) => {
  const visible = tags.slice(0, max);
  const more = tags.length - visible.length;
  return (
    <div className="flex flex-wrap gap-1 mt-2">
      {visible.map((tag) => (
        <span
          key={tag}
          className="text-xs px-1.5 py-0.5 rounded bg-border/40 text-text-secondary border border-border/60 hover:border-brand-accent/40 transition-colors"
        >
          {tag}
        </span>
      ))}
      {more > 0 && (
        <span className="text-xs px-1.5 py-0.5 rounded bg-border/30 text-text-secondary">
          +{more}
        </span>
      )}
    </div>
  );
};

// ─── Main component ───────────────────────────────────────────────────────────

export interface KnowledgeBaseItemProps {
  article: RankedArticle;
  isSelected?: boolean;
  onSelect?: () => void;
  onOpen?: () => void;
  /** Stagger delay index for list entry animations */
  index?: number;
  className?: string;
}

const KnowledgeBaseItemInner: React.FC<KnowledgeBaseItemProps> = ({
  article,
  isSelected = false,
  onSelect,
  onOpen,
  index = 0,
  className = '',
}) => {
  const { t } = useTranslation();
  const {
    pmid,
    title,
    authors,
    journal,
    pubYear,
    relevanceScore,
    keywords = [],
    isOpenAccess,
    articleType,
    aiSummary,
    summary,
  } = article;

  const { labelKey: relLabelKey, className: relClass } = ratingLabel(article);
  const displaySummary = aiSummary || summary;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{
        type: 'spring',
        stiffness: 340,
        damping: 26,
        delay: Math.min(index * 0.04, 0.4),
      }}
      whileHover={{ y: -2 }}
      className={`kb-item px-5 py-4 ${isSelected ? 'kb-item--selected' : ''} ${className}`}
      style={{
        // CSS custom property read by .kb-item::before pseudo-element
        ['--relevance-color' as string]: relevanceColor(relevanceScore),
      }}
      onClick={onSelect}
      role="option"
      aria-selected={isSelected}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect?.();
        }
      }}
    >
      {/* Top metadata row */}
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          {isOpenAccess && <OABadge label={t('chrome.kb_item.open_access')} />}
          <SourcePill type={articleType} />
          <span className="text-xs text-text-secondary font-mono">PMID {pmid}</span>
        </div>
        <span
          className={`flex-shrink-0 text-xs font-semibold px-2 py-0.5 rounded border ${relClass}`}
        >
          {t(relLabelKey)}
        </span>
      </div>

      {/* Title */}
      <h3
        className="text-sm font-semibold text-text-primary leading-snug line-clamp-2 mb-1.5 group-hover:text-brand-accent transition-colors"
        title={title}
      >
        {title}
      </h3>

      {/* Authors + meta */}
      <p className="text-xs text-text-secondary truncate mb-1">{authors}</p>
      <p className="text-xs text-text-secondary">
        <span className="text-brand-accent/80 font-medium">{journal}</span>
        {pubYear && (
          <>
            {' '}
            · <span>{pubYear}</span>
          </>
        )}
      </p>

      {/* AI Summary */}
      {displaySummary && (
        <p className="text-xs text-text-secondary mt-2 line-clamp-3 leading-relaxed">
          {displaySummary}
        </p>
      )}

      {/* Keywords */}
      {keywords.length > 0 && <TagList tags={keywords} max={6} />}

      {/* Action row */}
      {onOpen && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            className="btn-neon text-xs px-3 py-1"
            aria-label={t('chrome.kb_item.open_aria', { title })}
          >
            {t('chrome.kb_item.open')}
          </button>
        </div>
      )}
    </motion.article>
  );
};

export const KnowledgeBaseItem = memo(KnowledgeBaseItemInner);
