import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';
import { marked, type Tokens } from 'marked';

type HeadingLevel = 2 | 3 | 4 | 5 | 6;

/** Moves all headings so that the highest one in the text gets the level `top`. */
const renderMarkdown = (markdown: string, top: HeadingLevel): string => {
  const tokens = marked.lexer(markdown.trim(), { breaks: true, gfm: true });
  const headings: Tokens.Heading[] = [];
  // Also finds headings nested in lists and quotes.
  marked.walkTokens(tokens, (token) => {
    if (token.type === 'heading') headings.push(token as Tokens.Heading);
  });
  const offset = top - Math.min(...headings.map((heading) => heading.depth));
  for (const heading of headings) heading.depth = Math.min(6, heading.depth + offset);
  // Sanitizing stays the last step; nothing may change the markup after it.
  return DOMPurify.sanitize(marked.parser(tokens, { breaks: true, gfm: true }));
};

interface ScientificProseProps {
  markdown: string;
  /** Level of the highest heading in the text: one below the heading it stands under. */
  topHeading: HeadingLevel;
  className?: string;
}

/**
 * Renders untrusted Markdown (reports, summaries, chat answers) as reading text.
 * Static JSX uses the class `scientific-prose` directly.
 */
export const ScientificProse: React.FC<ScientificProseProps> = ({
  markdown,
  topHeading,
  className = '',
}) => {
  const html = useMemo(() => renderMarkdown(markdown, topHeading), [markdown, topHeading]);
  return (
    <div
      className={`scientific-prose ${className}`}
      dangerouslySetInnerHTML={{ __html: html }} // skipcq: JS-0440
    />
  );
};
