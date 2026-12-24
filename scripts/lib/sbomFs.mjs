/**
 * Shared deterministic filesystem helpers for SBOM generation and validation (#496).
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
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
  'public/icons/social-preview.png',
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

function makeFlagResult(value, flagName, rejectOptionPrefix) {
  const missingMsg = `${flagName} requires a directory path argument`;
  if (!value) return { present: true, value: null, error: missingMsg };
  if (rejectOptionPrefix && value.startsWith('--')) {
    return { present: true, value: null, error: missingMsg };
  }
  return { present: true, value, error: null };
}

/**
 * Reads a directory-path CLI option supporting both `--flag value` and `--flag=value`.
 * Rejects option-like values after a space (`--dir --require-dist`) while allowing
 * explicit equals-form operands (`--dir=--evidence`).
 * @param {string[]} argv
 * @param {string} flagName
 */
export function readPathFlag(argv, flagName) {
  const eqPrefix = `${flagName}=`;
  const idx = argv.findIndex((arg) => arg === flagName || arg.startsWith(eqPrefix));
  if (idx < 0) return { present: false, value: null, error: null };
  const arg = argv[idx];
  const isSeparateArg = arg === flagName;
  const raw = isSeparateArg ? argv[idx + 1] : arg.slice(eqPrefix.length);
  return makeFlagResult(raw, flagName, isSeparateArg);
}

function safeStatSync(fullPath) {
  try {
    return statSync(fullPath);
  } catch (err) {
    const code = err && typeof err === 'object' ? err.code : undefined;
    if (code === 'ENOENT' || code === 'ELOOP') return null;
    throw err;
  }
}

function collectDirectory(dir, walkCtx) {
  const real = realpathSync(dir);
  if (walkCtx.activeDirs.has(real)) return;
  walkCtx.activeDirs.add(real);
  try {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      compareCodeUnits(a.name, b.name),
    );
    entries.forEach((entry) => appendCollectedEntry(entry, join(dir, entry.name), walkCtx));
  } finally {
    walkCtx.activeDirs.delete(real);
  }
}

function appendCollectedEntry(entry, full, walkCtx) {
  if (entry.isDirectory()) {
    collectDirectory(full, walkCtx);
    return;
  }
  if (entry.isFile()) {
    walkCtx.results.push(toPosixPath(relative(walkCtx.baseDir, full)));
    return;
  }
  if (!entry.isSymbolicLink()) return;
  const target = safeStatSync(full);
  if (target?.isFile()) walkCtx.results.push(toPosixPath(relative(walkCtx.baseDir, full)));
  else if (target?.isDirectory()) collectDirectory(full, walkCtx);
}

/**
 * Recursively collects canonically sorted POSIX relative paths of all files under `dir`.
 * Sorts the final full relative paths in code-unit order so e.g. `a.txt` precedes `a/b`.
 * Follows symlinked files and directories while skipping dangling links and symlink cycles.
 * @param {string} dir
 * @param {string} baseDir
 * @returns {string[]}
 */
export function listFilesSorted(dir, baseDir = dir) {
  if (!existsSync(dir)) return [];
  const walkCtx = { baseDir, results: [], activeDirs: new Set() };
  collectDirectory(dir, walkCtx);
  return walkCtx.results.sort(compareCodeUnits);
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
  if (relPath === 'public/icons/app-icon.svg' || relPath === 'public/icons/favicon.svg') {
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
      source: `Generated from public/icons/${relPath === 'public/icons/favicon-16.png' ? 'favicon.svg' : 'app-icon.svg'} via scripts/generate-pwa-icons.mjs`,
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
