import React from 'react';

export interface PageHeaderProps {
  /** The name of the view, as the navigation shows it. */
  title: string;
  description?: React.ReactNode;
  /** The main action of the view; it moves below the heading when there is no room beside it. */
  action?: React.ReactNode;
}

/** The only `h1` of a view. It names the view on screen; a printed report has its own title. */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, action }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-3 pt-4 print:hidden">
    <div className="min-w-0">
      <h1 className="text-2xl font-bold break-words hyphens-auto text-text-primary sm:text-3xl">
        {title}
      </h1>
      {description && (
        <p className="mt-1 max-w-[70ch] text-base text-text-secondary">{description}</p>
      )}
    </div>
    {action}
  </div>
);
