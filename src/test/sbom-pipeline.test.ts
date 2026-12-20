import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildCycloneDxBom,
  buildLockfileDependencyGraph,
  buildNpmPurl,
  formatSha256Checksums,
  integrityToCdxHashes,
  parsePnpmPackageKey,
  sha256Hex,
  toCycloneDxLicenses,
} from '../../scripts/lib/sbomCore.mjs';
import {
  classifyPublicAsset,
  hashDirectoryFiles,
  listFilesSorted,
} from '../../scripts/lib/sbomFs.mjs';
import {
  validateAssetRegister,
  validateChecksumsManifest,
  validateCycloneDxBom,
} from '../../scripts/lib/sbomValidator.mjs';

const ROOT = process.cwd();
const VALID_SHA256 = sha256Hex('deterministic-seed');
const VALID_GIT_SHA = 'a'.repeat(40);
const VALID_POLICIES = [
  {
    id: 'typography-system-stacks',
    category: 'fonts',
    status: 'first-party-system-stacks',
    notes: 'Native OS font stacks only.',
  },
];

function makeNpmComponent(name: string, version: string, scope = 'required') {
  const purl = buildNpmPurl(name, version);
  return {
    type: 'library',
    'bom-ref': purl,
    name,
    version,
    scope,
    purl,
    hashes: [{ alg: 'SHA-256', content: sha256Hex(`${name}@${version}`) }],
    licenses: toCycloneDxLicenses('Apache-2.0'),
  };
}

function makeValidBom(
  scope: 'runtime' | 'development' | 'distributed' = 'runtime',
  reverseOrder = false,
) {
  const rootRef = `pkg:npm/ai-research-orchestrator@0.4.7?scope=${scope}`;
  if (scope === 'distributed') {
    const fileA = {
      type: 'file',
      'bom-ref': 'file:dist/index.html',
      name: 'dist/index.html',
      scope: 'required',
      hashes: [{ alg: 'SHA-256', content: VALID_SHA256 }],
    };
    const fileB = {
      type: 'file',
      'bom-ref': 'file:dist/404.html',
      name: 'dist/404.html',
      scope: 'required',
      hashes: [{ alg: 'SHA-256', content: VALID_SHA256 }],
    };
    const components = reverseOrder ? [fileA, fileB] : [fileB, fileA];
    return buildCycloneDxBom({
      scope,
      appName: 'ai-research-orchestrator',
      appVersion: '0.4.7',
      appLicense: 'Apache-2.0',
      gitSha: VALID_GIT_SHA,
      lockfileSha256: VALID_SHA256,
      components,
      dependencies: [{ ref: rootRef, dependsOn: components.map((c) => c['bom-ref']) }],
    });
  }

  const compA = makeNpmComponent('@google/genai', '2.32.0');
  const compB = makeNpmComponent('dexie', '4.4.6');
  const components = reverseOrder ? [compB, compA] : [compA, compB];
  const deps = reverseOrder
    ? [
        { ref: compB['bom-ref'], dependsOn: [] },
        { ref: compA['bom-ref'], dependsOn: [compB['bom-ref']] },
        { ref: rootRef, dependsOn: [compB['bom-ref'], compA['bom-ref']] },
      ]
    : [
        { ref: rootRef, dependsOn: [compA['bom-ref'], compB['bom-ref']] },
        { ref: compA['bom-ref'], dependsOn: [compB['bom-ref']] },
        { ref: compB['bom-ref'], dependsOn: [] },
      ];

  return buildCycloneDxBom({
    scope,
    appName: 'ai-research-orchestrator',
    appVersion: '0.4.7',
    appLicense: 'Apache-2.0',
    gitSha: VALID_GIT_SHA,
    lockfileSha256: VALID_SHA256,
    components,
    dependencies: deps,
  });
}

