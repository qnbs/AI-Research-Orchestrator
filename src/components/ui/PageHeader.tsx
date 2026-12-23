import React from 'react';

export interface PageHeaderProps {
  /** The name of the view, as the navigation shows it. */
  title: string;
  description?: React.ReactNode;
}

/** The only `h1` of a view. It names the view on screen; a printed report has its own title. */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description }) => (
  <div className="mb-6 pt-4 print:hidden">
    <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">{title}</h1>
    {description && (
      <p className="mt-1 max-w-[70ch] text-base text-text-secondary">{description}</p>
    )}
  </div>
);
