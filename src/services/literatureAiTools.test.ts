import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Settings } from '../types';
import { generateJournalProfileAnalysis } from './literatureAiTools';

const hoisted = vi.hoisted(() => ({
  shouldUseHeuristic: vi.fn(),
  generateJson: vi.fn(),
  getPreamble: vi.fn(() => 'preamble'),
}));

vi.mock('./researchOrchestratorAdapter', () => ({
  shouldUseHeuristic: hoisted.shouldUseHeuristic,
}));

vi.mock('./aiJson', () => ({
  generateJson: hoisted.generateJson,
  getPreamble: hoisted.getPreamble,
}));

const mockAiSettings = {
  provider: 'gemini',
  model: 'gemini-2.5-flash',
} as Settings['ai'];

describe('literatureAiTools.generateJournalProfileAnalysis (#584)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoisted.shouldUseHeuristic.mockResolvedValue(false);
    hoisted.generateJson.mockResolvedValue({
      name: 'Journal X',
      issn: '1234-5678',
      description: 'Desc',
      oaPolicy: 'Unknown',
      focusAreas: ['oncology'],
    });
  });

  it('computes free-in-PMC share only on unfiltered article sets and suppresses circular rates', async () => {
    const mixed = [
      { pmid: '1', title: 'A', isOpenAccess: true },
      { pmid: '2', title: 'B', isOpenAccess: false },
    ];
    const unfiltered = await generateJournalProfileAnalysis(
      'Journal X',
      mockAiSettings,
      undefined,
      mixed,
    );
    expect(unfiltered.metrics?.openAccessRate).toBe(50);
    expect(unfiltered.metrics?.analyzedArticleCount).toBe(2);

    const filtered = await generateJournalProfileAnalysis('Journal X', mockAiSettings, undefined, {
      articles: [{ pmid: '1', title: 'A', isOpenAccess: true }],
      articlesFilteredToFreeFullText: true,
    });
    expect(filtered.metrics?.openAccessRate).toBeNull();
    expect(filtered.metrics?.analyzedArticleCount).toBe(1);

    const empty = await generateJournalProfileAnalysis('Journal X', mockAiSettings);
    expect(empty.metrics?.openAccessRate).toBeNull();
    expect(empty.metrics?.analyzedArticleCount).toBeNull();
  });

  it('forwards articlesFilteredToFreeFullText to heuristic mode without guessing OA policy', async () => {
    hoisted.shouldUseHeuristic.mockResolvedValue(true);
    const profile = await generateJournalProfileAnalysis(
      'Open Future Review',
      mockAiSettings,
      undefined,
      {
        articles: [{ pmid: '1', title: 'Trial', isOpenAccess: true }],
        articlesFilteredToFreeFullText: true,
      },
    );
    expect(profile.oaPolicy).toBe('Unknown');
    expect(profile.metrics?.openAccessRate).toBeNull();
    expect(hoisted.generateJson).not.toHaveBeenCalled();
  });
});
