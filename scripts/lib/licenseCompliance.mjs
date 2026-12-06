/**
 * Pure Apache-2.0 license, NOTICE, and runtime dependency compliance checks (#495).
 */
import { createHash } from 'node:crypto';

/** SHA-256 of the canonical unmodified Apache License 2.0 text from apache.org. */
export const CANONICAL_APACHE_2_SHA256 =
  'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30';

/** Permissive and Apache-2.0-compatible SPDX expressions approved for runtime distribution. */
export const ALLOWED_RUNTIME_LICENSES = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'Unlicense',
  '(MPL-2.0 OR Apache-2.0)',
  '(MIT AND Zlib)',
  'MIT AND ISC',
  'CC0-1.0',
  'MIT-0',
  'BlueOak-1.0.0',
]);

/** @param {string | Buffer} content */
export function computeSha256Hex(content) {
  return createHash('sha256').update(content).digest('hex');
}

function assertCanonicalLicense(licenseText, errors) {
  const normalized = String(licenseText ?? '').replace(/\r\n/g, '\n');
  const digest = computeSha256Hex(normalized);
  if (digest !== CANONICAL_APACHE_2_SHA256) {
    errors.push(
      `LICENSE SHA-256 mismatch: expected canonical Apache-2.0 (${CANONICAL_APACHE_2_SHA256}), got ${digest}`,
    );
  }
}

function assertPackageLicense(pkgJson, errors) {
  if (pkgJson?.license !== 'Apache-2.0') {
    errors.push(`package.json "license" must be "Apache-2.0" (got ${String(pkgJson?.license)})`);
  }
}

function assertNoticeContents(noticeText, errors) {
  const text = String(noticeText ?? '');
  if (!text.includes('AI Research Orchestrator')) {
    errors.push('NOTICE must identify AI Research Orchestrator');
  }
  if (!text.includes('Dexie.js') || !text.includes('David Fahlander')) {
    errors.push('NOTICE must preserve upstream Dexie.js Apache-2.0 NOTICE (Section 4(d))');
  }
}

function assertThirdPartyNoticesCoverage(noticesMd, pkgJson, errors) {
  const text = String(noticesMd ?? '');
  if (!text.includes('workbox-v7.4.1')) {
    errors.push('THIRD_PARTY_NOTICES.md must document vendored workbox-v7.4.1 runtime modules');
  }
  if (!text.includes('PubMed') || !text.includes('arXiv')) {
    errors.push('THIRD_PARTY_NOTICES.md must distinguish software license from PubMed/arXiv terms');
  }
  for (const depName of Object.keys(pkgJson?.dependencies ?? {})) {
    if (!text.includes(`\`${depName}\``)) {
      errors.push(`THIRD_PARTY_NOTICES.md missing direct runtime dependency: ${depName}`);
    }
  }
}

function collectRuntimeLicenseViolations(prodLicenses, errors) {
  let count = 0;
  for (const [spdx, packages] of Object.entries(prodLicenses ?? {})) {
    const list = Array.isArray(packages) ? packages : [];
    count += list.length;
    if (ALLOWED_RUNTIME_LICENSES.has(spdx)) continue;
    const names = list.map((entry) => entry.name).join(', ');
    errors.push(`Unapproved runtime license "${spdx}" in production packages: ${names}`);
  }
  if (count === 0) {
    errors.push('Production license inventory is empty; run pnpm install first');
  }
  return count;
}

/**
 * Validates canonical LICENSE, package.json SPDX, root NOTICE, THIRD_PARTY_NOTICES.md,
 * and every production dependency license against the Apache-2.0 compatibility policy.
 *
 * @param {{
 *   licenseText: string;
 *   pkgJson: { license?: string; dependencies?: Record<string, string> };
 *   noticeText: string;
 *   noticesMd: string;
 *   prodLicenses: Record<string, Array<{ name: string; versions?: string[] }>>;
 * }} input
 */
export function evaluateLicenseCompliance(input) {
  const errors = [];
  assertCanonicalLicense(input.licenseText, errors);
  assertPackageLicense(input.pkgJson, errors);
  assertNoticeContents(input.noticeText, errors);
  assertThirdPartyNoticesCoverage(input.noticesMd, input.pkgJson, errors);
  const runtimePackageCount = collectRuntimeLicenseViolations(input.prodLicenses, errors);
  return { errors, runtimePackageCount };
}
