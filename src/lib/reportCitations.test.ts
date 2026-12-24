import { describe, expect, it } from 'vitest';
import type { RankedArticle } from '../types';
import { formatLegacyArticleKeyLabel } from './sourceIdentifier';
import {
  buildCitationIndex,
  findCitationStart,
  findSources,
  numberCitations,
  numberCitedSources,
  readCitationRun,
} from './reportCitations';

const article = (pmid: string): RankedArticle => ({
  pmid,
  title: `Title ${pmid}`,
  authors: 'A',
  journal: 'J',
  pubYear: '2024',
  summary: '',
  relevanceScore: 1,
  relevanceExplanation: '',
  keywords: [],
  isOpenAccess: false,
});

const index = buildCitationIndex(
  ['111', '222', 'doi:10.1101/2024.01.02.(3)', 'demo:aspirin-1'].map(article),
);

describe('readCitationRun', () => {
  it.each([
    ['[PMID: 111] next', '[PMID: 111]', ['111']],
    ['(PMID 111)', '(PMID 111)', ['111']],
    ['PMID:111. Next', 'PMID:111', ['111']],
    ['[PMID: 111, PMID: 222]', '[PMID: 111, PMID: 222]', ['111', '222']],
    ['PMIDs 111, 222 and 111', 'PMIDs 111, 222 and 111', ['111', '222', '111']],
    ['[PMID: demo:aspirin-1]', '[PMID: demo:aspirin-1]', ['demo:aspirin-1']],
    [
      '[PMID: doi:10.1101/2024.01.02.(3)].',
      '[PMID: doi:10.1101/2024.01.02.(3)]',
      ['doi:10.1101/2024.01.02.(3)'],
    ],
    ['(PMID: doi:10.5/x).', '(PMID: doi:10.5/x)', ['doi:10.5/x']],
  ])('reads %s', (text, raw, keys) => {
    expect(readCitationRun(text, index)).toEqual({ raw, keys });
  });

  it.each([
    '111',
    'doi:10.1101/2024.01.02.(3)',
    'arxiv:2401.01234v2',
    'arxiv:2301.1',
    'pmcid:7654321',
    'demo:aspirin-1',
  ])('reads the label that the app itself writes for %s', (key) => {
    const raw = `[${formatLegacyArticleKeyLabel(key)}]`;
    expect(findCitationStart(`Text ${raw}.`)).toBe(5);
    expect(readCitationRun(`${raw}.`, index)).toEqual({ raw, keys: [key] });
  });

  it('reads a list with different kinds of identifiers', () => {
    expect(readCitationRun('[PMID: 111; DOI: 10.5/x]', index)?.keys).toEqual(['111', 'doi:10.5/x']);
  });

  it('does not take a web address or a missing number for a citation', () => {
    expect(findCitationStart('The PMID is missing.')).toBe(-1);
    expect(findCitationStart('See https://doi.org/10.5/x and arXiv preprints.')).toBe(-1);
  });

  it('keeps an unknown identifier instead of dropping or guessing it', () => {
    expect(readCitationRun('[PMID: 999]', index)?.keys).toEqual(['999']);
    expect(readCitationRun('[PMID: 1111]', index)?.keys).toEqual(['1111']);
  });

  it('keeps a list together when one of its numbers is unknown', () => {
    expect(readCitationRun('[PMID: 111, 39999999, 222]', index)?.keys).toEqual([
      '111',
      '39999999',
      '222',
    ]);
  });

  it('does not take a year or a demo word for an identifier', () => {
    expect(readCitationRun('(PMID: 111, 2023)', index)).toBeNull();
    expect(readCitationRun('PMID: 111, 2023)', index)?.keys).toEqual(['111']);
    expect(readCitationRun('[Demo ID: aspirin-1, unclear]', index)).toBeNull();
  });

  it('does not read an ordinary number after a citation as an identifier', () => {
    expect(readCitationRun('PMID 111, 45 patients', index)).toEqual({
      raw: 'PMID 111',
      keys: ['111'],
    });
  });

  it('leaves Markdown links and brackets with other text alone', () => {
    expect(readCitationRun('[PMID: 111](https://example.org)', index)).toBeNull();
    expect(readCitationRun('(PMID 111, a small trial)', index)).toBeNull();
    expect(readCitationRun('PMID numbers', index)).toBeNull();
  });
});

