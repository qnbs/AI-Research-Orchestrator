import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildCycloneDxBom,
  buildLockfileDependencyGraph,
  buildNpmPurl,
  collectReachableRuntimePurls,
  formatSha256Checksums,
  indexLockfilePackages,
  integrityToCdxHashes,
  parsePnpmPackageKey,
  sha256Hex,
  toCycloneDxLicenses,
} from '../../scripts/lib/sbomCore.mjs';
import { parsePnpmLockfile } from '../../scripts/lib/pnpmLockfile.mjs';
import {
  classifyPublicAsset,
  hashDirectoryFiles,
  listFilesSorted,
  readPathFlag,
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
  it('names both icon licenses in the script and in the register it writes', () => {
    for (const file of ['scripts/generate-sbom.mjs', 'docs/supply-chain/asset-register.json']) {
      const text = readFileSync(file, 'utf8');
      expect(text).toContain('MIT-licensed Heroicons');
      expect(text).toContain('ISC-licensed Lucide');
    }
  });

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
    expect(classifyPublicAsset('public/icons/vendor-logo.svg')).toMatchObject({
      provenance: 'unknown',
      license: 'NOASSERTION',
    });
    expect(classifyPublicAsset('public/workbox-v7.4.1/vendor.txt')).toMatchObject({
      provenance: 'unknown',
      license: 'NOASSERTION',
    });
  });

  it('builds package-to-package dependency edges and runtime-only reachable purls from lockfile snapshots', () => {
    const purlA = buildNpmPurl('pkg-a', '1.0.0');
    const purlB = buildNpmPurl('pkg-b', '2.0.0');
    const purlAliasTarget = buildNpmPurl('@scope/real-pkg', '4.2.3');
    const purlDev = buildNpmPurl('dev-only', '3.0.0');
    const lockObj = {
      importers: {
        '.': {
          dependencies: { 'pkg-a': { version: '1.0.0' } },
          devDependencies: { 'dev-only': { version: '3.0.0' } },
        },
      },
      packages: {
        'pkg-a@1.0.0': {},
        'pkg-b@2.0.0': {},
        '@scope/real-pkg@4.2.3': {},
        'dev-only@3.0.0': {},
      },
      snapshots: {
        'pkg-a@1.0.0': {
          dependencies: {
            'pkg-b': '2.0.0',
            'real-pkg-alias': '@scope/real-pkg@4.2.3(pkg-b@2.0.0)',
          },
        },
        'pkg-b@2.0.0': {},
        '@scope/real-pkg@4.2.3(pkg-b@2.0.0)': {},
        'dev-only@3.0.0': {},
      },
    };
    const graph = buildLockfileDependencyGraph(lockObj, {
      rootRef: 'pkg:npm/app@1.0.0?scope=runtime',
      includedPurls: new Set([purlA, purlB, purlAliasTarget]),
      includeDev: false,
    });
    expect(graph).toEqual([
      { ref: purlAliasTarget, dependsOn: [] },
      { ref: 'pkg:npm/app@1.0.0?scope=runtime', dependsOn: [purlA] },
      { ref: purlA, dependsOn: [purlAliasTarget, purlB] },
      { ref: purlB, dependsOn: [] },
    ]);
    const reachable = collectReachableRuntimePurls(lockObj);
    expect(reachable.has(purlA)).toBe(true);
    expect(reachable.has(purlB)).toBe(true);
    expect(reachable.has(purlAliasTarget)).toBe(true);
    expect(reachable.has(purlDev)).toBe(false);
  });

  it('merges pnpm 12 manager and project lockfile documents without hiding toolchain dependencies from the development graph', () => {
    const lockObj = parsePnpmLockfile(`---
lockfileVersion: '9.0'
importers:
  .:
    configDependencies:
      config-tool:
        specifier: 1.0.0
        version: 1.0.0
    packageManagerDependencies:
      pnpm:
        specifier: 12.30.1
        version: 12.30.1
packages:
  config-tool@1.0.0: {}
  pnpm@12.30.1: {}
  '@pnpm/exe.linux-x64@12.30.1': {}
snapshots:
  config-tool@1.0.0: {}
  pnpm@12.30.1:
    optionalDependencies:
      '@pnpm/exe.linux-x64': 12.30.1
  '@pnpm/exe.linux-x64@12.30.1': {}
---
lockfileVersion: '9.0'
settings:
  autoInstallPeers: false
importers:
  .:
    dependencies:
      runtime-only:
        specifier: ^1.0.0
        version: 1.0.0
    devDependencies:
      dev-only:
        specifier: ^2.0.0
        version: 2.0.0
packages:
  runtime-only@1.0.0: {}
  dev-only@2.0.0: {}
snapshots:
  runtime-only@1.0.0: {}
  dev-only@2.0.0: {}
`);
    const indexed = indexLockfilePackages(lockObj);
    const includedPurls = new Set([...indexed.values()].map((pkg) => pkg.purl));
    const runtimePurl = buildNpmPurl('runtime-only', '1.0.0');
    const devPurl = buildNpmPurl('dev-only', '2.0.0');
    const configPurl = buildNpmPurl('config-tool', '1.0.0');
    const managerPurl = buildNpmPurl('pnpm', '12.30.1');
    const managerPlatformPurl = buildNpmPurl('@pnpm/exe.linux-x64', '12.30.1');

    expect(collectReachableRuntimePurls(lockObj)).toEqual(new Set([runtimePurl]));
    const graph = buildLockfileDependencyGraph(lockObj, {
      rootRef: 'pkg:npm/app@1.0.0?scope=development',
      includedPurls,
      includeDev: true,
    });
    expect(graph.find((entry) => entry.ref.endsWith('?scope=development'))?.dependsOn).toEqual(
      expect.arrayContaining([runtimePurl, devPurl, configPurl, managerPurl]),
    );
    expect(graph.find((entry) => entry.ref === managerPurl)?.dependsOn).toEqual([
      managerPlatformPurl,
    ]);
  });

  it('keeps pnpm 11 single-document lockfiles intact', () => {
    expect(
      parsePnpmLockfile(`lockfileVersion: '9.0'\nimporters: {}\npackages: {}\nsnapshots: {}\n`),
    ).toEqual({ lockfileVersion: '9.0', importers: {}, packages: {}, snapshots: {} });
  });

  it.each([
    ['wrong bomFormat', (b: Record<string, unknown>) => ({ ...b, bomFormat: 'SPDX' })],
    ['wrong specVersion', (b: Record<string, unknown>) => ({ ...b, specVersion: '1.4' })],
    [
      'invalid CycloneDX component type',
      (b: Record<string, unknown>) => ({
        ...b,
        components: [
          { ...(b.components as Record<string, unknown>[])[0], type: 'not-a-cdx-type' },
          ...(b.components as Record<string, unknown>[]).slice(1),
        ],
      }),
    ],
    [
      'duplicate bom-ref declaration',
      (b: Record<string, unknown>) => ({
        ...b,
        components: [
          ...(b.components as Record<string, unknown>[]),
          { ...(b.components as Record<string, unknown>[])[0], description: 'duplicate' },
        ],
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
      'dangling dependency ref',
      (b: Record<string, unknown>) => ({
        ...b,
        dependencies: [{ ref: 'pkg:npm/ghost@1.0.0', dependsOn: ['pkg:npm/also-ghost@1.0.0'] }],
      }),
    ],
    [
      'empty dependencies missing root and components',
      (b: Record<string, unknown>) => ({ ...b, dependencies: [] }),
    ],
  ])(
    'fails closed on %s via CycloneDX 1.5 schema + invariant validation',
    async (_label, mutate) => {
      const mutated = mutate(makeValidBom('runtime'));
      expect((await validateCycloneDxBom(mutated, 'runtime')).length).toBeGreaterThan(0);
    },
  );

  it.each([
    ['unsupported algorithm', { alg: 'MD5', content: '0'.repeat(32) }],
    ['wrong algorithm length', { alg: 'SHA-256', content: '0'.repeat(96) }],
  ])('rejects an otherwise valid BOM with a hash using %s', async (_label, hash) => {
    const bom = makeValidBom('runtime');
    expect(await validateCycloneDxBom(bom, 'runtime')).toEqual([]);

    const [component, ...otherComponents] = bom.components;
    const mutated = {
      ...bom,
      components: [{ ...component, hashes: [hash] }, ...otherComponents],
    };

    expect(await validateCycloneDxBom(mutated, 'runtime')).toEqual([
      `SBOM (runtime) component ${component.name} has invalid hash entry`,
    ]);
  });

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

    const dupNameDist = makeValidBom('distributed');
    dupNameDist.components.unshift({
      type: 'file',
      'bom-ref': 'file:dist/index.html#shadow',
      name: 'dist/index.html',
      scope: 'required',
      hashes: [{ alg: 'SHA-256', content: sha256Hex('shadow-tampered') }],
    });
    dupNameDist.dependencies[0].dependsOn.push('file:dist/index.html#shadow');
    const dupDistErrors = await validateCycloneDxBom(dupNameDist, 'distributed', {
      expectedDistHashes: { 'dist/404.html': VALID_SHA256, 'dist/index.html': VALID_SHA256 },
    });
    expect(dupDistErrors.some((e) => e.includes('duplicate file name'))).toBe(true);
  });

  it('fails closed specifically via CycloneDX 1.5 JSON Schema on invalid component type and handles null/non-array components without crashing', async () => {
    const badTypeBom = makeValidBom('runtime');
    badTypeBom.components[0] = { ...badTypeBom.components[0], type: 'not-a-cdx-type' };
    const schemaErrors = await validateCycloneDxBom(badTypeBom, 'runtime');
    expect(schemaErrors.some((e) => e.includes('schema error'))).toBe(true);

    const nullCompDist = makeValidBom('distributed');
    nullCompDist.components = [null as unknown as (typeof nullCompDist.components)[0]];
    const distErrors = await validateCycloneDxBom(nullCompDist, 'distributed', {
      expectedDistHashes: { 'dist/index.html': VALID_SHA256 },
    });
    expect(distErrors.length).toBeGreaterThan(0);

    const runtimeBom = makeValidBom('runtime');
    const missingPkgErrors = await validateCycloneDxBom(runtimeBom, 'runtime', {
      allowedLockfilePurls: new Set([
        buildNpmPurl('@google/genai', '2.32.0'),
        buildNpmPurl('dexie', '4.4.6'),
        buildNpmPurl('omitted-pkg', '1.0.0'),
      ]),
    });
    expect(missingPkgErrors.some((e) => e.includes('omits expected lockfile library'))).toBe(true);

    const unlinkedWorkboxBom = makeValidBom('runtime');
    unlinkedWorkboxBom.components.push({
      type: 'file',
      'bom-ref': 'file:public/workbox-v7.4.1/workbox-sw.js',
      name: 'public/workbox-v7.4.1/workbox-sw.js',
      scope: 'required',
      hashes: [{ alg: 'SHA-256', content: VALID_SHA256 }],
      licenses: toCycloneDxLicenses('MIT'),
    });
    const unlinkedErrors = await validateCycloneDxBom(unlinkedWorkboxBom, 'runtime');
    expect(unlinkedErrors.some((e) => e.includes('root dependency missing file ref'))).toBe(true);

    for (const scope of ['runtime', 'distributed'] as const) {
      const nonArrayComps = makeValidBom(scope) as Record<string, unknown>;
      nonArrayComps.components = {};
      (nonArrayComps.metadata as Record<string, unknown>).description = '/home/alice/leaked';
      const malformedErrors = await validateCycloneDxBom(nonArrayComps, scope);
      expect(malformedErrors.some((e) => e.includes('components list must not be empty'))).toBe(
        true,
      );
      expect(malformedErrors.some((e) => e.includes('forbidden'))).toBe(true);
    }
  });

  it.each([
    ['Linux /home path', '/home/alice/secret/project'],
    ['Linux /tmp path', '/tmp/runner-work/build'],
    ['Linux /mnt path', '/mnt/c/workspace'],
    ['Windows C:\\Users path', 'C:\\Users\\alice\\project'],
    ['Gemini API key', `AIza${'A'.repeat(35)}`],
    ['Gemini auth key', `AQ.${'A'.repeat(40)}`],
    ['OpenAI API key', `sk-proj-${'B'.repeat(24)}`],
    ['Anthropic API key', `sk-ant-${'C'.repeat(24)}`],
    ['GitHub classic token', `ghp_${'D'.repeat(32)}`],
    ['GitHub fine-grained PAT', `github_pat_${'E'.repeat(24)}`],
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

  it('validates asset-register policies and prototype-safe stale detection', () => {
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
  });

  it('traverses symlinked files and directories safely while rejecting falsy BOM CLI input', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'aro-sbom-cli-'));
    try {
      mkdirSync(join(tempDir, 'a'), { recursive: true });
      writeFileSync(join(tempDir, 'a/b.txt'), 'b', 'utf8');
      writeFileSync(join(tempDir, 'a.txt'), 'a', 'utf8');
      symlinkSync(join(tempDir, 'a.txt'), join(tempDir, 'a-link.txt'));
      symlinkSync(join(tempDir, 'does-not-exist.txt'), join(tempDir, 'broken-link.txt'));
      symlinkSync(join(tempDir, 'a'), join(tempDir, 'a-dir-link'));
      symlinkSync(tempDir, join(tempDir, 'a/cycle-link'));
      expect(listFilesSorted(tempDir)).toEqual([
        'a-dir-link/b.txt',
        'a-link.txt',
        'a.txt',
        'a/b.txt',
      ]);
      expect(readPathFlag(['--out-dir=--evidence'], '--out-dir')).toEqual({
        present: true,
        value: '--evidence',
        error: null,
      });
      expect(readPathFlag(['--dir', '--require-dist'], '--dir').error).toContain('--dir requires');
      expect(readPathFlag(['--dir='], '--dir').error).toContain('--dir requires');

      writeFileSync(join(tempDir, 'sbom-runtime.cdx.json'), 'null\n', 'utf8');
      writeFileSync(join(tempDir, 'sbom-development.cdx.json'), 'null\n', 'utf8');
      writeFileSync(
        join(tempDir, 'checksums-sha256.txt'),
        `${VALID_SHA256}  pnpm-lock.yaml\n`,
        'utf8',
      );
      const validateScript = join(ROOT, 'scripts/validate-sbom.mjs');
      expect(() =>
        execFileSync(process.execPath, [validateScript, '--dir', tempDir], {
          cwd: ROOT,
          stdio: 'pipe',
        }),
      ).toThrow();

      const publicLink = join(tempDir, 'public-link');
      symlinkSync(join(ROOT, 'public'), publicLink);
      const generateScript = join(ROOT, 'scripts/generate-sbom.mjs');
      expect(() =>
        execFileSync(process.execPath, [generateScript, '--out-dir', join(publicLink, 'sub')], {
          cwd: ROOT,
          stdio: 'pipe',
        }),
      ).toThrow();
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }, 15_000);

  it.each([
    ['validate-sbom --require-dist without --dir', 'scripts/validate-sbom.mjs', ['--require-dist']],
    ['validate-sbom --dir without value', 'scripts/validate-sbom.mjs', ['--dir']],
    ['validate-sbom --dir= empty value', 'scripts/validate-sbom.mjs', ['--dir=']],
    [
      'validate-sbom --dir=nonexistent-dir',
      'scripts/validate-sbom.mjs',
      ['--dir=nonexistent-sbom-dir'],
    ],
    [
      'generate-sbom --out-dir followed by flag',
      'scripts/generate-sbom.mjs',
      ['--out-dir', '--require-dist'],
    ],
    ['generate-sbom --out-dir= empty value', 'scripts/generate-sbom.mjs', ['--out-dir=']],
    [
      'generate-sbom --out-dir=dist/..hidden',
      'scripts/generate-sbom.mjs',
      ['--out-dir=dist/..hidden'],
    ],
    [
      'generate-sbom --out-dir inside dist/',
      'scripts/generate-sbom.mjs',
      ['--out-dir', 'dist/evidence'],
    ],
    [
      'generate-sbom --out-dir inside dist/..hidden',
      'scripts/generate-sbom.mjs',
      ['--out-dir', 'dist/..hidden'],
    ],
    [
      'generate-sbom --out-dir inside public/',
      'scripts/generate-sbom.mjs',
      ['--out-dir', 'public/evidence'],
    ],
  ])(
    'rejects invalid CLI invocation: %s',
    (_label, scriptRel, args) => {
      expect(() =>
        execFileSync(process.execPath, [join(ROOT, scriptRel), ...args], {
          cwd: ROOT,
          stdio: 'pipe',
        }),
      ).toThrow();
    },
    15_000,
  );
});
