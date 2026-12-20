import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assertFactsAppVersion,
  assertGeminiAdapter,
  assertReadmeVersionBadge,
  assertReleaseVersionConstants,
} from '../../scripts/lib/docsDriftFacts.mjs';

const ROOT = process.cwd();
const PACKAGE_VERSION = (
  JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }
).version;

describe('docs-drift version inventory guards (#411)', () => {
  it('fails against the standalone tracked stale README badge fixture', () => {
    const staleFixture = readFileSync(
      join(ROOT, 'src/test/fixtures/stale-readme-version-badge.md'),
      'utf8',
    );
    const errors: string[] = [];

    assertReadmeVersionBadge(staleFixture, PACKAGE_VERSION, errors);

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(`badge/Version-${PACKAGE_VERSION}`);
  });

  it('rejects prefix-colliding README version badges such as 0.4.70 for 0.4.7', () => {
    const errors: string[] = [];

    assertReadmeVersionBadge(
      '![Version](https://img.shields.io/badge/Version-0.4.70-blue?style=flat-square)',
      '0.4.7',
      errors,
    );

    expect(errors).toHaveLength(1);
  });

  it('passes for the live README.md version badge', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    const errors: string[] = [];

    assertReadmeVersionBadge(readme, PACKAGE_VERSION, errors);

    expect(errors).toEqual([]);
  });

  it('requires canonical release.packageVersion without allowing legacy appVersion bypass', () => {
    const missingCanonical: string[] = [];
    assertFactsAppVersion({ appVersion: '0.4.7' }, '0.4.7', missingCanonical);
    expect(missingCanonical).toHaveLength(1);

    const mismatchedCanonical: string[] = [];
    assertFactsAppVersion({ release: { packageVersion: '0.4.3' } }, '0.4.7', mismatchedCanonical);
    expect(mismatchedCanonical).toHaveLength(1);

    const aligned: string[] = [];
    assertFactsAppVersion({ release: { packageVersion: '0.4.7' } }, '0.4.7', aligned);
    expect(aligned).toEqual([]);
  });

  it('detects SW_CACHE_VERSION and DEXIE_SCHEMA_VERSION drift across all sources', () => {
    const alignedCtx = {
      appConstants:
        "export const DEXIE_SCHEMA_VERSION = 7;\nexport const SW_CACHE_VERSION = 'v2';\n",
      swSource: "const CACHE_VERSION = 'v2';\n",
      dbSource: 'db.version(6);\ndb.version(7);\n',
      facts: { release: { swCacheVersion: 'v2', dexieSchemaVersion: 7 } },
    };

    const okErrors: string[] = [];
    assertReleaseVersionConstants(alignedCtx, okErrors);
    expect(okErrors).toEqual([]);

    const driftCases = [
      {
        label: 'stale SW_CACHE_VERSION in appVersionConstants',
        ctx: {
          ...alignedCtx,
          appConstants:
            "export const DEXIE_SCHEMA_VERSION = 7;\nexport const SW_CACHE_VERSION = 'v1';\n",
        },
      },
      {
        label: 'stale CACHE_VERSION in public/sw.js',
        ctx: { ...alignedCtx, swSource: "const CACHE_VERSION = 'v3';\n" },
      },
      {
        label: 'stale release.swCacheVersion in project-facts.json',
        ctx: { ...alignedCtx, facts: { release: { swCacheVersion: 'v1', dexieSchemaVersion: 7 } } },
      },
      {
        label: 'stale DEXIE_SCHEMA_VERSION in appVersionConstants',
        ctx: {
          ...alignedCtx,
          appConstants:
            "export const DEXIE_SCHEMA_VERSION = 6;\nexport const SW_CACHE_VERSION = 'v2';\n",
        },
      },
      {
        label: 'newer db.version in databaseService.ts',
        ctx: { ...alignedCtx, dbSource: 'db.version(7);\ndb.version(8);\n' },
      },
      {
        label: 'stale release.dexieSchemaVersion in project-facts.json',
        ctx: { ...alignedCtx, facts: { release: { swCacheVersion: 'v2', dexieSchemaVersion: 6 } } },
      },
    ];

    for (const { label, ctx } of driftCases) {
      const errors: string[] = [];
      assertReleaseVersionConstants(ctx, errors);
      expect(errors, label).toHaveLength(1);
    }
  });

  it('validates the thin GEMINI.md adapter and rejects missing or oversized adapters', () => {
    const liveGemini = readFileSync(join(ROOT, 'GEMINI.md'), 'utf8');
    const okErrors: string[] = [];
    assertGeminiAdapter(liveGemini, okErrors);
    expect(okErrors).toEqual([]);

    const missingErrors: string[] = [];
    assertGeminiAdapter(null, missingErrors);
    expect(missingErrors).toHaveLength(1);

    const driftErrors: string[] = [];
    assertGeminiAdapter('# GEMINI\nNo canonical pointers here.\n', driftErrors);
    expect(driftErrors).toHaveLength(2);

    const oversizedErrors: string[] = [];
    assertGeminiAdapter(`AGENTS.md docs/pr-merge-gate.md ${'x'.repeat(2500)}`, oversizedErrors);
    expect(oversizedErrors).toHaveLength(1);
  });
});
