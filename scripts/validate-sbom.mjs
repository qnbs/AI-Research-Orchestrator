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

function resolveDirOption(argv, errors) {
  const dirIdx = argv.indexOf('--dir');
  if (dirIdx < 0) return null;
  const rawDir = argv[dirIdx + 1];
  if (!rawDir || rawDir.startsWith('--')) {
    errors.push('--dir requires a directory path argument');
    return null;
  }
  return resolve(REPO_ROOT, rawDir);
}

function parseArgs(argv, errors) {
  const sbomDir = resolveDirOption(argv, errors);
  const requireDist = argv.includes('--require-dist');
  if (requireDist && !sbomDir) {
    errors.push('--require-dist cannot be used without --dir <sbomDir>');
  }
  return { sbomDir, requireDist };
}

function formatErrorMessage(err) {
  return err instanceof Error ? err.message : String(err);
}

function readJsonChecked(filePath, label, errors) {
  if (!existsSync(filePath)) {
    errors.push(`Missing required supply-chain file: ${label}`);
    return { ok: false, value: undefined };
  }
  try {
    return { ok: true, value: JSON.parse(readFileSync(filePath, 'utf8')) };
  } catch (err) {
    errors.push(`Invalid JSON in ${label}: ${formatErrorMessage(err)}`);
    return { ok: false, value: undefined };
  }
}

function indexLockfilePurls(packagesObj) {
  const allowedLockfilePurls = new Set();
  Object.keys(packagesObj ?? {}).forEach((pkgKey) => {
    const { name, version } = parsePnpmPackageKey(pkgKey);
    allowedLockfilePurls.add(buildNpmPurl(name, version));
  });
  return allowedLockfilePurls;
}

function loadLiveLockfileContext() {
  const lockRaw = readFileSync(resolve(REPO_ROOT, 'pnpm-lock.yaml'), 'utf8');
  const lockObj = yaml.load(lockRaw);
  return {
    lockfileSha256: sha256Hex(lockRaw),
    allowedLockfilePurls: indexLockfilePurls(lockObj?.packages),
  };
}

function recordFileHashIfPresent(filePath, key, actualHashes) {
  if (existsSync(filePath)) {
    actualHashes[key] = sha256Hex(readFileSync(filePath));
  }
}

async function validateBomFile({ sbomDir, fileName, scope, options, actualHashes, errors }) {
  const filePath = join(sbomDir, fileName);
  const parsed = readJsonChecked(filePath, fileName, errors);
  if (parsed.ok) {
    errors.push(...(await validateCycloneDxBom(parsed.value, scope, options)));
  }
  recordFileHashIfPresent(filePath, fileName, actualHashes);
}

function readLiveDistHashes(errors) {
  const distDir = resolve(REPO_ROOT, 'dist');
  const distHashes = existsSync(distDir) ? hashDirectoryFiles(distDir, 'dist') : {};
  if (Object.keys(distHashes).length === 0) {
    errors.push('dist/ directory is missing or empty while validating distributed SBOM evidence');
  }
  return distHashes;
}

async function validateDistributedSection(ctx) {
  const distBomPath = join(ctx.sbomDir, 'sbom-distributed.cdx.json');
  if (!ctx.requireDist && !existsSync(distBomPath)) return;
  const distHashes = readLiveDistHashes(ctx.errors);
  await validateBomFile({
    sbomDir: ctx.sbomDir,
    fileName: 'sbom-distributed.cdx.json',
    scope: 'distributed',
    options: { expectedLockfileSha256: ctx.lockfileSha256, expectedDistHashes: distHashes },
    actualHashes: ctx.actualHashes,
    errors: ctx.errors,
  });
  Object.assign(ctx.actualHashes, distHashes);
}

function validateManifestFile(sbomDir, actualHashes, errors) {
  const manifestPath = join(sbomDir, 'checksums-sha256.txt');
  if (!existsSync(manifestPath)) {
    errors.push('Missing required supply-chain file: checksums-sha256.txt');
    return;
  }
  errors.push(...validateChecksumsManifest(readFileSync(manifestPath, 'utf8'), actualHashes));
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
  await validateDistributedSection({ sbomDir, requireDist, lockfileSha256, actualHashes, errors });
  validateManifestFile(sbomDir, actualHashes, errors);
}

function validateCheckedInRegister(errors) {
  const registerPath = resolve(REPO_ROOT, 'docs/supply-chain/asset-register.json');
  const register = readJsonChecked(registerPath, 'docs/supply-chain/asset-register.json', errors);
  if (!register.ok) return;
  const publicHashes = hashDirectoryFiles(resolve(REPO_ROOT, 'public'), 'public');
  errors.push(...validateAssetRegister(register.value, publicHashes));
}

function reportResult(sbomDir, errors) {
  if (errors.length > 0) {
    console.error('validate-sbom FAILED:\n');
    errors.forEach((err) => console.error(`  - ${err}`));
    process.exit(1);
  }
  const suffix = sbomDir
    ? ` + CycloneDX 1.5 SBOMs & checksums in ${sbomDir.replace(REPO_ROOT, '.')}`
    : '';
  console.log(`validate-sbom OK (asset-register.json verified${suffix}).`);
}

async function main() {
  const errors = [];
  const { sbomDir, requireDist } = parseArgs(process.argv.slice(2), errors);
  validateCheckedInRegister(errors);
  if (sbomDir) {
    await validateGeneratedSbomDir(sbomDir, requireDist, errors);
  }
  reportResult(sbomDir, errors);
}

await main();
