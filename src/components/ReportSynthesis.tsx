import React, { useEffect, useId, useMemo, useRef } from 'react';
import { ClipboardIcon } from './icons/ClipboardIcon';
import { UiIconButton } from './ui/UiPrimitives';
import type { RankedArticle, ResearchReport } from '../types';
import { useTranslation } from '../hooks/useTranslation';
import {
  buildCitationIndex,
  createCitationExtension,
  describeArticle,
  describeReference,
  findCitedArticle,
  findSources,
  type CitedSource,
} from '../lib/reportCitations';
import { formatLegacyArticleKeyLabel } from '../lib/sourceIdentifier';
import { ScientificProse } from './ui/ScientificProse';

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ReferenceItem: React.FC<{ source: CitedSource; id: string }> = ({ source, id }) => {
  const { authors, title, details, label, url } = describeReference(source.article);
  return (
    <li id={id} tabIndex={-1} className="focus-ring-aa rounded-sm">
      {authors && <>{authors} </>}
      <strong>{title}</strong> {details && `${details} `}
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      ) : (
        label
      )}
    </li>
  );
};

const ReferenceList: React.FC<{ sources: readonly CitedSource[]; idPrefix: string }> = ({
  sources,
  idPrefix,
}) => {
  const { t } = useTranslation();
  return (
    <section
      aria-labelledby={`${idPrefix}title`}
      className="scientific-prose mt-6 max-w-[70ch] border-t border-border pt-4 text-text-primary"
    >
      <h4 id={`${idPrefix}title`}>{t('report.references.title')}</h4>
      <ol className="text-sm">
        {sources.map((source) => (
          <ReferenceItem key={source.number} source={source} id={`${idPrefix}${source.number}`} />
        ))}
      </ol>
    </section>
  );
};

type Translate = ReturnType<typeof useTranslation>['t'];

const renderUnknown = (key: string, t: Translate): string =>
  escapeHtml(t('report.references.unknown', { identifier: formatLegacyArticleKeyLabel(key) }));

const renderReference = ({ article, number }: CitedSource, idPrefix: string, t: Translate) => {
  const description = describeArticle(article);
  const label = t('report.references.citeAria', { number, source: description });
  return `<a href="#${idPrefix}${number}" title="${escapeHtml(description)}" aria-label="${escapeHtml(label)}">${number}</a>`;
};

/** The address fragment selects the view in this app, so a citation moves the focus itself. */
const useReferenceFocus = (idPrefix: string) => {
  const textRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const text = textRef.current;
    const showReference = (event: MouseEvent) => {
      const link = (event.target as Element).closest(`a[href^="#${idPrefix}"]`);
      if (!link) return;
      event.preventDefault();
      document.getElementById(link.getAttribute('href')?.slice(1) ?? '')?.focus();
    };
    text?.addEventListener('click', showReference);
    return () => text?.removeEventListener('click', showReference);
  }, [idPrefix]);
  return textRef;
};

interface ReportSynthesisProps {
  synthesis: string;
  articles: readonly RankedArticle[];
}

/** The synthesis with numbered citations and the list of cited articles. */
export const ReportSynthesis: React.FC<ReportSynthesisProps> = ({ synthesis, articles }) => {
  const { t } = useTranslation();
  const idPrefix = `reference-${useId()}-`;
  const textRef = useReferenceFocus(idPrefix);
  const index = useMemo(() => buildCitationIndex(articles), [articles]);
  const sources = useMemo(() => findSources(synthesis, index), [synthesis, index]);

  const citationExtension = useMemo(() => {
    const byArticle = new Map(sources.map((source) => [source.article, source]));
    return createCitationExtension(index, (key) => {
      const article = findCitedArticle(index, key);
      const source = article && byArticle.get(article);
      return source ? renderReference(source, idPrefix, t) : renderUnknown(key, t);
    });
  }, [idPrefix, index, sources, t]);

  return (
    <>
      <div ref={textRef}>
        <ScientificProse markdown={synthesis} topHeading={4} extension={citationExtension} />
      </div>
      {sources.length > 0 && <ReferenceList sources={sources} idPrefix={idPrefix} />}
    </>
  );
};

/** The synthesis of a report, or the reason why there is none. */
export const ReportSynthesisSection: React.FC<{ report: ResearchReport }> = ({ report }) => {
  const { t } = useTranslation();
  if (report.completionStatus === 'partial' && !report.synthesis.trim()) {
    return <p className="p-2 text-text-secondary">{t('report.synthesis.empty')}</p>;
  }
  return <ReportSynthesis synthesis={report.synthesis} articles={report.rankedArticles} />;
};

/** There is nothing to copy when a run stopped before the synthesis. */
export const CopySynthesisButton: React.FC<{ synthesis: string; onCopy: () => void }> = ({
  synthesis,
  onCopy,
}) => {
  const { t } = useTranslation();
  if (!synthesis.trim()) return null;
  return (
    <UiIconButton onClick={onCopy} label={t('report.synthesis.copyAria')}>
      <ClipboardIcon className="h-4 w-4" />
    </UiIconButton>
  );
};
