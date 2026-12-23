import React, { useEffect, useId, useMemo, useRef } from 'react';
import { Marked, type TokenizerAndRendererExtension, type Tokens } from 'marked';
import type { RankedArticle } from '../types';
import { useTranslation } from '../hooks/useTranslation';
import {
  buildCitationIndex,
  findCitationStart,
  findCitedArticle,
  numberCitedSources,
  readCitationRun,
  type CitationIndex,
  type CitedSource,
} from '../lib/reportCitations';
import {
  articleExternalUrl,
  canonicalArticleKey,
  formatLegacyArticleKeyLabel,
  resolveArticleId,
} from '../lib/sourceIdentifier';
import { ScientificProse } from './ui/ScientificProse';

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const asSentence = (text: string): string => (/[.?!]$/.test(text) ? text : `${text}.`);

/** Journal, year and type, as far as the corpus has them. */
const publicationDetails = ({ journal, pubYear, articleType }: RankedArticle): string =>
  // "Other" is the value for an unknown study type and tells the reader nothing.
  [journal, pubYear, articleType === 'Other' ? '' : articleType].filter(Boolean).join(', ');

const describeArticle = (article: RankedArticle): string =>
  `${asSentence(article.title)} ${publicationDetails(article)}`.trim();

interface CitationToken extends Tokens.Generic {
  type: 'citation';
  keys: string[];
}

/** Reads citations as Markdown syntax, so code and existing links stay as they are. */
const createCitationExtension = (
  index: CitationIndex,
  renderKey: (key: string) => string,
): TokenizerAndRendererExtension => ({
  name: 'citation',
  level: 'inline',
  start(text) {
    const start = findCitationStart(text);
    return start < 0 ? undefined : start;
  },
  tokenizer(text): CitationToken | undefined {
    if (this.lexer.state.inLink) return undefined;
    const run = readCitationRun(text, index);
    return run ? { type: 'citation', raw: run.raw, keys: run.keys } : undefined;
  },
  renderer: (token) => `[${(token as CitationToken).keys.map(renderKey).join(', ')}]`,
});

const findSources = (markdown: string, index: CitationIndex): CitedSource[] => {
  const reader = new Marked({ extensions: [createCitationExtension(index, escapeHtml)] });
  const keys: string[] = [];
  reader.walkTokens(reader.lexer(markdown), (token) => {
    if (token.type === 'citation') keys.push(...(token as CitationToken).keys);
  });
  return numberCitedSources(keys, index);
};

const ReferenceItem: React.FC<{ source: CitedSource; id: string }> = ({ source, id }) => {
  const { article } = source;
  const url = articleExternalUrl(article);
  const label = formatLegacyArticleKeyLabel(canonicalArticleKey(resolveArticleId(article)));
  const details = publicationDetails(article);
  return (
    <li id={id} tabIndex={-1} className="focus-ring-aa rounded-sm">
      {article.authors && <>{asSentence(article.authors)} </>}
      <strong>{asSentence(article.title)}</strong> {details && `${details}. `}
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
