import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';
import {
  Marked,
  Renderer,
  type MarkedExtension,
  type TokenizerAndRendererExtension,
  type Tokens,
} from 'marked';

/** The levels in use; `.scientific-prose` in index.css has sizes from h4 on. */
type HeadingLevel = 4 | 5;

type LeveledHeading = Tokens.Heading & { level?: number };

// An own instance: options of the shared `marked` would apply to the whole app.
const baseOptions: MarkedExtension = {
  breaks: true,
  gfm: true,
  renderer: {
    // HTML ends at h6; deeper headings keep their place in the outline through aria-level.
    heading(token) {
      const level = (token as LeveledHeading).level ?? token.depth;
      const tag = `h${Math.min(6, level)}`;
      const ariaLevel = level > 6 ? ` aria-level="${level}"` : '';
      return `<${tag}${ariaLevel}>${this.parser.parseInline(token.tokens)}</${tag}>\n`;
    },
    // The wrapper scrolls, so the table keeps its semantics and the page its width.
    table(token) {
      return `<div class="table-scroll" tabindex="0">${Renderer.prototype.table.call(this, token)}</div>`;
    },
  },
};
const baseReader = new Marked(baseOptions);

/** Moves all headings so that the highest one in the text gets the level `top`. */
const renderMarkdown = (
  markdown: string | undefined,
  top: HeadingLevel,
  extension?: TokenizerAndRendererExtension,
): string => {
  if (!markdown) return '';
  const reader = extension ? new Marked(baseOptions, { extensions: [extension] }) : baseReader;
  const tokens = reader.lexer(markdown.trim());
  const headings: LeveledHeading[] = [];
  // Also finds headings nested in lists and quotes.
  reader.walkTokens(tokens, (token) => {
    if (token.type === 'heading') headings.push(token as LeveledHeading);
  });
  const offset = top - Math.min(...headings.map((heading) => heading.depth));
  for (const heading of headings) heading.level = heading.depth + offset;
  // Sanitizing stays the last step; nothing may change the markup after it.
  return DOMPurify.sanitize(reader.parser(tokens));
};

interface ScientificProseProps {
  /** May be missing: some texts come from an AI answer without the requested field. */
  markdown: string | undefined;
  /** Level of the highest heading in the text: one below the heading it stands under. */
  topHeading: HeadingLevel;
  /** Additional inline syntax, e.g. citations. Keep it stable between renders. */
  extension?: TokenizerAndRendererExtension;
  className?: string;
}

/**
 * Renders untrusted Markdown (reports, summaries, chat answers) as reading text.
 * Static JSX uses the class `scientific-prose` directly.
 */
export const ScientificProse: React.FC<ScientificProseProps> = ({
  markdown,
  topHeading,
  extension,
  className = 'max-w-[70ch] text-text-primary',
}) => {
  const html = useMemo(
    () => renderMarkdown(markdown, topHeading, extension),
    [markdown, topHeading, extension],
  );
  return (
    <div
      className={`scientific-prose ${className}`}
      dangerouslySetInnerHTML={{ __html: html }} // skipcq: JS-0440
    />
  );
};
