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

/** Title, journal, year and type, as far as the corpus has them. */
const describeArticle = (article: RankedArticle): string =>
  [article.title.replace(/\.$/, ''), article.journal, article.pubYear, article.articleType]
    .filter(Boolean)
    .join('. ');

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
  const details = [article.journal, article.pubYear, article.articleType].filter(Boolean);
  return (
    <li id={id} tabIndex={-1} className="focus-ring-aa rounded-sm">
      {article.authors && <>{article.authors}. </>}
      <strong>{article.title}</strong> {details.join(', ')}.{' '}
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

interface ReportSynthesisProps {
  synthesis: string;
  articles: readonly RankedArticle[];
}

/** The synthesis with numbered citations and the list of cited articles. */
export const ReportSynthesis: React.FC<ReportSynthesisProps> = ({ synthesis, articles }) => {
  const { t } = useTranslation();
  const idPrefix = `reference-${useId()}-`;
  const textRef = useRef<HTMLDivElement>(null);
  const index = useMemo(() => buildCitationIndex(articles), [articles]);
  const sources = useMemo(() => findSources(synthesis, index), [synthesis, index]);

  const citationExtension = useMemo(() => {
    const numbers = new Map(sources.map(({ article, number }) => [article, number]));
    const renderKey = (key: string): string => {
      const article = findCitedArticle(index, key);
      const number = article && numbers.get(article);
      if (!article || !number) {
        return escapeHtml(
          t('report.references.unknown', { identifier: formatLegacyArticleKeyLabel(key) }),
        );
      }
      const description = describeArticle(article);
      const label = t('report.references.citeAria', { number, source: description });
      return `<a href="#${idPrefix}${number}" title="${escapeHtml(description)}" aria-label="${escapeHtml(label)}">${number}</a>`;
    };
    return createCitationExtension(index, renderKey);
  }, [idPrefix, index, sources, t]);

  // The address fragment selects the view in this app, so a citation moves the focus itself.
  useEffect(() => {
    const text = textRef.current;
    const showReference = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a');
      const target = link?.getAttribute('href')?.replace(/^#/, '');
      if (!target?.startsWith(idPrefix)) return;
      event.preventDefault();
      document.getElementById(target)?.focus();
    };
    text?.addEventListener('click', showReference);
    return () => text?.removeEventListener('click', showReference);
  }, [idPrefix]);

  return (
    <>
      <div ref={textRef}>
        <ScientificProse markdown={synthesis} topHeading={4} extension={citationExtension} />
      </div>
      {sources.length > 0 && (
        <section
          aria-labelledby={`${idPrefix}title`}
          className="scientific-prose mt-6 max-w-[70ch] border-t border-border pt-4 text-sm text-text-primary"
        >
          <h4 id={`${idPrefix}title`}>{t('report.references.title')}</h4>
          <ol>
            {sources.map((source) => (
              <ReferenceItem
                key={source.number}
                source={source}
                id={`${idPrefix}${source.number}`}
              />
            ))}
          </ol>
        </section>
      )}
    </>
  );
};
