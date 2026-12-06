#!/usr/bin/env node
/**
 * CI compliance gate for Apache-2.0 LICENSE integrity, verbatim root NOTICE,
 * exhaustive THIRD_PARTY_NOTICES.md coverage, runtime SPDX allowlist, and
 * optional --dist artifact parity (#495).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DISTRIBUTED_LEGAL_FILES,
  evaluateDistLegalArtifacts,
  evaluateLicenseCompliance,
} from './lib/licenseCompliance.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readUtf8OrNull(filePath) {
  if (!existsSync(filePath)) return null;
  return readFileSync(filePath, 'utf8');
}

function loadProdLicenses() {
  const raw = execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(raw);
}

const rootFiles = Object.fromEntries(
  DISTRIBUTED_LEGAL_FILES.map((name) => [name, readUtf8OrNull(resolve(ROOT, name)) ?? '']),
);
const pkgJson = JSON.parse(readUtf8OrNull(resolve(ROOT, 'package.json')) ?? '{}');
const dexieNoticeText = readUtf8OrNull(resolve(ROOT, 'node_modules/dexie/NOTICE')) ?? '';

const { errors, runtimePackageCount } = evaluateLicenseCompliance({
  licenseText: rootFiles.LICENSE,
  pkgJson,
  noticeText: rootFiles.NOTICE,
  dexieNoticeText,
  noticesMd: rootFiles['THIRD_PARTY_NOTICES.md'],
  prodLicenses: loadProdLicenses(),
});

if (process.argv.includes('--dist')) {
  const distFiles = Object.fromEntries(
    DISTRIBUTED_LEGAL_FILES.map((name) => [name, readUtf8OrNull(resolve(ROOT, 'dist', name))]),
  );
  errors.push(...evaluateDistLegalArtifacts(rootFiles, distFiles));
}

if (errors.length > 0) {
  console.error('check-license-compliance FAILED:\n');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

const distSuffix = process.argv.includes('--dist') ? ' + dist/ legal artifacts' : '';
console.log(
  `check-license-compliance OK (Apache-2.0 canonical LICENSE, verbatim Dexie NOTICE, ${runtimePackageCount} verified runtime packages${distSuffix}).`,
);
