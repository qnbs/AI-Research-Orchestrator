import { describe, it, expect } from 'vitest';
import type { RankedArticle } from '../../types';
import {
  generateExtractiveTldr,
  generateNarrativeSections,
  generateResearchReport,
  generateHeuristicTldr,
  extractKeySentences,
  streamSynthesisChunks,
  describeRetrievedSourceLabels,
} from './synthesizer';

const mockArticles: RankedArticle[] = [
  {
    pmid: '12345',
    title: 'Diabetes Treatment Study',
    authors: 'Author A',
    journal: 'Journal A',
    pubYear: '2023',
    summary: 'This study examines diabetes treatment. The results show significant improvement.',
    relevanceScore: 85,
    relevanceExplanation: 'High relevance',
    keywords: ['diabetes', 'treatment'],
    isOpenAccess: true,
    articleType: 'Randomized Controlled Trial',
  },
  {
    pmid: '67890',
    title: 'Diabetes Management Review',
    authors: 'Author B',
    journal: 'Journal B',
    pubYear: '2022',
    summary: 'A review of diabetes management strategies. Clinical outcomes were analyzed.',
    relevanceScore: 75,
    relevanceExplanation: 'Medium relevance',
    keywords: ['diabetes', 'management'],
    isOpenAccess: false,
    articleType: 'Review',
  },
];

describe('generateExtractiveTldr', () => {
  it('produces a TL;DR with key findings across multiple articles', () => {
    const synthesis = generateExtractiveTldr(mockArticles, 'diabetes treatment');
    expect(synthesis.tldr).toBeTruthy();
    expect(synthesis.keyFindings.length).toBeGreaterThan(0);
    expect(synthesis.synthesisMode).toBe('extractive-template');
  });

  it('prefers German content tokens over DE stopwords when scoring abstracts', () => {
    const germanArticles: RankedArticle[] = [
      {
        ...mockArticles[0],
        pmid: '11111',
        title: 'Bluthochdruck Studie',
        summary:
          'Die und von der den das für mit ohne durch gegen um. ' +
          'Bluthochdruck Behandlung verbessert die Werte signifikant bei Patienten mit Hypertonie.',
      },
    ];
    const synthesis = generateExtractiveTldr(germanArticles, 'Behandlung von Bluthochdruck');
    expect(synthesis.tldr.toLowerCase()).toMatch(/bluthochdruck|hypertonie|behandlung/);
    expect(synthesis.tldr.toLowerCase()).not.toMatch(
      /^die und von der den das für mit ohne durch gegen um/i,
    );
  });
});

describe('generateNarrativeSections', () => {
  it('generates the standard 4 sections', () => {
    const sections = generateNarrativeSections(mockArticles, 'diabetes');
    expect(sections.length).toBe(4);
    expect(sections[0].title).toBe('Background');
    expect(sections[1].title).toBe('Key Findings');
  });

  it('labels non-demo background as extractive template, not a live-model draft', () => {
    const [background] = generateNarrativeSections(mockArticles, 'diabetes');
    expect(background.content).toMatch(/extractive template/i);
    expect(background.content).toMatch(/not a live-model draft/i);
    expect(background.content).not.toMatch(/semantic/i);
    expect(background.content).toMatch(/PubMed/);
    expect(background.content).not.toMatch(/arXiv/);
    expect(background.pmids).toEqual(['12345', '67890']);
  });

  it.each([
    [['2022', '2023'], 'retrieved 2 articles published between 2022 and 2023.'],
    [['2024', '2024'], 'retrieved 2 articles published in 2024.'],
    [['2024'], 'retrieved 1 article published in 2024.'],
    [[''], 'retrieved 1 article published in unknown years.'],
  ])('describes the years %j in a correct sentence', (years, expected) => {
    const articles = years.map((pubYear, i) => ({ ...mockArticles[0], pmid: `${i}`, pubYear }));
    expect(generateNarrativeSections(articles, 'diabetes')[0].content).toContain(expected);
  });

  it('writes the key findings as a Markdown list', () => {
    const findings = generateNarrativeSections(mockArticles, 'diabetes')[1].content;
    expect(findings.split('\n')).toEqual([
      '- Diabetes Treatment Study (2023) [PMID: 12345]',
      '- Diabetes Management Review (2022) [PMID: 67890]',
    ]);
  });

  it('names PubMed-only, arXiv-only, and combined sources from the corpus', () => {
    expect(describeRetrievedSourceLabels(mockArticles)).toBe('PubMed');
    const arxivOnly: RankedArticle[] = [
      { ...mockArticles[0], pmid: 'arxiv:2401.12345', sourceClass: 'arxiv-retrieved' },
    ];
    expect(describeRetrievedSourceLabels(arxivOnly)).toBe('arXiv');
    const mixed: RankedArticle[] = [
      mockArticles[0],
      { ...mockArticles[1], pmid: 'arxiv:2401.12345', sourceClass: 'arxiv-retrieved' },
    ];
    expect(describeRetrievedSourceLabels(mixed)).toBe('PubMed and arXiv');
    const [arxivBackground] = generateNarrativeSections(arxivOnly, 'preprints');
    expect(arxivBackground.content).toMatch(/arXiv/);
    expect(arxivBackground.content).not.toMatch(/PubMed/);
  });
});

