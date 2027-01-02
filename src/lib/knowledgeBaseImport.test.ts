import { describe, expect, it } from 'vitest';
import type { ResearchEntry } from '../types';
import {
  KNOWLEDGE_BASE_IMPORT_ENVELOPE_VERSION,
  parseAndSanitizeKnowledgeBaseImport,
  sanitizeKnowledgeBaseEntryForImport,
} from './knowledgeBaseImport';
import { getVisibleEntryArticles } from './knowledgeBaseVisibility';

const baseResearchEntry = (): ResearchEntry => ({
  id: 'r1',
  timestamp: 1,
  title: 'Forged import',
  sourceType: 'research',
  articles: [
    {
      pmid: '100',
      title: 'Real article on aspirin prevention',
      authors: 'Smith J',
      journal: 'Demo',
      pubYear: '2024',
      summary: 'Aspirin reduces cardiovascular events in prevention trials.',
      relevanceScore: 80,
      relevanceExplanation: '',
      keywords: [],
      isOpenAccess: false,
    },
  ],
  input: {
    researchTopic: 'aspirin',
    dateRange: 'any',
    articleTypes: [],
    synthesisFocus: 'overview',
    maxArticlesToScan: 10,
    topNToSynthesize: 5,
  },
  report: {
    generatedQueries: [],
    rankedArticles: [
      {
        pmid: '100',
        title: 'Real article on aspirin prevention',
        authors: 'Smith J',
        journal: 'Demo',
        pubYear: '2024',
        summary: 'Aspirin reduces cardiovascular events in prevention trials.',
        relevanceScore: 80,
        relevanceExplanation: '',
        keywords: [],
        isOpenAccess: false,
      },
    ],
    synthesis: 'Aspirin helps prevention (PMID: 100).',
    aiGeneratedInsights: [],
    overallKeywords: [],
    groundedSynthesis: {
      mode: 'narrative-extracted',
      trustLevel: 'corpus-supported',
      claims: [
        {
          text: 'Aspirin helps prevention',
          pmids: ['100'],
          validationState: 'claim-supported',
        },
      ],
    },
  },
});

describe('sanitizeKnowledgeBaseEntryForImport', () => {
  it('keeps a report whose origin details are damaged, without those details', () => {
    const entry = baseResearchEntry();
    entry.report.generationProvenance = {
      appVersion: '1.0.0',
      providerId: 'openrouter',
      answeredBy: 'a/one',
      costUsd: null,
    } as never;
    const { entry: imported } = sanitizeKnowledgeBaseEntryForImport(entry);
    if (imported.sourceType !== 'research') throw new Error('unexpected entry');
    expect(imported.report.synthesis).toContain('Aspirin');
    expect(imported.report.generationProvenance).toEqual({
      appVersion: '1.0.0',
      providerId: 'openrouter',
    });
  });

  it('downgrades forged corpus-supported trust to narrative-draft', () => {
    const { entry, stats } = sanitizeKnowledgeBaseEntryForImport(baseResearchEntry());
    expect(entry.sourceType).toBe('research');
    if (entry.sourceType === 'research') {
      expect(entry.report.groundedSynthesis?.trustLevel).toBe('narrative-draft');
      expect(entry.report.groundedSynthesis?.validatedAt).toBeTypeOf('number');
    }
    expect(stats.trustDowngraded).toBe(true);
  });

  it('strips invalid claim PMIDs during import sanitization', () => {
    const entry = baseResearchEntry();
    entry.report.groundedSynthesis!.claims.push({
      text: 'Fake claim',
      pmids: ['999'],
    });
    const { entry: sanitized } = sanitizeKnowledgeBaseEntryForImport(entry);
    if (sanitized.sourceType === 'research') {
      const pmids = sanitized.report.groundedSynthesis?.claims.flatMap((c) => c.pmids) ?? [];
      expect(pmids).not.toContain('999');
    }
  });
});

