import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScientificProse } from './ScientificProse';

const levels = () =>
  screen.getAllByRole('heading').map((heading) => `${heading.tagName} ${heading.textContent}`);

describe('ScientificProse', () => {
  it('places the headings below the section they belong to and keeps their order', () => {
    render(
      <ScientificProse topHeading={4} markdown={'## TL;DR\n\nText\n\n### Detail\n\n## Method'} />,
    );
    expect(levels()).toEqual(['H4 TL;DR', 'H5 Detail', 'H4 Method']);
  });

  it('also moves headings inside quotes and lists', () => {
    render(<ScientificProse topHeading={4} markdown={'# Top\n\n> ## Quoted\n\n- ## Listed'} />);
    expect(levels()).toEqual(['H4 Top', 'H5 Quoted', 'H5 Listed']);
  });

  it('keeps the outline when the text is deeper than HTML headings go', () => {
    render(<ScientificProse topHeading={5} markdown={'# A\n\n## B\n\n### C'} />);
    expect(levels()).toEqual(['H5 A', 'H6 B', 'H6 C']);
    expect(screen.getByRole('heading', { level: 6 })).toHaveTextContent('B');
    expect(screen.getByRole('heading', { level: 7 })).toHaveTextContent('C');
  });

  it('renders text without headings, and nothing for an empty text', () => {
    const { container, rerender } = render(
      <ScientificProse topHeading={4} markdown={'One\ntwo **bold**'} />,
    );
    expect(container.querySelector('p')?.innerHTML).toBe('One<br>two <strong>bold</strong>');
    rerender(<ScientificProse topHeading={4} markdown="" />);
    expect(container.firstElementChild).toBeEmptyDOMElement();
    rerender(<ScientificProse topHeading={4} markdown={undefined} />);
    expect(container.firstElementChild).toBeEmptyDOMElement();
  });

  it('keeps a table a table and lets only its wrapper scroll', () => {
    render(
      <ScientificProse topHeading={4} markdown={'| Study | n |\n| --- | ---: |\n| A | 12 |'} />,
    );
    expect(screen.getByRole('cell', { name: '12' })).toHaveAttribute('align', 'right');
    expect(screen.getByRole('table').parentElement).toHaveClass('table-scroll');
    expect(screen.getByRole('table').parentElement).toHaveAttribute('tabindex', '0');
  });

  it('removes scripts, event handlers and script links', () => {
    const { container } = render(
      <ScientificProse
        topHeading={4}
        markdown={[
          '## <img src=x onerror="alert(1)">Title',
          '<script>alert(2)</script>',
          '[link](javascript:alert(3))',
          '<svg><a xlink:href="javascript:alert(4)">x</a></svg>',
          '<iframe src="https://example.org"></iframe>',
        ].join('\n\n')}
      />,
    );
    expect(container.innerHTML).not.toMatch(/<script|<iframe|onerror|javascript:/i);
    expect(container.querySelector('h4')).toHaveTextContent('Title');
  });
});
