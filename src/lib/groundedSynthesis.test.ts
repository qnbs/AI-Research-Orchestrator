import { describe, it, expect } from 'vitest';
import {
  buildGroundedSynthesisFromExtractive,
  extractGroundedClaimsFromMarkdown,
  rebuildSynthesisFromClaims,
  sanitizeGroundedClaims,
  sanitizeGroundedSynthesis,
  sanitizeSynthesisForExport,
} from './groundedSynthesis';

describe('buildGroundedSynthesisFromExtractive', () => {
  it('maps extractive findings and narrative sections to claims', () => {
    const result = buildGroundedSynthesisFromExtractive(
      {
        tldr: 'Summary sentence.',
        keyFindings: [{ pmid: '1', sentence: 'Finding one.', score: 0.9 }],
        synthesisMode: 'extractive-template',
      },
      [{ title: 'Background', content: 'Context text.', pmids: ['1', '2'] }],
    );

    expect(result.mode).toBe('extractive-template');
    expect(result.claims.length).toBeGreaterThanOrEqual(3);
    expect(result.claims[0].pmids).toContain('1');
  });
});

describe('extractGroundedClaimsFromMarkdown', () => {
  it('extracts corpus-bound PMIDs from markdown blocks', () => {
    const claims = extractGroundedClaimsFromMarkdown(
      '## Findings\n\nDrug X reduced risk (PMID: 1).\n\nUnrelated paragraph.',
      ['1', '2'],
    );
    expect(claims).toHaveLength(1);
    expect(claims[0].pmids).toEqual(['1']);
  });
});

describe('code blocks with blank lines', () => {
  it('keeps the claim after the code and ignores identifiers inside it', () => {
    const text = '~~~text\nPMID: 222\n\n~~~\nResult [PMID: 111].';
    expect(extractGroundedClaimsFromMarkdown(text, ['111', '222'])).toEqual([
      { text, pmids: ['111'] },
    ]);
  });

  it.each(['- ', '1. '])('knows a fence after "%s"', (marker) => {
    const indent = ' '.repeat(marker.length);
    const text = [
      `${marker}~~~`,
      `${indent}PMID: 222`,
      '',
      `${indent}~~~`,
      `${marker}Result [PMID: 111].`,
    ].join('\n');
    expect(extractGroundedClaimsFromMarkdown(text, ['111', '222'])).toEqual([
      { text, pmids: ['111'] },
    ]);
  });

  it('reads a long line of list markers without delay', () => {
    const line = '*\t\t'.repeat(5_000);
    const start = performance.now();
    expect(extractGroundedClaimsFromMarkdown(`${line}x`, ['111'])).toEqual([]);
    expect(performance.now() - start).toBeLessThan(1_000);
  });

  it('keeps the claims after a fence that is never closed', () => {
    const text = '~~~text\nexample\n\nResult [PMID: 111].';
    expect(extractGroundedClaimsFromMarkdown(text, ['111'])).toEqual([
      { text: 'Result [PMID: 111].', pmids: ['111'] },
    ]);
  });
});

describe('sanitizeGroundedClaims', () => {
  it('drops claims with no valid corpus PMIDs', () => {
    const corpus = new Set(['1']);
    const { claims, metrics } = sanitizeGroundedClaims(
      [
        { text: 'Valid', pmids: ['1', '99'] },
        { text: 'Invalid', pmids: ['88'] },
      ],
      corpus,
    );
    expect(claims).toEqual([{ text: 'Valid', pmids: ['1'] }]);
    expect(metrics.invalidCitations).toBe(2);
    expect(metrics.droppedClaims).toBe(1);
  });
});

describe('sanitizeGroundedSynthesis', () => {
  it('returns undefined when all claims are dropped', () => {
    const { groundedSynthesis, metrics } = sanitizeGroundedSynthesis(
      { mode: 'narrative-extracted', claims: [{ text: 'X', pmids: ['9'] }] },
      ['1'],
    );
    expect(groundedSynthesis).toBeUndefined();
    expect(metrics.droppedClaims).toBe(1);
  });
});

describe('sanitizeSynthesisForExport', () => {
  it('rebuilds synthesis from corpus-cited paragraphs only', () => {
    const synthesis =
      '## Findings\nDrug X reduced risk (PMID: 1).\n\nUncited speculation without PMID.';
    const { synthesis: cleaned, uncitedParagraphsRemoved } = sanitizeSynthesisForExport(
      synthesis,
      undefined,
      ['1'],
    );
    expect(cleaned).toContain('## Findings');
    expect(cleaned).toContain('PMID: 1');
    expect(cleaned).not.toContain('Uncited speculation');
    expect(uncitedParagraphsRemoved).toBe(1);
  });

  it('prefers structured grounded claims over markdown extraction', () => {
    const grounded = {
      mode: 'narrative-extracted' as const,
      claims: [{ text: 'Structured claim (PMID: 1).', pmids: ['1'] }],
    };
    const { synthesis: cleaned } = sanitizeSynthesisForExport(
      'Uncited paragraph.\n\nAnother uncited block.',
      grounded,
      ['1'],
    );
    expect(cleaned).toBe('Structured claim (PMID: 1).');
  });

  it('returns original synthesis when no corpus-cited blocks exist', () => {
    const synthesis = 'No citations here.';
    const result = sanitizeSynthesisForExport(synthesis, undefined, ['1']);
    expect(result.synthesis).toBe('');
    expect(result.uncitedParagraphsRemoved).toBe(1);
  });

  it('ignores heading-only blocks when counting uncited paragraphs', () => {
    const synthesis = '## Findings\n\n## Methods';
    const result = sanitizeSynthesisForExport(synthesis, undefined, ['1']);
    expect(result.synthesis).toBe('');
    expect(result.uncitedParagraphsRemoved).toBe(0);
  });

  it('preserves standalone heading blocks in rebuilt export synthesis', () => {
    const synthesis =
      '## Findings\n\nDrug X reduced risk (PMID: 1).\n\n## Methods\n\nUncited methods text.';
    const { synthesis: cleaned } = sanitizeSynthesisForExport(synthesis, undefined, ['1']);
    expect(cleaned).toContain('## Findings');
    expect(cleaned).toContain('## Methods');
    expect(cleaned).toContain('PMID: 1');
    expect(cleaned).not.toContain('Uncited methods');
  });
});

describe('rebuildSynthesisFromClaims', () => {
  it('joins claim text with blank lines', () => {
    expect(
      rebuildSynthesisFromClaims([
        { text: 'First.', pmids: ['1'] },
        { text: 'Second.', pmids: ['2'] },
      ]),
    ).toBe('First.\n\nSecond.');
  });
});

describe('claims that cite preprints', () => {
  const corpus = ['111', '222', 'doi:10.1101/x'];

  it.each([
    ['the label the app writes', 'Text [DOI: 10.1101/x].', ['doi:10.1101/x']],
    ['the key a model copies', 'Text [PMID: doi:10.1101/x].', ['doi:10.1101/x']],
    ['a list after one label', 'Text (PMID: 111, 222).', ['111', '222']],
  ])('are recognized with %s', (_name, text, pmids) => {
    expect(extractGroundedClaimsFromMarkdown(text, corpus)).toEqual([{ text, pmids }]);
  });

  it('stay in the exported synthesis', () => {
    const synthesis = 'First [PMID: 111].\n\nSecond [DOI: 10.1101/x].';
    expect(sanitizeSynthesisForExport(synthesis, undefined, corpus).synthesis).toBe(synthesis);
  });
});