describe('parseAndSanitizeKnowledgeBaseImport', () => {
  it('accepts versioned envelope and downgrades trust', () => {
    const entry = baseResearchEntry();
    const raw = {
      meta: {
        importEnvelopeVersion: KNOWLEDGE_BASE_IMPORT_ENVELOPE_VERSION,
        type: 'history',
        count: 1,
      },
      data: [entry],
    };
    const { accepted, quarantine } = parseAndSanitizeKnowledgeBaseImport(raw);
    expect(accepted.length).toBe(1);
    expect(quarantine.trustDowngradedCount).toBe(1);
    if (accepted[0].sourceType === 'research') {
      expect(accepted[0].report.groundedSynthesis?.trustLevel).toBe('narrative-draft');
    }
  });

  it('rejects knowledge-base-articles export shape', () => {
    const raw = {
      meta: { type: 'knowledge-base-articles', count: 1 },
      data: [{ pmid: '1', title: 'x' }],
    };
    const { accepted, quarantine } = parseAndSanitizeKnowledgeBaseImport(raw);
    expect(accepted).toHaveLength(0);
    expect(quarantine.rejected[0]?.reason).toContain('wrong_export_type');
  });

  it('accepts legacy raw arrays with sanitization', () => {
    const { accepted, quarantine } = parseAndSanitizeKnowledgeBaseImport([baseResearchEntry()]);
    expect(accepted.length).toBe(1);
    expect(quarantine.legacyEnvelope).toBe(true);
  });

  it('canonicalizes hiddenArticleKeys and preserves library tags separately from report.rankedArticles on import', () => {
    const entry = baseResearchEntry();
    const originalRanked = structuredClone(entry.report.rankedArticles);
    entry.articles = [{ ...entry.articles[0], customTags: ['user-tag', '  '] }];
    entry.hiddenArticleKeys = ['pmid:100', '100'];
    const { accepted } = parseAndSanitizeKnowledgeBaseImport({
      meta: {
        importEnvelopeVersion: KNOWLEDGE_BASE_IMPORT_ENVELOPE_VERSION,
        type: 'history',
        count: 1,
      },
      data: [entry],
    });
    expect(accepted).toHaveLength(1);
    expect(accepted[0].hiddenArticleKeys).toEqual(['100']);
    expect(getVisibleEntryArticles(accepted[0])).toEqual([]);
    expect(accepted[0].articles[0].customTags).toEqual(['user-tag']);
    if (accepted[0].sourceType === 'research') {
      expect(accepted[0].report.rankedArticles).toEqual(originalRanked);
    }
  });

  it('strips empty hiddenArticleKeys and normalizes non-research entries on import', () => {
    const researchWithEmpty = baseResearchEntry();
    researchWithEmpty.hiddenArticleKeys = [];
    const journalEntry = {
      id: 'j1',
      timestamp: 2,
      title: 'Journal',
      sourceType: 'journal' as const,
      articles: [],
      hiddenArticleKeys: ['100', '100'],
      journalProfile: {
        name: 'Journal',
        issn: '1234-5678',
        description: '',
        oaPolicy: 'Unknown',
        focusAreas: [],
      },
    };
    const { accepted } = parseAndSanitizeKnowledgeBaseImport([researchWithEmpty, journalEntry]);
    expect(accepted).toHaveLength(2);
    expect('hiddenArticleKeys' in accepted[0]).toBe(false);
    expect(accepted[1].hiddenArticleKeys).toEqual(['100']);
  });

  it('rejects entries with malformed hiddenArticleKeys', () => {
    const badType = {
      ...baseResearchEntry(),
      hiddenArticleKeys: [123],
    };
    const emptyString = {
      ...baseResearchEntry(),
      hiddenArticleKeys: [''],
    };
    const { accepted, quarantine } = parseAndSanitizeKnowledgeBaseImport([badType, emptyString]);
    expect(accepted).toHaveLength(0);
    expect(quarantine.rejectedCount).toBe(2);
  });

  it('rejects invalid entry shapes in batch', () => {
    const { accepted, quarantine } = parseAndSanitizeKnowledgeBaseImport([
      { id: 'bad', title: 'x' },
    ]);
    expect(accepted).toHaveLength(0);
    expect(quarantine.rejectedCount).toBe(1);
  });
});
