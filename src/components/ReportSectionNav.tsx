import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { ChevronDownIcon } from './icons/ChevronDownIcon';

export interface ReportSectionLink {
  /** The `id` of the section element. */
  id: string;
  label: string;
  count?: number;
}

/** A heading this far below its place after a jump still counts as reached. */
const TOLERANCE_PX = 40;

/** The last section whose heading has reached the place a jump scrolls it to. */
const findReached = (sections: readonly HTMLElement[]): string | undefined =>
  sections
    .filter((section) => {
      const landing = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
      return section.getBoundingClientRect().top <= landing + TOLERANCE_PX;
    })
    .at(-1)?.id;

const isOnScreen = (section: HTMLElement | null): boolean => {
  const box = section?.getBoundingClientRect();
  return !!box && box.top < window.innerHeight && box.bottom > 0;
};

/**
 * The section that is being read. The last ones cannot scroll up to their place, so a chosen
 * section also counts until it gets there or leaves the screen. Only positions decide, because
 * wheel, touch and focus say little about who scrolls the page.
 */
const useCurrentSection = (ids: string) => {
  const [current, setCurrent] = useState<string | null>(null);
  const chosen = useRef<{ id: string; wasOnScreen: boolean } | null>(null);

  useEffect(() => {
    const isChoiceOver = (reached: string | undefined): boolean => {
      if (!chosen.current || chosen.current.id === reached) return true;
      const isVisible = isOnScreen(document.getElementById(chosen.current.id));
      const hasLeft = chosen.current.wasOnScreen && !isVisible;
      chosen.current.wasOnScreen = isVisible;
      return hasLeft;
    };
    const update = () => {
      const sections = ids.split(' ').map((id) => document.getElementById(id));
      const reached = findReached(sections.filter((section) => section !== null));
      if (isChoiceOver(reached)) chosen.current = null;
      setCurrent(chosen.current?.id ?? reached ?? null);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [ids]);

  const choose = (id: string) => {
    chosen.current = { id, wasOnScreen: isOnScreen(document.getElementById(id)) };
    setCurrent(id);
  };
  return [current, choose] as const;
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
  const [read, choose] = useCurrentSection(sections.map(({ id }) => id).join(' '));
  // Above the first section, the first one comes next.
  const current = read ?? sections[0]?.id;

  const select = (id: string) => {
    setIsExpanded(false);
    choose(id);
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
