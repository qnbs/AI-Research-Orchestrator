#!/usr/bin/env node
/**
 * Deterministically generates THIRD_PARTY_NOTICES.md from installed production
 * dependencies and vendored static runtime assets (#495).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WORKBOX_VERSION, WORKBOX_MODULES } from './lib/workboxCopy.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);

function readProdLicenses() {
  const raw = execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(raw);
}

function escapeCell(value) {
  return String(value ?? '—')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim() || '—';
}

function flattenSortedPackages(prodLicenses) {
  const rows = [];
  for (const [license, entries] of Object.entries(prodLicenses)) {
    for (const entry of entries) {
      rows.push({
        name: entry.name,
        version: (entry.versions ?? []).join(', ') || 'unknown',
        license,
        author: entry.author || 'See package metadata',
        homepage: entry.homepage || '—',
      });
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

function buildSummaryLines(prodLicenses) {
  return Object.entries(prodLicenses)
    .map(([lic, pkgs]) => ({ lic, count: pkgs.length }))
    .sort((a, b) => b.count - a.count || a.lic.localeCompare(b.lic))
    .map(({ lic, count }) => `- \`${lic}\`: ${count}`);
}

function buildWorkboxSection() {
  const files = ['workbox-sw.js', ...WORKBOX_MODULES.map((m) => `${m}.prod.js`)];
  const fileList = files.map((f) => `- \`public/workbox-v${WORKBOX_VERSION}/${f}\``).join('\n');
  return [
    `## Vendored Static Runtime Assets (Workbox v${WORKBOX_VERSION})`,
    '',
    'Self-hosted service-worker modules copied from the `workbox-*` packages via `scripts/copy-workbox.mjs` (zero runtime CDN fetches):',
    '',
    fileList,
    '',
    '- **License:** MIT (`Copyright 2018 Google LLC`)',
    '- **Source packages:** `workbox-sw`, `workbox-core`, `workbox-routing`, `workbox-strategies`, `workbox-precaching`, `workbox-cacheable-response`, `workbox-expiration` (version `' +
      WORKBOX_VERSION +
      '`)',
  ].join('\n');
}

function buildNoticesDocument(prodLicenses, dexieNotice) {
  const rows = flattenSortedPackages(prodLicenses);
  const summaryLines = buildSummaryLines(prodLicenses);
  const tableRows = rows.map(
    (r) =>
      `| \`${escapeCell(r.name)}\` | \`${escapeCell(r.version)}\` | \`${escapeCell(r.license)}\` | ${escapeCell(r.author)} | ${escapeCell(r.homepage)} |`,
  );

  return [
    '# Third-Party Notices and Attribution',
    '',
    '> Generated deterministically by `pnpm run notices:generate` (`scripts/generate-third-party-notices.mjs`).',
    '> Verified in CI by `pnpm run check:licenses` (`scripts/check-license-compliance.mjs`).',
    '',
    '## 1. Project License and Historical Grants',
    '',
    '- **Project license:** [Apache License, Version 2.0](./LICENSE) (`Copyright 2024-2026 qnbs`).',
    '- **Prior MIT grants:** Releases through `v0.4.7` were distributed under the MIT License. Relicensing subsequent development to Apache-2.0 preserves and does not revoke prior MIT grants on earlier releases.',
    '- **Dual-licensed runtime election:** `dompurify` (`(MPL-2.0 OR Apache-2.0)`) is used and redistributed under the **Apache-2.0** license option.',
    '',
    '## 2. Software Licensing vs. Research Content & Provider Terms',
    '',
    'The Apache-2.0 license applies **only to the AI Research Orchestrator software** and its first-party assets:',
    '',
    '- **Biomedical literature & metadata:** Retrieved titles, abstracts, MeSH terms, and bibliographic records from **NCBI PubMed (E-utilities)** and **arXiv** remain subject to their respective publishers, copyright holders, NCBI terms of use, and arXiv license terms. This repository does not bundle copyrighted full-text papers.',
    '- **AI providers & model outputs:** Prompts and outputs sent to or returned by user-configured providers (Google Gemini, OpenAI, Anthropic, OpenRouter-compatible proxies, or local Ollama models) are governed by the respective provider and model terms.',
    '- **User-authored research data:** Local Knowledge Base collections, custom tags, notes, and exports stored in browser IndexedDB remain the user’s own data.',
    '',
    '## 3. First-Party Assets & Eliminated External Third-Party Assets',
    '',
    '- **App icons (`public/icons/*`):** First-party original SVG (`public/icons/app-icon.svg`) and raster derivatives generated via `scripts/generate-pwa-icons.mjs`.',
    '- **UI icons (`src/components/icons/*`):** First-party inline React SVG components (`lucide-react` was removed).',
    '- **Typography:** Native OS system font stacks (`system-ui`, `ui-sans-serif`, `ui-serif`, `ui-monospace`). External **Google Fonts CDN** links (`fonts.googleapis.com`, `fonts.gstatic.com`) were removed to eliminate third-party font runtime requests and licensing dependencies; enforced by `scripts/check-no-cdn-scripts.mjs` with an empty CDN allowlist.',
    '- **PDF exports (`src/services/exportPdf.ts`):** Uses PDF Standard-14 built-in `helvetica` (no embedded third-party font binaries).',
    '- **Educational demo corpus (`src/services/nonAi/sampleData.ts`):** First-party synthetic educational fixtures only (`demo:*` IDs; ADR 0016).',
    '',
    buildWorkboxSection(),
    '',
    '## 4. Preserved Upstream Apache-2.0 `NOTICE` Files',
    '',
    '### `dexie@4.4.6` (`Apache-2.0`)',
    '',
    '```text',
    dexieNotice.trim(),
    '```',
    '',
    '## 5. Dev/Build-Only Tooling (Not Distributed)',
    '',
    'Development, test, and build-time packages in `devDependencies` are **not bundled into `dist/`** or distributed to end users. For supply-chain transparency, notable non-permissive licenses present strictly in dev/build tooling include:',
    '',
    '- `@img/sharp-libvips-*` (`LGPL-3.0-or-later`) — local/build-time PNG icon rasterization via `sharp`',
    '- `sentry` (`FSL-1.1-Apache-2.0`) — transitive dependency of `@codecov/vite-plugin` (CI bundle analytics only)',
    '- `@axe-core/playwright`, `axe-core`, `lightningcss` (`MPL-2.0`) — E2E accessibility testing and CSS compilation',
    '- `caniuse-lite` (`CC-BY-4.0`) — build-time PostCSS/Autoprefixer browser support database',
    '',
    `## 6. Distributed Runtime npm Dependencies (${rows.length} packages)`,
    '',
    'SPDX license summary across all distributed runtime packages (100% permissive / Apache-2.0 compatible):',
    '',
    ...summaryLines,
    '',
    '| Package | Version | SPDX License | Author / Publisher | Homepage |',
    '| --- | --- | --- | --- | --- |',
    ...tableRows,
    '',
  ].join('\n');
}

const prodLicenses = readProdLicenses();
const dexieNotice = readFileSync(resolve(ROOT, 'node_modules/dexie/NOTICE'), 'utf8');
const markdown = buildNoticesDocument(prodLicenses, dexieNotice);
writeFileSync(resolve(ROOT, 'THIRD_PARTY_NOTICES.md'), markdown, 'utf8');
console.log(
  `Generated THIRD_PARTY_NOTICES.md (${flattenSortedPackages(prodLicenses).length} runtime packages + Workbox v${WORKBOX_VERSION}).`,
);