describe('numberCitedSources', () => {
  it('numbers articles by first citation and skips unknown ones', () => {
    const sources = numberCitedSources(['222', '111', '999', '222'], index);
    expect(sources.map((s) => [s.number, s.article.pmid])).toEqual([
      [1, '222'],
      [2, '111'],
    ]);
  });
});

describe('numberCitations', () => {
  const number = (markdown: string) =>
    numberCitations(markdown, index, findSources(markdown, index), (key) => `? ${key}`);

  it('replaces citations by the number of their source and names unknown ones', () => {
    expect(number('A [PMID: 222].\n\n- B (PMID 111, PMID 222)\n- C [PMID: 99999]')).toBe(
      'A [1].\n\n- B [2, 1]\n- C [? 99999]',
    );
  });

  it('leaves code and links alone, also when a real citation has the same text', () => {
    expect(number('`[PMID: 111]` then [PMID: 111]')).toBe('`[PMID: 111]` then [1]');
    expect(number('[see PMID: 111](https://example.org) then PMID: 111')).toBe(
      '[see PMID: 111](https://example.org) then [1]',
    );
  });

  it('numbers a citation between a link with code and the same code', () => {
    expect(number('[see `x`](https://example.org) [PMID: 111] and `x`')).toBe(
      '[see `x`](https://example.org) [1] and `x`',
    );
  });

  it('numbers citations in emphasis, quotes and tables', () => {
    expect(
      number('**Bold [PMID: 111]**\n\n> Quote [PMID: 222]\n\n| a |\n| - |\n| [PMID: 111] |'),
    ).toBe('**Bold [1]**\n\n> Quote [2]\n\n| a |\n| - |\n| [1] |');
  });

  it('leaves the title of a link definition alone', () => {
    expect(number('[study]: https://example.org/ "PMID: 111"\nResult PMID: 111.')).toBe(
      '[study]: https://example.org/ "PMID: 111"\nResult [1].',
    );
  });

  it.each([
    '[study PMID: 111]',
    '[study PMID: 111][]',
    '[text][study PMID: 111]',
    '![study PMID: 111]',
  ])('keeps the reference link %s', (link) => {
    const definition = '[study PMID: 111]: https://example.org';
    expect(number(`${link} and PMID: 111\n\n${definition}`)).toBe(
      `${link} and [1]\n\n${definition}`,
    );
  });

  it('numbers citations after code in a quote and in a list', () => {
    expect(number('> ```\n> PMID: 111\n> ```\n\nResult PMID: 111.')).toBe(
      '> ```\n> PMID: 111\n> ```\n\nResult [1].',
    );
    expect(number('- Item\n\n  ```\n  PMID: 111\n  ```\n- Result PMID: 111')).toBe(
      '- Item\n\n  ```\n  PMID: 111\n  ```\n- Result [1]',
    );
  });

  it('numbers a citation list that is wrapped inside a quote', () => {
    expect(number('> Result [PMID: 111,\n> PMID: 222].')).toBe('> Result [1, 2].');
    expect(number('> Result [PMID: 111,\n> 222].')).toBe('> Result [1, 2].');
  });

  it('does not take the end of code or emphasis for part of a DOI', () => {
    const doi = 'DOI: 10.1101/2024.01.02.(3)';
    expect(number(`\`${doi}\` **${doi}** ![${doi}](a.png)`)).toBe(
      `\`${doi}\` **[1]** ![${doi}](a.png)`,
    );
  });
});
