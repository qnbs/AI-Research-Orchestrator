import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { ChevronDownIcon } from './icons/ChevronDownIcon';

export interface ReportSectionLink {
  /** The `id` of the section element. */
  id: string;
  label: string;
  count?: number;
}

/** Sections follow each other without gaps, so exactly one crosses this line below the header. */
const READING_LINE = '-35% 0px -64% 0px';

/** The section that is currently being read. */
const useCurrentSection = (ids: string): string | null => {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const entered = entries.find((entry) => entry.isIntersecting);
        if (entered) setCurrent(entered.target.id);
      },
      { rootMargin: READING_LINE },
    );
    for (const id of ids.split(' ')) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [ids]);
  return current;
};

/** The jump to a section is over once the page has not scrolled for this long. */
const JUMP_QUIET_MS = 200;

/** The chat scrolls the page itself while a message is written or answered. */
const isTyping = (): boolean => document.activeElement?.matches('input, textarea') ?? false;

/** The last sections cannot reach the reading line, so a choice counts until the reader scrolls. */
const useChosenSection = () => {
  // A new object for every choice, so choosing a section again starts a new jump.
  const [chosen, setChosen] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (!chosen) return undefined;
    let hasArrived = false;
    let isReaderScrolling = false;
    // A wheel or touch alone moves nothing at the end of the page, so it takes a scroll to follow.
    const noteReader = () => {
      isReaderScrolling = true;
    };
    const awaitArrival = () =>
      setTimeout(() => {
        hasArrived = true;
      }, JUMP_QUIET_MS);
    let timer = awaitArrival();
    const handleScroll = () => {
      if (isReaderScrolling || (hasArrived && !isTyping())) {
        setChosen(null);
      } else if (!hasArrived) {
        clearTimeout(timer);
        timer = awaitArrival();
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('wheel', noteReader, { passive: true });
    window.addEventListener('touchmove', noteReader, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('wheel', noteReader);
      window.removeEventListener('touchmove', noteReader);
    };
  }, [chosen]);
  return [chosen?.id, setChosen] as const;
};

interface ReportSectionNavProps {
  sections: readonly ReportSectionLink[];
  /** Opens the section and moves the reader there. */
  onSelect: (id: string) => void;
}

/** Table of contents: stays in view beside the report, folds up above it on small screens. */
export const ReportSectionNav: React.FC<ReportSectionNavProps> = ({ sections, onSelect }) => {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const listId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const read = useCurrentSection(sections.map(({ id }) => id).join(' '));
  const [chosen, setChosen] = useChosenSection();
  const current = chosen ?? read;

  const select = (id: string) => {
    setIsExpanded(false);
    setChosen({ id });
    onSelect(id);
  };

  useEffect(() => {
    if (!isExpanded) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsExpanded(false);
      toggleRef.current?.focus();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isExpanded]);

  return (
    <nav
      aria-label={t('report.sections.title')}
      className="border-b border-border print:hidden lg:sticky lg:top-[calc(var(--chrome-height,9rem)+1rem)] lg:self-start lg:border-b-0 lg:p-2"
    >
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setIsExpanded((expanded) => !expanded)}
        aria-expanded={isExpanded}
        aria-controls={listId}
        className="touch-target-aa flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-text-primary hover:bg-surface-hover focus-ring-aa lg:hidden"
      >
        {t('report.sections.title')}
        <ChevronDownIcon
          className={`h-5 w-5 text-text-secondary transition-transform ${isExpanded ? 'rotate-180' : ''}`}
        />
      </button>
      <ul id={listId} className={`${isExpanded ? 'block' : 'hidden'} px-2 pb-2 lg:block lg:p-0`}>
        {sections.map(({ id, label, count }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => select(id)}
              aria-current={current === id ? 'location' : undefined}
              className="touch-target-aa flex w-full items-center justify-between gap-2 rounded-r-md border-l-2 border-transparent px-2 py-2 text-left text-sm text-text-secondary hover:bg-surface-hover hover:text-text-primary focus-ring-aa aria-[current]:border-brand-accent aria-[current]:font-semibold aria-[current]:text-text-primary"
            >
              <span>{label}</span>{' '}
              {count !== undefined && <span className="tabular-nums">{count}</span>}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
};
