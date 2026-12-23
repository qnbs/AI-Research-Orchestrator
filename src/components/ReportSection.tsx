import React from 'react';
import { ChevronDownIcon } from './icons/ChevronDownIcon';

interface ReportSectionProps {
  id: string;
  /** The heading button takes the focus when the reader jumps to the section. */
  headingId: string;
  isOpen: boolean;
  /** Skips the opening animation. */
  opensAtOnce: boolean;
  onToggle: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  count?: number;
  /** Explains the section when `count` is 0, instead of opening to blank space. */
  emptyText?: string;
  /** Interactive controls (e.g. a copy button) rendered in the header but
   * outside the toggle <button>, since nesting a button inside a button
   * is invalid HTML and breaks click/keyboard semantics for both. */
  actions?: React.ReactNode;
  /** A printed section is complete, even when it is closed on screen. */
  isPrinted?: boolean;
}

/** One part of a report that opens and closes. */
export const ReportSection: React.FC<ReportSectionProps> = ({
  id,
  headingId,
  isOpen,
  opensAtOnce,
  onToggle,
  title,
  children,
  count,
  emptyText,
  actions,
  isPrinted = false,
}) => {
  const panelId = `${id}-panel`;

  return (
    <div
      id={id}
      className={`scroll-mt-[calc(var(--chrome-height,9rem)+1rem)] border-b border-border last:border-b-0 ${isPrinted ? '' : 'print:hidden'}`}
    >
      <div className="relative flex items-center">
        <h3 className="w-full">
          <button
            type="button"
            id={headingId}
            onClick={onToggle}
            aria-expanded={isOpen}
            aria-controls={panelId}
            className="w-full flex justify-between items-center p-4 text-left text-lg font-semibold text-text-primary hover:bg-surface-hover focus-ring-aa transition-colors"
          >
            <span className="flex items-center gap-3">
              {title}
              {count !== undefined && (
                <span className="text-sm font-medium bg-surface-hover border border-border-subtle text-text-primary px-2 py-0.5 rounded-full">
                  {count}
                </span>
              )}
            </span>
            <ChevronDownIcon
              className={`h-6 w-6 transform transition-transform duration-300 text-text-secondary print:hidden ${actions ? 'mr-10' : ''} ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </h3>
        {actions && <div className="absolute right-1 print:hidden">{actions}</div>}
      </div>
      <div
        id={panelId}
        role="region"
        aria-labelledby={headingId}
        inert={!isOpen}
        className={`grid print:block print:opacity-100 print:transition-none ${opensAtOnce ? '' : 'transition-all duration-500 ease-in-out'} ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
      >
        <div className="overflow-hidden print:overflow-visible">
          <div className="p-4 bg-background/50">
            {count === 0 && emptyText ? (
              <p className="max-w-[70ch] text-sm text-text-secondary">{emptyText}</p>
            ) : (
              children
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