describe('CycloneDX 1.5 SBOM & supply-chain pipeline (#496)', () => {
  it('verifies live docs/supply-chain/asset-register.json matches every tracked public/ file', () => {
    const register = JSON.parse(
      readFileSync(join(ROOT, 'docs/supply-chain/asset-register.json'), 'utf8'),
    ) as Record<string, unknown>;
    const publicHashes = hashDirectoryFiles(join(ROOT, 'public'), 'public');

    expect(validateAssetRegister(register, publicHashes)).toEqual([]);
  });

  it('produces byte-for-byte deterministic CycloneDX 1.5 SBOMs across reversed multi-component inputs', async () => {
    expect(parsePnpmPackageKey('@reduxjs/toolkit@2.16.0(react@19.3.1)')).toEqual({
      name: '@reduxjs/toolkit',
      version: '2.16.0',
    });
    expect(buildNpmPurl('@google/genai', '2.32.0')).toBe('pkg:npm/%40google/genai@2.32.0');
    expect(integrityToCdxHashes('sha512-AAAA')).toEqual([{ alg: 'SHA-512', content: '000000' }]);

    const bomForward = makeValidBom('runtime', false);
    const bomReversed = makeValidBom('runtime', true);
    expect(JSON.stringify(bomForward)).toBe(JSON.stringify(bomReversed));
    expect(await validateCycloneDxBom(bomForward, 'runtime')).toEqual([]);
  });

  it('preserves NOASSERTION, NONE, SPDX expressions, and non-SPDX license strings without fabricating claims', () => {
    expect(toCycloneDxLicenses('MIT')).toEqual([{ license: { id: 'MIT' } }]);
    expect(toCycloneDxLicenses('(MPL-2.0 OR Apache-2.0)')).toEqual([
      { expression: '(MPL-2.0 OR Apache-2.0)' },
    ]);
    expect(toCycloneDxLicenses('NOASSERTION')).toEqual([{ license: { name: 'NOASSERTION' } }]);
    expect(toCycloneDxLicenses('NONE')).toEqual([{ license: { name: 'NONE' } }]);
    expect(toCycloneDxLicenses('UNKNOWN')).toEqual([{ license: { name: 'NOASSERTION' } }]);
    expect(toCycloneDxLicenses('UNLICENSED')).toEqual([{ license: { name: 'UNLICENSED' } }]);
    expect(toCycloneDxLicenses('SEE LICENSE IN LICENSE')).toEqual([
      { license: { name: 'SEE LICENSE IN LICENSE' } },
    ]);
    expect(classifyPublicAsset('public/unclassified-drop.bin')).toMatchObject({
      provenance: 'unknown',
      license: 'NOASSERTION',
    });
  });

  it('builds package-to-package dependency edges from pnpm lockfile snapshots', () => {
    const purlA = buildNpmPurl('pkg-a', '1.0.0');
    const purlB = buildNpmPurl('pkg-b', '2.0.0');
    const graph = buildLockfileDependencyGraph(
      {
        importers: { '.': { dependencies: { 'pkg-a': { version: '1.0.0' } } } },
        snapshots: { 'pkg-a@1.0.0': { dependencies: { 'pkg-b': '2.0.0' } }, 'pkg-b@2.0.0': {} },
      },
      {
        rootRef: 'pkg:npm/app@1.0.0?scope=runtime',
        includedPurls: new Set([purlA, purlB]),
        includeDev: false,
      },
    );
    expect(graph).toEqual([
      { ref: 'pkg:npm/app@1.0.0?scope=runtime', dependsOn: [purlA] },
      { ref: purlA, dependsOn: [purlB] },
      { ref: purlB, dependsOn: [] },
    ]);
  });

  it.each([
    ['wrong bomFormat', (b: Record<string, unknown>) => ({ ...b, bomFormat: 'SPDX' })],
    ['wrong specVersion', (b: Record<string, unknown>) => ({ ...b, specVersion: '1.4' })],
    [
      'invalid CycloneDX component type',
      (b: Record<string, unknown>) => ({
        ...b,
        components: [{ type: 'not-a-cdx-type', 'bom-ref': 'x', name: 'x' }],
      }),
    ],
    ['empty components', (b: Record<string, unknown>) => ({ ...b, components: [] })],
    [
      'placeholder git SHA',
      (b: Record<string, unknown>) => ({
        ...b,
        metadata: {
          ...(b.metadata as Record<string, unknown>),
          properties: [
            { name: 'aro:scope', value: 'runtime' },
            { name: 'aro:gitSha', value: 'unknown' },
            { name: 'aro:lockfileSha256', value: VALID_SHA256 },
          ],
        },
      }),
    ],
    [
      'wrong hash algorithm length',
      (b: Record<string, unknown>) => ({
        ...b,
        components: [
          {
            ...makeNpmComponent('bad', '1.0.0'),
            hashes: [{ alg: 'MD5', content: '0'.repeat(32) }],
          },
        ],
      }),
    ],
    [
      'dangling dependency ref',
      (b: Record<string, unknown>) => ({
        ...b,
        dependencies: [{ ref: 'pkg:npm/ghost@1.0.0', dependsOn: ['pkg:npm/also-ghost@1.0.0'] }],
      }),
    ],
  ])(
    'fails closed on %s via CycloneDX 1.5 schema + invariant validation',
    async (_label, mutate) => {
      const mutated = mutate(makeValidBom('runtime'));
      expect((await validateCycloneDxBom(mutated, 'runtime')).length).toBeGreaterThan(0);
    },
  );

  it('rejects falsy/non-object BOMs, lockfile SHA drift, and distributed file drift', async () => {
    expect((await validateCycloneDxBom(null, 'runtime')).length).toBeGreaterThan(0);
    expect((await validateCycloneDxBom(false, 'runtime')).length).toBeGreaterThan(0);

    const runtimeBom = makeValidBom('runtime');
    expect(
      (
        await validateCycloneDxBom(runtimeBom, 'runtime', {
          expectedLockfileSha256: sha256Hex('different-lockfile'),
        })
      ).length,
    ).toBeGreaterThan(0);

    const distBom = makeValidBom('distributed');
    expect(
      await validateCycloneDxBom(distBom, 'distributed', {
        expectedLockfileSha256: VALID_SHA256,
        expectedDistHashes: { 'dist/404.html': VALID_SHA256, 'dist/index.html': VALID_SHA256 },
      }),
    ).toEqual([]);
    expect(
      (
        await validateCycloneDxBom(distBom, 'distributed', {
          expectedDistHashes: {
            'dist/404.html': VALID_SHA256,
            'dist/index.html': sha256Hex('tampered'),
          },
        })
      ).length,
    ).toBeGreaterThan(0);
  });

  it.each([
    ['Linux /home path', '/home/alice/secret/project'],
    ['Linux /tmp path', '/tmp/runner-work/build'],
    ['Linux /mnt path', '/mnt/c/workspace'],
    ['Windows C:\\Users path', 'C:\\Users\\alice\\project'],
    ['Gemini API key', `AIza${'A'.repeat(35)}`],
    ['OpenAI API key', `sk-proj-${'B'.repeat(24)}`],
    ['Anthropic API key', `sk-ant-${'C'.repeat(24)}`],
    ['GitHub token', `ghp_${'D'.repeat(32)}`],
  ])('rejects leaked %s in SBOMs and checksum manifests', async (_label, secretValue) => {
    const leakyBom = makeValidBom('runtime');
    leakyBom.components[0].description = secretValue;
    const bomErrors = await validateCycloneDxBom(leakyBom, 'runtime');
    expect(bomErrors.some((e) => e.includes('forbidden'))).toBe(true);

    const leakyManifest = `${VALID_SHA256}  ${secretValue}\n`;
    const manifestErrors = validateChecksumsManifest(leakyManifest, {
      [secretValue]: VALID_SHA256,
    });
    expect(manifestErrors.some((e) => e.includes('forbidden'))).toBe(true);
  });

  it('sorts multi-entry checksum manifests canonically and rejects unsorted or duplicate entries', () => {
    const hashA = sha256Hex('file-a');
    const hashB = sha256Hex('file-b');
    const manifest = formatSha256Checksums([
      { path: 'dist/z.js', sha256: hashB },
      { path: 'dist/a.js', sha256: hashA },
    ]);
    expect(manifest).toBe(`${hashA}  dist/a.js\n${hashB}  dist/z.js\n`);
    expect(validateChecksumsManifest(manifest, { 'dist/a.js': hashA, 'dist/z.js': hashB })).toEqual(
      [],
    );

    const unsorted = `${hashB}  dist/z.js\n${hashA}  dist/a.js\n`;
    expect(
      validateChecksumsManifest(unsorted, { 'dist/a.js': hashA, 'dist/z.js': hashB }).some((e) =>
        e.includes('canonical lexical order'),
      ),
    ).toBe(true);

    const duplicate = `${hashA}  dist/a.js\n${hashA}  dist/a.js\n`;
    expect(
      validateChecksumsManifest(duplicate, { 'dist/a.js': hashA }).some((e) =>
        e.includes('duplicate'),
      ),
    ).toBe(true);
  });

  it('validates asset-register policies, prototype-safe stale detection, and CLI flag guards', () => {
    const validRegister = {
      schemaVersion: 1,
      nonFileAssetPolicies: VALID_POLICIES,
      assets: [
        {
          path: 'public/manifest.json',
          provenance: 'first-party-original',
          license: 'Apache-2.0',
          sha256: VALID_SHA256,
        },
      ],
    };
    expect(validateAssetRegister(validRegister, { 'public/manifest.json': VALID_SHA256 })).toEqual(
      [],
    );
    expect(
      validateAssetRegister(
        { ...validRegister, nonFileAssetPolicies: [] },
        { 'public/manifest.json': VALID_SHA256 },
      ).length,
    ).toBeGreaterThan(0);
    expect(
      validateAssetRegister(
        {
          ...validRegister,
          assets: [
            ...validRegister.assets,
            {
              path: 'toString',
              provenance: 'first-party-original',
              license: 'Apache-2.0',
              sha256: VALID_SHA256,
            },
          ],
        },
        { 'public/manifest.json': VALID_SHA256 },
      ).some((e) => e.includes('toString')),
    ).toBe(true);

    const tempDir = mkdtempSync(join(tmpdir(), 'aro-sbom-cli-'));
    try {
      mkdirSync(join(tempDir, 'a'), { recursive: true });
      writeFileSync(join(tempDir, 'a/b.txt'), 'b', 'utf8');
      writeFileSync(join(tempDir, 'a.txt'), 'a', 'utf8');
      expect(listFilesSorted(tempDir)).toEqual(['a.txt', 'a/b.txt']);

      writeFileSync(join(tempDir, 'sbom-runtime.cdx.json'), 'null\n', 'utf8');
      writeFileSync(join(tempDir, 'sbom-development.cdx.json'), 'null\n', 'utf8');
      writeFileSync(
        join(tempDir, 'checksums-sha256.txt'),
        `${VALID_SHA256}  pnpm-lock.yaml\n`,
        'utf8',
      );
      const validateScript = join(ROOT, 'scripts/validate-sbom.mjs');
      const generateScript = join(ROOT, 'scripts/generate-sbom.mjs');
      const failingInvocations = [
        [validateScript, '--require-dist'],
        [validateScript, '--dir'],
        [validateScript, '--dir', tempDir],
        [generateScript, '--out-dir', '--require-dist'],
      ];
      for (const args of failingInvocations) {
        expect(() => execFileSync(process.execPath, args, { cwd: ROOT, stdio: 'pipe' })).toThrow();
      }
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
