import type { KnowledgeBaseEntry } from '../../../types';

const LONG_QUERY =
  '(("cardiovascular diseases"[MeSH Terms] OR "myocardial infarction"[Title/Abstract]) AND ("aspirin"[MeSH Terms] OR acetylsalicylic[Title/Abstract])) AND (randomizedcontrolledtrial[Filter]) AND (2015:2024[pdat])';

const SYNTHESIS = `## Key Findings

Low-dose aspirin was compared with placebo [PMID: 39000011, 39000012].

| Trial | Participants | Major bleeding | Cardiovascular events |
| --- | --- | --- | --- |
| First synthetic trial | 12,546 | 0.97 % | 4.29 % |
| Second synthetic trial | 19,114 | 3.80 % | 10.70 % |

### Limits

1. Both trials are synthetic test data.
2. The query \`${LONG_QUERY.slice(0, 90)}\` was used.

> No conclusion can be drawn from this text.
`;

const trial = (pmid: string, title: string) => ({
  pmid,
  title,
  authors: 'Example A, Sample B',
  journal: 'Journal of Synthetic Trials',
  pubYear: '2024',
  summary: 'A synthetic abstract that describes no real study. '.repeat(12).trim(),
  aiSummary: 'A synthetic summary for the layout test.',
  relevanceScore: 88,
  relevanceExplanation: 'Matches the topic and the study type.',
  keywords: ['aspirin', 'primary prevention', 'placebo-controlled study'],
  isOpenAccess: true,
  articleType: 'Randomized Controlled Trial',
  sourceClass: 'pubmed-retrieved' as const,
});

const articles = [
  trial('39000011', 'First synthetic trial of low-dose aspirin'),
  trial('39000012', 'Second synthetic trial of low-dose aspirin'),
];

/**
 * A finished report with everything a search rarely returns at once: a table, a long query,
 * consulted sources and the corpus-supported level. All of it is synthetic.
 */
export const STORED_REPORT: KnowledgeBaseEntry = {
  id: 'ux-stored-report',
  title: 'Synthetic aspirin report',
  timestamp: Date.UTC(2026, 0, 15),
  sourceType: 'research',
  articles,
  input: {
    researchTopic: 'Synthetic aspirin report',
    dateRange: 'any',
    articleTypes: [],
    synthesisFocus: 'overview',
    maxArticlesToScan: 20,
    topNToSynthesize: 5,
  },
  report: {
    generatedQueries: [{ query: LONG_QUERY, explanation: 'Combines both concepts.' }],
    rankedArticles: articles,
    synthesis: SYNTHESIS,
    aiGeneratedInsights: [
      {
        question: 'Which harms were reported?',
        answer: 'Both synthetic trials list major bleeding.',
        supportingArticles: ['39000011', '39000012'],
      },
    ],
    overallKeywords: [
      { keyword: 'aspirin', frequency: 2 },
      { keyword: 'placebo-controlled study', frequency: 1 },
    ],
    sources: [{ title: 'Synthetic source', uri: 'https://example.org/synthetic-source' }],
    corpusClass: 'retrieved',
    retrievalOutcome: 'ok',
    groundedSynthesis: {
      mode: 'extractive-template',
      trustLevel: 'corpus-supported',
      claims: [
        {
          text: 'Low-dose aspirin was compared with placebo.',
          pmids: ['39000011', '39000012'],
          validationState: 'claim-supported',
        },
      ],
    },
  },
};
