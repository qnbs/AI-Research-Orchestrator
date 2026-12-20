/**
 * Shared deterministic readers for installed package LICENSE files and
 * copyright notices (reused by THIRD_PARTY_NOTICES.md and SBOM generation).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Locale-independent UTF-16 code-unit comparator for canonical sorting.
 * @param {string} a
 * @param {string} b
 */
export function compareCodeUnits(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Reads the first matching LICENSE / LICENCE file from candidate installed
 * package directories in deterministic order.
 * @param {string[] | undefined} pkgPaths
 * @returns {string}
 */
export function readPackageLicenseFile(pkgPaths) {
  for (const dir of pkgPaths ?? []) {
    if (!existsSync(dir)) continue;
    const match = readdirSync(dir)
      .slice()
      .sort(compareCodeUnits)
      .find((name) => /^licen[cs]e(\.(md|txt))?$/i.test(name));
    if (match) {
      return readFileSync(join(dir, match), 'utf8');
    }
  }
  return '';
}

/**
 * Extracts a single copyright notice line from license text without fabricating
 * ownership when none is present.
 * @param {string} licenseText
 * @param {string | undefined} fallbackAuthor
 * @returns {string}
 */
export function extractCopyrightLine(licenseText, fallbackAuthor) {
  for (const rawLine of licenseText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (/^copyright\b/i.test(line)) {
      return line.slice(0, 140);
    }
  }
  return fallbackAuthor || 'See package metadata';
}

/**
 * Computes a SHA-256 hex digest of a non-empty license file for exact-version
 * SBOM provenance without leaking local filesystem paths.
 * @param {string} licenseText
 * @returns {string}
 */
export function hashLicenseFileText(licenseText) {
  if (!licenseText) return '';
  return createHash('sha256').update(licenseText, 'utf8').digest('hex');
}
