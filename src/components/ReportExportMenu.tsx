import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { ChevronDownIcon } from './icons/ChevronDownIcon';
import { CsvIcon } from './icons/CsvIcon';
import { ExportIcon } from './icons/ExportIcon';
import { PdfIcon } from './icons/PdfIcon';
import { SparklesIcon } from './icons/SparklesIcon';

interface ReportExportMenuProps {
  onSelect: (type: 'pdf' | 'csv' | 'insights') => void;
}

/** Offers the export formats of a report. */
export const ReportExportMenu: React.FC<ReportExportMenuProps> = ({ onSelect }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        title={t('report.export.optionsTitle')}
        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-brand-text-on-accent bg-brand-accent hover:bg-brand-accent/90"
      >
        <ExportIcon className="h-5 w-5 mr-2" />
        {t('report.export')}
        <ChevronDownIcon
          className={`h-4 w-4 ml-1.5 transform transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && (
        <div
          className="absolute right-0 mt-2 w-48 bg-surface border border-border rounded-md shadow-lg z-10 animate-fadeIn"
          style={{ animationDuration: '150ms' }}
        >
          <button
            type="button"
            onClick={() => {
              onSelect('pdf');
              setIsOpen(false);
            }}
            className="w-full text-left flex items-center gap-3 px-3 py-2 text-sm hover:bg-surface-hover"
          >
            <PdfIcon className="h-4 w-4" /> {t('report.export.pdf')}
          </button>
          <button
            type="button"
            onClick={() => {
              onSelect('csv');
              setIsOpen(false);
            }}
            className="w-full text-left flex items-center gap-3 px-3 py-2 text-sm hover:bg-surface-hover"
          >
            <CsvIcon className="h-4 w-4" /> {t('report.export.csv')}
          </button>
          <button
            type="button"
            onClick={() => {
              onSelect('insights');
              setIsOpen(false);
            }}
            className="w-full text-left flex items-center gap-3 px-3 py-2 text-sm hover:bg-surface-hover"
          >
            <SparklesIcon className="h-4 w-4" /> {t('report.export.insightsCsv')}
          </button>
        </div>
      )}
    </div>
  );
};
