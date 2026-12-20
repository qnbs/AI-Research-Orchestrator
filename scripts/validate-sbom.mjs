#!/usr/bin/env node
/**
 * Fail-closed CI validator for docs/supply-chain/asset-register.json and
 * generated CycloneDX 1.5 SBOMs + SHA-256 checksums manifest (#496 / WS-30).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';
import { buildNpmPurl, parsePnpmPackageKey, sha256Hex } from './lib/sbomCore.mjs';
import { hashDirectoryFiles, REPO_ROOT } from './lib/sbomFs.mjs';
import {
  validateAssetRegister,
  validateChecksumsManifest,
  validateCycloneDxBom,
} from './lib/sbomValidator.mjs';

function parseArgs(argv) {
  const dirIdx = argv.indexOf('--dir');
  const rawDir = dirIdx >= 0 ? argv[dirIdx + 1] : null;
  return {
    sbomDir: rawDir && !rawDir.startsWith('--') ? resolve(REPO_ROOT, rawDir) : null,
    requireDist: argv.includes('--require-dist'),
  };
}

function readJsonChecked(filePath, label, errors) {
  if (!existsSync(filePath)) {
    errors.push(`Missing required supply-chain file: ${label}`);
    return { ok: false, value: undefined };
  }
  try {
    return { ok: true, value: JSON.parse(readFileSync(filePath, 'utf8')) };
  } catch (err) {
    errors.push(`Invalid JSON in ${label}: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, value: undefined };
  }
}

function loadLiveLockfileContext() {
  const lockRaw = readFileSync(resolve(REPO_ROOT, 'pnpm-lock.yaml'), 'utf8');
  const lockObj = yaml.load(lockRaw);
  const allowedLockfilePurls = new Set();
  for (const pkgKey of Object.keys(lockObj?.packages ?? {})) {
    const { name, version } = parsePnpmPackageKey(pkgKey);
    allowedLockfilePurls.add(buildNpmPurl(name, version));
  }
  return { lockfileSha256: sha256Hex(lockRaw), allowedLockfilePurls };
}

async function validateBomFile({ sbomDir, fileName, scope, options, actualHashes, errors }) {
  const filePath = join(sbomDir, fileName);
  const parsed = readJsonChecked(filePath, fileName, errors);
  if (parsed.ok) {
    errors.push(...(await validateCycloneDxBom(parsed.value, scope, options)));
  }
  if (existsSync(filePath)) {
    actualHashes[fileName] = sha256Hex(readFileSync(filePath));
  }
}

async function validateDistributedSection({
  sbomDir,
  requireDist,
  lockfileSha256,
  actualHashes,
  errors,
}) {
  const distBomPath = join(sbomDir, 'sbom-distributed.cdx.json');
  if (!requireDist && !existsSync(distBomPath)) return;

  const distDir = resolve(REPO_ROOT, 'dist');
  const distHashes = existsSync(distDir) ? hashDirectoryFiles(distDir, 'dist') : {};
  if (Object.keys(distHashes).length === 0) {
    errors.push('dist/ directory is missing or empty while validating distributed SBOM evidence');
  }
  await validateBomFile({
    sbomDir,
    fileName: 'sbom-distributed.cdx.json',
    scope: 'distributed',
    options: { expectedLockfileSha256: lockfileSha256, expectedDistHashes: distHashes },
    actualHashes,
    errors,
  });
  Object.assign(actualHashes, distHashes);
}

async function validateGeneratedSbomDir(sbomDir, requireDist, errors) {
  const { lockfileSha256, allowedLockfilePurls } = loadLiveLockfileContext();
  const actualHashes = { 'pnpm-lock.yaml': lockfileSha256 };
  const pkgOptions = { expectedLockfileSha256: lockfileSha256, allowedLockfilePurls };

  await validateBomFile({
    sbomDir,
    fileName: 'sbom-runtime.cdx.json',
    scope: 'runtime',
    options: pkgOptions,
    actualHashes,
    errors,
  });
  await validateBomFile({
    sbomDir,
    fileName: 'sbom-development.cdx.json',
    scope: 'development',
    options: pkgOptions,
    actualHashes,
    errors,
  });
  await validateDistributedSection({
    sbomDir,
    requireDist,
    lockfileSha256,
    actualHashes,
    errors,
  });

  const manifestPath = join(sbomDir, 'checksums-sha256.txt');
  if (!existsSync(manifestPath)) {
    errors.push('Missing required supply-chain file: checksums-sha256.txt');
    return;
  }
  errors.push(...validateChecksumsManifest(readFileSync(manifestPath, 'utf8'), actualHashes));
}

async function main() {
  const { sbomDir, requireDist } = parseArgs(process.argv.slice(2));
  const errors = [];

  if (requireDist && !sbomDir) {
    errors.push('--require-dist cannot be used without --dir <sbomDir>');
  }

  const registerPath = resolve(REPO_ROOT, 'docs/supply-chain/asset-register.json');
  const register = readJsonChecked(registerPath, 'docs/supply-chain/asset-register.json', errors);
  if (register.ok) {
    const publicHashes = hashDirectoryFiles(resolve(REPO_ROOT, 'public'), 'public');
    errors.push(...validateAssetRegister(register.value, publicHashes));
  }

  if (sbomDir) {
    await validateGeneratedSbomDir(sbomDir, requireDist, errors);
  }

  if (errors.length > 0) {
    console.error('validate-sbom FAILED:\n');
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(
    `validate-sbom OK (asset-register.json verified${sbomDir ? ` + CycloneDX 1.5 SBOMs & checksums in ${sbomDir.replace(REPO_ROOT, '.')}` : ''}).`,
  );
}

await main();