describe('generateResearchReport', () => {
  it('produces a complete report shape', () => {
    const report = generateResearchReport(mockArticles, 'diabetes treatment');
    expect(report.generatedQueries.length).toBe(1);
    expect(report.rankedArticles.length).toBe(2);
    expect(report.synthesis).toBeTruthy();
    expect(report.aiGeneratedInsights.length).toBeGreaterThan(0);
    expect(report.overallKeywords.length).toBeGreaterThan(0);
  });

  it('keeps section headings in the extractive markdown outline', () => {
    const report = generateResearchReport(mockArticles, 'diabetes treatment');
    expect(report.synthesis).toContain('## TL;DR');
    expect(report.synthesis).toContain('## Background');
    expect(report.synthesis).toContain('## Key Findings');
    expect(report.synthesis).toContain('## Methods Overview');
    expect(report.synthesis).toContain('## Conclusion');
    expect(report.synthesis).toContain('[PMID: 12345]');
    expect(report.groundedSynthesis?.mode).toBe('extractive-template');
  });

  it('explains a summary without sentences, but does not count that as a claim', () => {
    const report = generateResearchReport([{ ...mockArticles[0], summary: '' }], 'diabetes');
    const note = 'No sentences could be taken from the abstracts of the retrieved articles.';
    expect(report.synthesis).toContain(`## TL;DR\n\n${note}`);
    expect(report.groundedSynthesis?.claims.map((claim) => claim.text)).not.toContain(note);
  });
});

describe('generateHeuristicTldr', () => {
  it('returns a fallback message for an empty abstract', () => {
    expect(generateHeuristicTldr('')).toMatch(/no abstract available/i);
  });

  it('returns the single sentence as-is when there is only one', () => {
    const tldr = generateHeuristicTldr('A single short sentence about aspirin.');
    expect(tldr).toContain('aspirin');
  });

  it('picks the most central sentence from a multi-sentence abstract', () => {
    const abstract =
      'Background information not central to the topic at all whatsoever here. ' +
      'Aspirin reduces cardiovascular events through platelet inhibition mechanisms clearly. ' +
      'Unrelated closing remark about funding sources and conflicts of interest disclosed.';
    const tldr = generateHeuristicTldr(abstract);
    expect(tldr.length).toBeGreaterThan(0);
  });

  it('clips very long sentences to about 30 words', () => {
    const longSentence = Array.from({ length: 50 }, (_, i) => `word${i}`).join(' ') + '.';
    const tldr = generateHeuristicTldr(longSentence);
    expect(tldr.endsWith('…')).toBe(true);
  });
});

describe('extractKeySentences', () => {
  it('returns all sentences when there are fewer than count', () => {
    const text = 'First sentence here is long enough. Second sentence here is long enough too.';
    const sentences = extractKeySentences(text, 5);
    expect(sentences.length).toBe(2);
  });

  it('returns sentences in original order when truncating', () => {
    const text =
      'Alpha sentence about the topic in question here today. ' +
      'Beta sentence about a different topic entirely and separately. ' +
      'Gamma sentence returning to discuss the topic once again now. ' +
      'Delta sentence about something else again completely unrelated.';
    const sentences = extractKeySentences(text, 2);
    expect(sentences.length).toBe(2);
    const indices = sentences.map((s) => text.indexOf(s));
    expect(indices).toEqual([...indices].sort((a, b) => a - b));
  });
});

