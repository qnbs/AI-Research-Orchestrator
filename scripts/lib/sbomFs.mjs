/**
 * Shared deterministic filesystem helpers for SBOM generation and validation (#496).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareCodeUnits, sha256Hex } from './sbomCore.mjs';
import { WORKBOX_MODULES, WORKBOX_VERSION } from './workboxCopy.mjs';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const WORKBOX_DIR_PREFIX = `public/workbox-v${WORKBOX_VERSION}`;

export const KNOWN_VENDORED_WORKBOX_ASSETS = new Set([
  `${WORKBOX_DIR_PREFIX}/workbox-sw.js`,
  ...WORKBOX_MODULES.map((mod) => `${WORKBOX_DIR_PREFIX}/${mod}.prod.js`),
]);

export const KNOWN_PWA_ICON_DERIVATIVES = new Set([
  'public/icons/icon-192.png',
  'public/icons/icon-512.png',
  'public/icons/apple-touch-icon.png',
  'public/icons/favicon-32.png',
  'public/icons/favicon-16.png',
  'public/icons/maskable-512.png',
  'public/icons/favicon.svg',
]);

const KNOWN_FIRST_PARTY_SHELL_ASSETS = new Set([
  'public/manifest.json',
  'public/sw.js',
  'public/register-sw.js',
  'public/offline.html',
  'public/robots.txt',
  'public/sitemap.xml',
  'public/.nojekyll',
]);

/** @param {string} relPath */
export function isKnownVendoredWorkboxAsset(relPath) {
  return KNOWN_VENDORED_WORKBOX_ASSETS.has(relPath);
}

function toPosixPath(relPath) {
  return relPath.split('\\').join('/');
}

function appendCollectedEntry(entry, full, baseDir, results) {
  if (entry.isDirectory()) {
    collectFiles(full, baseDir, results);
    return;
  }
  if (entry.isFile()) {
    results.push(toPosixPath(relative(baseDir, full)));
    return;
  }
  if (entry.isSymbolicLink() && statSync(full, { throwIfNoEntry: false })?.isFile()) {
    results.push(toPosixPath(relative(baseDir, full)));
  }
}

function collectFiles(dir, baseDir, results) {
  if (!existsSync(dir)) return;
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    compareCodeUnits(a.name, b.name),
  );
  entries.forEach((entry) => appendCollectedEntry(entry, join(dir, entry.name), baseDir, results));
}

/**
 * Recursively collects canonically sorted POSIX relative paths of all files under `dir`.
 * Sorts the final full relative paths in code-unit order so e.g. `a.txt` precedes `a/b`.
 * @param {string} dir
 * @param {string} baseDir
 * @returns {string[]}
 */
export function listFilesSorted(dir, baseDir = dir) {
  const results = [];
  collectFiles(dir, baseDir, results);
  return results.sort(compareCodeUnits);
}

/**
 * Computes `{ [posixRelPath]: sha256Hex }` for every file in a directory.
 * Prefix `pathPrefix` (e.g. `'public'` or `'dist'`) is prepended to each key.
 * @param {string} absDir
 * @param {string} pathPrefix
 * @returns {Record<string, string>}
 */
export function hashDirectoryFiles(absDir, pathPrefix) {
  const files = listFilesSorted(absDir);
  const hashes = {};
  for (const rel of files) {
    const key = pathPrefix ? `${pathPrefix}/${rel}` : rel;
    hashes[key] = sha256Hex(readFileSync(join(absDir, rel)));
  }
  return hashes;
}

/**
 * Classifies a tracked file under `public/` for the supplementary asset register.
 * Unrecognized files emit `NOASSERTION` rather than fabricating first-party ownership.
 * @param {string} relPath POSIX path starting with `public/`
 */
export function classifyPublicAsset(relPath) {
  if (KNOWN_VENDORED_WORKBOX_ASSETS.has(relPath)) {
    return {
      category: 'vendored-service-worker-runtime',
      provenance: 'third-party-vendored',
      license: 'MIT',
      copyright: 'Copyright 2018 Google LLC',
      source: 'workbox-* npm packages copied via scripts/copy-workbox.mjs',
    };
  }
  if (relPath === 'public/icons/app-icon.svg') {
    return {
      category: 'brand-icon-master',
      provenance: 'first-party-original',
      license: 'Apache-2.0',
      copyright: 'Copyright 2024-2026 qnbs',
      source: 'First-party original SVG',
    };
  }
  if (KNOWN_PWA_ICON_DERIVATIVES.has(relPath)) {
    return {
      category: 'pwa-icon-derivative',
      provenance: 'first-party-derived',
      license: 'Apache-2.0',
      copyright: 'Copyright 2024-2026 qnbs',
      source: 'Generated from public/icons/app-icon.svg via scripts/generate-pwa-icons.mjs',
    };
  }
  if (KNOWN_FIRST_PARTY_SHELL_ASSETS.has(relPath)) {
    return {
      category: 'pwa-static-shell',
      provenance: 'first-party-original',
      license: 'Apache-2.0',
      copyright: 'Copyright 2024-2026 qnbs',
      source: 'First-party PWA static asset',
    };
  }
  return {
    category: 'unclassified-static-asset',
    provenance: 'unknown',
    license: 'NOASSERTION',
    copyright: '',
    source: 'Unclassified public asset',
  };
}
