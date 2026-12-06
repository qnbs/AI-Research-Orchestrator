#!/usr/bin/env node
/**
 * CI compliance gate for Apache-2.0 LICENSE integrity, root NOTICE,
 * THIRD_PARTY_NOTICES.md coverage, and runtime SPDX allowlist (#495).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { evaluateLicenseCompliance } from './lib/licenseCompliance.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);

function readUtf8(relPath) {
  try {
    return readFileSync(resolve(ROOT, relPath), 'utf8');
  } catch {
    return '';
  }
}

function loadProdLicenses() {
  const raw = execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(raw);
}

const pkgJson = JSON.parse(readUtf8('package.json'));
const { errors, runtimePackageCount } = evaluateLicenseCompliance({
  licenseText: readUtf8('LICENSE'),
  pkgJson,
  noticeText: readUtf8('NOTICE'),
  noticesMd: readUtf8('THIRD_PARTY_NOTICES.md'),
  prodLicenses: loadProdLicenses(),
});

if (errors.length > 0) {
  console.error('check-license-compliance FAILED:\n');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `check-license-compliance OK (Apache-2.0 canonical LICENSE, NOTICE, THIRD_PARTY_NOTICES.md, ${runtimePackageCount} verified runtime packages).`,
);
