import { describe, it, expect } from 'vitest';
import {
  relevanceBand,
  RELEVANCE_BAND_THRESHOLDS,
  formatRelativeRelevanceScore,
  relevanceBandChrome,
} from './relevanceScore';

describe('relevanceBand', () => {
  it('treats scores as 0–100 integers, not 0–1 fractions', () => {
    expect(relevanceBand(90)).toBe('high');
    expect(relevanceBand(80)).toBe('medium');
    expect(relevanceBand(60)).toBe('possible');
    expect(relevanceBand(20)).toBe('low');
    // A 0–1 fraction of 0.9 must not be misread as "highly relevant".
    expect(relevanceBand(0.9)).toBe('low');
  });

  it('uses the shared thresholds', () => {
    expect(relevanceBand(RELEVANCE_BAND_THRESHOLDS.high)).toBe('high');
    expect(relevanceBand(RELEVANCE_BAND_THRESHOLDS.medium)).toBe('medium');
    expect(relevanceBand(RELEVANCE_BAND_THRESHOLDS.possible)).toBe('possible');
    expect(relevanceBand(RELEVANCE_BAND_THRESHOLDS.possible - 1)).toBe('low');
  });
});

describe('formatRelativeRelevanceScore', () => {
  it('does not overclaim a calibrated /100 probability', () => {
    expect(formatRelativeRelevanceScore(92)).toBe('relative score 92 (this result set)');
    expect(formatRelativeRelevanceScore(92)).not.toContain('/100');
  });
});

describe('relevanceBandChrome', () => {
  it('aligns the score ring with KB bands (80 is medium, not green/high)', () => {
    expect(relevanceBand(80)).toBe('medium');
    expect(relevanceBandChrome(80).ringColor).not.toBe('var(--color-success)');
    expect(relevanceBandChrome(90).ringColor).toBe('var(--color-success)');
    expect(relevanceBandChrome(80).ringColor).toBe('var(--color-info)');
  });

  it.each([
    [90, 'success'],
    [80, 'info'],
    [60, 'warning'],
    [20, 'danger'],
  ])('uses the same token for text and ring at %i', (score, token) => {
    expect(relevanceBandChrome(score)).toEqual({
      textClass: `text-${token}`,
      ringColor: `var(--color-${token})`,
    });
  });
});