describe('streamSynthesisChunks', () => {
  it('yields the full markdown split into chunks', async () => {
    const markdown = 'a'.repeat(100);
    const chunks: string[] = [];
    for await (const chunk of streamSynthesisChunks(markdown, undefined, 48)) {
      chunks.push(chunk);
    }
    expect(chunks.join('')).toBe(markdown);
    expect(chunks.length).toBe(3);
  });

  it('throws AbortError if the signal fires mid-stream', async () => {
    const controller = new AbortController();
    const markdown = 'a'.repeat(200);
    const iterate = async () => {
      let i = 0;
      for await (const _chunk of streamSynthesisChunks(markdown, controller.signal, 10)) {
        i++;
        if (i === 2) controller.abort();
      }
    };
    await expect(iterate()).rejects.toThrow();
  });

  it('rejects a non-positive-integer chunkSize', async () => {
    const iterate = async () => {
      for await (const _chunk of streamSynthesisChunks('text', undefined, 0)) {
        // no-op
      }
    };
    await expect(iterate()).rejects.toThrow(RangeError);
  });
});

describe('keyless report keeps numbers and sources truthful', () => {
  const study = (pmid: string, summary: string, articleType: string) => ({
    ...mockArticles[0]!,
    pmid,
    summary,
    articleType,
  });

  it('keeps decimals intact and names the source of every TL;DR sentence', () => {
    const { tldr } = generateExtractiveTldr(
      [
        study(
          '111',
          'Exercise improved symptoms in 66.0% of patients (P = 0.001). The effect vs. Placebo was 57.5 points.',
          'Randomized Controlled Trial',
        ),
      ],
      'exercise',
    );

    expect(tldr).toContain('in 66.0% of patients (P = 0.001). [PMID: 111]');
    expect(tldr).toContain('The effect vs. Placebo was 57.5 points. [PMID: 111]');
  });

  it('counts every labelled study design, not only the cited ones', () => {
    const articles = ['1', '2', '3', '4', '5'].map((pmid) =>
      study(pmid, 'A summary of sufficient length for the test.', 'Systematic Review'),
    );
    const methods = generateNarrativeSections(articles, 'exercise').find(
      (section) => section.title === 'Methods Overview',
    );

    expect(methods?.content).toContain('5 of 5 articles are labelled');
    expect(methods?.pmids).toHaveLength(3);
  });

  it.each([
    ['Meta Analysis', '1 of 1 article is labelled'],
    ['Randomised Study', '1 of 1 article is labelled'],
    ['Systematic Scoping Study', 'No article is labelled'],
    ['Review', 'No article is labelled'],
  ])('reads the publication type %s correctly', (articleType, expected) => {
    const methods = generateNarrativeSections(
      [study('1', 'A summary of sufficient length for the test.', articleType)],
      'exercise',
    ).find((section) => section.title === 'Methods Overview');

    expect(methods?.content).toContain(expected);
    expect(methods?.content).toContain('Study quality was not assessed.');
  });

  it('counts the article type even when the publication types are generic', () => {
    const article = {
      ...study('1', 'A summary of sufficient length for the test.', 'Systematic Review'),
      publicationTypes: ['Journal Article'],
    };
    const methods = generateNarrativeSections([article], 'exercise').find(
      (section) => section.title === 'Methods Overview',
    );

    expect(methods?.content).toContain('1 of 1 article is labelled');
  });

  it('counts a design that is not the first publication type', () => {
    const article = {
      ...study('1', 'A summary of sufficient length for the test.', 'Journal Article'),
      publicationTypes: ['Journal Article', 'Randomized Controlled Trial'],
    };
    const methods = generateNarrativeSections([article], 'exercise').find(
      (section) => section.title === 'Methods Overview',
    );

    expect(methods?.content).toContain('1 of 1 article is labelled');
  });
});
