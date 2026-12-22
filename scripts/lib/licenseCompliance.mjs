/**
 * Pure Apache-2.0 license, NOTICE, third-party attribution, and dist/ artifact
 * compliance checks (#495).
 */
import { createHash } from 'node:crypto';

/** SHA-256 of the canonical unmodified Apache License 2.0 text from apache.org. */
export const CANONICAL_APACHE_2_SHA256 =
  'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30';

/** Legal documents that must be copied byte-for-byte into distributed builds (dist/). */
export const DISTRIBUTED_LEGAL_FILES = ['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md'];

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

function normalizeNewlines(value) {
  return String(value ?? '').replace(/\r\n/g, '\n');
}

function assertCanonicalLicense(licenseText, errors) {
  const digest = computeSha256Hex(normalizeNewlines(licenseText));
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

function assertNoticeContents(noticeText, dexieNoticeText, errors) {
  const normalizedNotice = normalizeNewlines(noticeText);
  if (!normalizedNotice.includes('AI Research Orchestrator')) {
    errors.push('NOTICE must identify AI Research Orchestrator');
  }
  const normalizedDexie = normalizeNewlines(dexieNoticeText).trim();
  if (!normalizedDexie) {
    errors.push('Upstream Dexie.js NOTICE text could not be loaded for Section 4(d) verification');
    return;
  }
  if (!normalizedNotice.includes(normalizedDexie)) {
    errors.push('NOTICE must preserve the complete verbatim upstream Dexie.js NOTICE (Section 4(d))');
  }
}

function assertNoticeHasPackage(noticesMd, entry, errors) {
  const versions = Array.isArray(entry.versions) && entry.versions.length > 0 ? entry.versions : ['unknown'];
  const versionStr = versions.join(', ');
  if (!noticesMd.includes(`\`${entry.name}\``) || !noticesMd.includes(`\`${versionStr}\``)) {
    errors.push(`THIRD_PARTY_NOTICES.md missing production package row: ${entry.name}@${versionStr}`);
  }
}

function assertDirectDependencyCoverage(text, pkgJson, errors) {
  for (const depName of Object.keys(pkgJson?.dependencies ?? {})) {
    if (!text.includes(`\`${depName}\``)) {
      errors.push(`THIRD_PARTY_NOTICES.md missing direct runtime dependency: ${depName}`);
    }
  }
}

function assertTransitivePackageCoverage(text, prodLicenses, errors) {
  const allEntries = Object.values(prodLicenses ?? {}).flatMap((list) =>
    Array.isArray(list) ? list : [],
  );
  for (const entry of allEntries) {
    assertNoticeHasPackage(text, entry, errors);
  }
}

function assertThirdPartyNoticesCoverage(noticesMd, pkgJson, prodLicenses, errors) {
  const text = String(noticesMd ?? '');
  if (!text.includes('workbox-v7.4.1')) {
    errors.push('THIRD_PARTY_NOTICES.md must document vendored workbox-v7.4.1 runtime modules');
  }
  if (!text.includes('PubMed') || !text.includes('Europe PMC')) {
    errors.push('THIRD_PARTY_NOTICES.md must distinguish software license from PubMed/Europe PMC terms');
  }
  assertDirectDependencyCoverage(text, pkgJson, errors);
  assertTransitivePackageCoverage(text, prodLicenses, errors);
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
 * Verifies distributed legal artifacts in dist/ match root source files byte-for-byte.
 * @param {Record<string, string>} rootFiles
 * @param {Record<string, string | null>} distFiles
 */
export function evaluateDistLegalArtifacts(rootFiles, distFiles) {
  const errors = [];
  for (const fileName of DISTRIBUTED_LEGAL_FILES) {
    const distContent = distFiles[fileName];
    if (distContent === null || distContent === undefined) {
      errors.push(`dist/${fileName} is missing from the production build artifact`);
      continue;
    }
    if (distContent !== rootFiles[fileName]) {
      errors.push(`dist/${fileName} differs from repository ${fileName}`);
    }
  }
  return errors;
}

/**
 * Validates canonical LICENSE, package.json SPDX, root NOTICE (verbatim Dexie.js §4(d)),
 * full transitive THIRD_PARTY_NOTICES.md coverage, and every production dependency license.
 *
 * @param {{
 *   licenseText: string;
 *   pkgJson: { license?: string; dependencies?: Record<string, string> };
 *   noticeText: string;
 *   dexieNoticeText: string;
 *   noticesMd: string;
 *   prodLicenses: Record<string, Array<{ name: string; versions?: string[] }>>;
 * }} input
 */
export function evaluateLicenseCompliance(input) {
  const errors = [];
  assertCanonicalLicense(input.licenseText, errors);
  assertPackageLicense(input.pkgJson, errors);
  assertNoticeContents(input.noticeText, input.dexieNoticeText, errors);
  assertThirdPartyNoticesCoverage(input.noticesMd, input.pkgJson, input.prodLicenses, errors);
  const runtimePackageCount = collectRuntimeLicenseViolations(input.prodLicenses, errors);
  return { errors, runtimePackageCount };
}
