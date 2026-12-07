import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildCycloneDxBom,
  buildNpmPurl,
  formatSha256Checksums,
  integrityToCdxHashes,
  parsePnpmPackageKey,
  sha256Hex,
  toCycloneDxLicenses,
} from '../../scripts/lib/sbomCore.mjs';
import { hashDirectoryFiles } from '../../scripts/lib/sbomFs.mjs';
import {
  validateAssetRegister,
  validateChecksumsManifest,
  validateCycloneDxBom,
} from '../../scripts/lib/sbomValidator.mjs';

const ROOT = process.cwd();
const VALID_SHA256 = sha256Hex('deterministic-seed');

function makeValidBom(scope: 'runtime' | 'development' | 'distributed' = 'runtime') {
  const purl = buildNpmPurl('@google/genai', '2.32.0');
  return buildCycloneDxBom({
    scope,
    appName: 'ai-research-orchestrator',
    appVersion: '0.4.7',
    appLicense: 'Apache-2.0',
    gitSha: 'abcdef1234567890',
    lockfileSha256: VALID_SHA256,
    components: [
      {
        type: 'library',
        'bom-ref': purl,
        name: '@google/genai',
        version: '2.32.0',
        scope: 'required',
        purl,
        hashes: [{ alg: 'SHA-256', content: VALID_SHA256 }],
        licenses: toCycloneDxLicenses('Apache-2.0'),
      },
    ],
    dependencies: [
      { ref: 'pkg:npm/ai-research-orchestrator@0.4.7?scope=runtime', dependsOn: [purl] },
    ],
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

  it('produces byte-for-byte deterministic CycloneDX 1.5 SBOMs and canonical purls', () => {
    expect(parsePnpmPackageKey('@reduxjs/toolkit@2.13.0(react@19.3.1)')).toEqual({
      name: '@reduxjs/toolkit',
      version: '2.13.0',
    });
    expect(buildNpmPurl('@google/genai', '2.32.0')).toBe('pkg:npm/%40google/genai@2.32.0');
    expect(integrityToCdxHashes('sha512-AAAA')).toEqual([{ alg: 'SHA-512', content: '000000' }]);
    expect(toCycloneDxLicenses('UNKNOWN')).toEqual([]);

    const bomA = makeValidBom('runtime');
    const bomB = makeValidBom('runtime');
    expect(JSON.stringify(bomA)).toBe(JSON.stringify(bomB));
    expect(validateCycloneDxBom(bomA, 'runtime')).toEqual([]);
  });

  it('fails closed on malformed SBOM headers, wrong scope, empty components, or invalid purl', () => {
    const valid = makeValidBom('runtime');
    expect(validateCycloneDxBom({ ...valid, bomFormat: 'SPDX' }, 'runtime').length).toBeGreaterThan(
      0,
    );
    expect(
      validateCycloneDxBom({ ...valid, specVersion: '1.4' }, 'runtime').length,
    ).toBeGreaterThan(0);
    expect(validateCycloneDxBom(valid, 'distributed').length).toBeGreaterThan(0);
    expect(validateCycloneDxBom({ ...valid, components: [] }, 'runtime').length).toBeGreaterThan(0);
    expect(
      validateCycloneDxBom(
        {
          ...valid,
          components: [{ type: 'library', 'bom-ref': 'bad', name: 'bad', purl: 'http://invalid' }],
        },
        'runtime',
      ).length,
    ).toBeGreaterThan(0);
  });

  it('rejects host-local filesystem paths or leaked API keys inside SBOMs and manifests', () => {
    const leakyBom = makeValidBom('runtime');
    leakyBom.components[0].description = '/home/alice/secret/project';
    expect(validateCycloneDxBom(leakyBom, 'runtime').some((e) => e.includes('forbidden'))).toBe(
      true,
    );

    const manifest = formatSha256Checksums([{ path: 'dist/index.html', sha256: VALID_SHA256 }]);
    expect(validateChecksumsManifest(manifest, { 'dist/index.html': VALID_SHA256 })).toEqual([]);
    expect(
      validateChecksumsManifest(manifest, { 'dist/index.html': sha256Hex('tampered') }),
    ).toHaveLength(1);
  });

  it('detects missing or drifted public/ assets in asset-register.json', () => {
    const register = {
      schemaVersion: 1,
      assets: [
        {
          path: 'public/manifest.json',
          provenance: 'first-party-original',
          license: 'Apache-2.0',
          sha256: VALID_SHA256,
        },
      ],
    };
    expect(validateAssetRegister(register, { 'public/manifest.json': VALID_SHA256 })).toEqual([]);
    expect(
      validateAssetRegister(register, {
        'public/manifest.json': VALID_SHA256,
        'public/extra.js': sha256Hex('extra'),
      }),
    ).toHaveLength(1);
    expect(
      validateAssetRegister(register, { 'public/manifest.json': sha256Hex('changed') }),
    ).toHaveLength(1);
  });
});
