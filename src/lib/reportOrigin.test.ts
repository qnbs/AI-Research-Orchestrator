import { describe, expect, it } from 'vitest';
import type { KnowledgeBaseEntry, ReportGenerationProvenance } from '../types';
import { aggregateArticle } from './aggregateArticle';
import { describeReportOrigin } from './reportOrigin';

const provenance = (fields: Partial<ReportGenerationProvenance>) =>
  ({ providerId: 'openrouter', model: 'openrouter/free', ...fields }) as ReportGenerationProvenance;

describe('describeReportOrigin', () => {
  it('names the models that answered, not the requested one', () => {
    expect(
      describeReportOrigin(
        provenance({
          answeredBy: ['a/one:free', 'b/two:free'],
          openRouterPrivacy: { dataCollection: 'deny', zdr: true },
          costUsd: 0,
        }),
      ),
    ).toBe(
      'OpenRouter; answered by: a/one:free, b/two:free; privacy: only providers that do not collect prompts; only providers without storage; reported cost: $0',
    );
  });

  it('says so when only the request is known or collection was allowed', () => {
    const openRouterPrivacy = { dataCollection: 'allow', zdr: false } as const;
    expect(describeReportOrigin(provenance({ openRouterPrivacy, costUsd: 0.01234 }))).toBe(
      'OpenRouter; requested model: openrouter/free; privacy: providers were allowed to collect prompts; reported cost: $0.0123',
    );
  });

  it('names the requested model when the name of the answering one is empty', () => {
    const origin = describeReportOrigin(provenance({ answeredBy: [''], model: 'a/one' }));
    expect(origin).toContain('requested model: a/one');
    expect(origin).not.toContain('answered by');
  });

  it('survives damaged details and never names a wrong provider', () => {
    const damaged = { providerId: 'future-ai', answeredBy: 'x/y', costUsd: null };
    expect(describeReportOrigin(provenance(damaged as never))).toBe(
      'future-ai; requested model: openrouter/free',
    );
    expect(describeReportOrigin(provenance({ costUsd: '1' } as never))).not.toContain('cost');
  });

  it('names local heuristics and stays silent for old reports', () => {
    expect(describeReportOrigin(provenance({ providerId: 'heuristic' }))).toContain('no AI model');
    expect(describeReportOrigin(undefined)).toBeUndefined();
  });
});

describe('aggregateArticle', () => {
  it('takes the origin of the report along into the library', () => {
    const entry = {
      id: 'e1',
      title: 'Statins',
      sourceType: 'research',
      report: { generationProvenance: provenance({ answeredBy: ['a/one:free'] }) },
    } as KnowledgeBaseEntry;
    expect(aggregateArticle({ pmid: '1' } as never, entry)).toMatchObject({
      sourceId: 'e1',
      sourceTitle: 'Statins',
      generatedBy: 'OpenRouter; answered by: a/one:free',
    });
  });
});
