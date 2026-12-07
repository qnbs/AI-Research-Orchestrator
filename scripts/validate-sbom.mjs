#!/usr/bin/env node
/**
 * Fail-closed CI validator for docs/supply-chain/asset-register.json and
 * generated CycloneDX 1.5 SBOMs + SHA-256 checksums manifest (#496 / WS-30).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sha256Hex } from './lib/sbomCore.mjs';
import { hashDirectoryFiles, REPO_ROOT } from './lib/sbomFs.mjs';
import {
  validateAssetRegister,
  validateChecksumsManifest,
  validateCycloneDxBom,
} from './lib/sbomValidator.mjs';

function parseArgs(argv) {
  const dirIdx = argv.indexOf('--dir');
  return {
    sbomDir: dirIdx >= 0 && argv[dirIdx + 1] ? resolve(REPO_ROOT, argv[dirIdx + 1]) : null,
    requireDist: argv.includes('--require-dist'),
  };
}

function readJsonChecked(filePath, label, errors) {
  if (!existsSync(filePath)) {
    errors.push(`Missing required supply-chain file: ${label}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${label}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function validateGeneratedSbomDir(sbomDir, requireDist, errors) {
  const runtimeBom = readJsonChecked(join(sbomDir, 'sbom-runtime.cdx.json'), 'sbom-runtime.cdx.json', errors);
  if (runtimeBom) errors.push(...validateCycloneDxBom(runtimeBom, 'runtime'));

  const devBom = readJsonChecked(join(sbomDir, 'sbom-development.cdx.json'), 'sbom-development.cdx.json', errors);
  if (devBom) errors.push(...validateCycloneDxBom(devBom, 'development'));

  const actualHashes = {
    'pnpm-lock.yaml': sha256Hex(readFileSync(resolve(REPO_ROOT, 'pnpm-lock.yaml'))),
  };
  for (const name of ['sbom-runtime.cdx.json', 'sbom-development.cdx.json']) {
    const filePath = join(sbomDir, name);
    if (existsSync(filePath)) actualHashes[name] = sha256Hex(readFileSync(filePath));
  }

  const distBomPath = join(sbomDir, 'sbom-distributed.cdx.json');
  if (requireDist || existsSync(distBomPath)) {
    const distBom = readJsonChecked(distBomPath, 'sbom-distributed.cdx.json', errors);
    if (distBom) errors.push(...validateCycloneDxBom(distBom, 'distributed'));
    if (existsSync(distBomPath)) {
      actualHashes['sbom-distributed.cdx.json'] = sha256Hex(readFileSync(distBomPath));
    }
    Object.assign(actualHashes, hashDirectoryFiles(resolve(REPO_ROOT, 'dist'), 'dist'));
  }

  const manifestPath = join(sbomDir, 'checksums-sha256.txt');
  if (!existsSync(manifestPath)) {
    errors.push('Missing required supply-chain file: checksums-sha256.txt');
    return;
  }
  errors.push(...validateChecksumsManifest(readFileSync(manifestPath, 'utf8'), actualHashes));
}

const { sbomDir, requireDist } = parseArgs(process.argv.slice(2));
const errors = [];

const registerPath = resolve(REPO_ROOT, 'docs/supply-chain/asset-register.json');
const register = readJsonChecked(registerPath, 'docs/supply-chain/asset-register.json', errors);
if (register) {
  const publicHashes = hashDirectoryFiles(resolve(REPO_ROOT, 'public'), 'public');
  errors.push(...validateAssetRegister(register, publicHashes));
}

if (sbomDir) {
  validateGeneratedSbomDir(sbomDir, requireDist, errors);
}

if (errors.length > 0) {
  console.error('validate-sbom FAILED:\n');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `validate-sbom OK (asset-register.json verified${sbomDir ? ` + CycloneDX 1.5 SBOMs & checksums in ${sbomDir.replace(REPO_ROOT, '.')}` : ''}).`,
);
