import { describe, expect, it } from 'vitest';
import type { ReportGenerationProvenance } from '../types';
import { cleanProvenance } from './reportProvenance';

const FULL: ReportGenerationProvenance = {
  appVersion: '1.0.0',
  buildCommitSha: 'abc',
  dexieSchemaVersion: 7,
  swCacheVersion: 'v1',
  generatedAt: 1,
  providerId: 'openrouter',
  model: 'a/one',
  answeredBy: ['a/one'],
  costUsd: 0.01,
  openRouterPrivacy: { dataCollection: 'deny', zdr: true },
};

describe('cleanProvenance', () => {
  it('leaves valid details as they are', () => {
    expect(cleanProvenance(FULL)).toEqual(FULL);
  });

  it.each([
    [{ answeredBy: 'a/one' }, 'answeredBy'],
    [{ answeredBy: [1, null] }, 'answeredBy'],
    [{ costUsd: null }, 'costUsd'],
    [{ costUsd: '0.01' }, 'costUsd'],
    [{ costUsd: -1 }, 'costUsd'],
    [{ costUsd: Infinity }, 'costUsd'],
    [{ openRouterPrivacy: 'deny' }, 'openRouterPrivacy'],
    [{ openRouterPrivacy: { dataCollection: 'maybe', zdr: true } }, 'openRouterPrivacy'],
    [{ model: 5 }, 'model'],
    [{ providerId: {} }, 'providerId'],
  ])('drops only the unusable detail of %j', (damaged, field) => {
    const { [field]: _dropped, ...rest } = FULL as unknown as Record<string, unknown>;
    expect(cleanProvenance({ ...FULL, ...damaged })).toEqual(rest);
  });

  it('keeps the name of a provider this version does not know', () => {
    expect(cleanProvenance({ ...FULL, providerId: 'future-ai' })?.providerId).toBe('future-ai');
  });

  it.each([undefined, null, 'text', []])('has nothing to say about %j', (value) => {
    expect(cleanProvenance(value)).toBeUndefined();
  });
});
