#!/usr/bin/env node
/**
 * Deterministically generates Prettier-formatted THIRD_PARTY_NOTICES.md from
 * installed production dependencies, package copyright/license files, and
 * vendored static runtime assets (#495).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import prettier from 'prettier';
import { WORKBOX_VERSION, WORKBOX_MODULES } from './lib/workboxCopy.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readProdLicenses() {
  const raw = execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(raw);
}

function escapeCell(value) {
  const text = String(value ?? '—')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
  return text || '—';
}

function readPackageLicenseFile(pkgPaths) {
  for (const dir of pkgPaths ?? []) {
    if (!existsSync(dir)) continue;
    const match = readdirSync(dir)
      .slice()
      .sort((a, b) => a.localeCompare(b))
      .find((name) => /^licen[cs]e(\.(md|txt))?$/i.test(name));
    if (match) {
      return readFileSync(join(dir, match), 'utf8');
    }
  }
  return '';
}

function extractCopyrightLine(licenseText, fallbackAuthor) {
  for (const rawLine of licenseText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (/^copyright\b/i.test(line)) {
      return line.slice(0, 140);
    }
  }
  return fallbackAuthor || 'See package metadata';
}

function flattenSortedPackages(prodLicenses) {
  const rows = [];
  for (const [license, entries] of Object.entries(prodLicenses)) {
    for (const entry of entries) {
      const licenseText = readPackageLicenseFile(entry.paths);
      rows.push({
        name: entry.name,
        version: (entry.versions ?? []).join(', ') || 'unknown',
        license,
        copyright: extractCopyrightLine(licenseText, entry.author),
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

function buildWorkboxSection(workboxLicenseText) {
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
    '',
    '```text',
    workboxLicenseText.trim(),
    '```',
  ].join('\n');
}

function buildStandardLicenseAppendix() {
  return [
    '## 7. Standard Permissive License Texts for Bundled Runtime Packages',
    '',
    'The distributed bundle (`dist/`) combines packages licensed under MIT, ISC, BSD-3-Clause, Apache-2.0, 0BSD, Zlib, and Unlicense. Full Apache-2.0 text is distributed alongside this file in [`LICENSE`](./LICENSE). Standard permissive texts applicable to the packages listed above follow:',
    '',
    '### MIT License',
    '',
    '```text',
    'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
    '',
    'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
    '',
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
    '```',
    '',
    '### ISC License',
    '',
    '```text',
    'Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.',
    '',
    'THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.',
    '```',
    '',
    '### BSD 3-Clause License',
    '',
    '```text',
    'Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:',
    '1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.',
    '2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.',
    '3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.',
    '',
    'THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.',
    '```',
  ].join('\n');
}

function buildNoticesDocument(prodLicenses, dexieNotice, workboxLicense) {
  const rows = flattenSortedPackages(prodLicenses);
  const summaryLines = buildSummaryLines(prodLicenses);
  const tableRows = rows.map(
    (r) =>
      `| \`${escapeCell(r.name)}\` | \`${escapeCell(r.version)}\` | \`${escapeCell(r.license)}\` | ${escapeCell(r.copyright)} | ${escapeCell(r.homepage)} |`,
  );

  return [
    '# Third-Party Notices and Attribution',
    '',
    '> Generated deterministically by `pnpm run notices:generate` (`scripts/generate-third-party-notices.mjs`).',
    '> Verified in CI by `pnpm run check:licenses` (`scripts/check-license-compliance.mjs`) and copied into `dist/` by `pnpm run build`.',
    '',
    '## 1. Project License and Historical Grants',
    '',
    '- **Project license:** [Apache License, Version 2.0](./LICENSE) (`Copyright 2024-2026 qnbs`).',
    '- **Prior MIT grants:** Tagged releases through `v0.4.7` were distributed under the MIT License. Relicensing subsequent development to Apache-2.0 preserves and does not revoke prior MIT grants on earlier releases.',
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
    buildWorkboxSection(workboxLicense),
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
    'Except for the self-hosted `workbox-*` modules explicitly documented in the Vendored Static Runtime Assets section above, development, test, and build-time packages in `devDependencies` are **not bundled into `dist/`** or distributed to end users. For supply-chain transparency, notable non-permissive licenses present strictly in non-distributed dev/build tooling include:',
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
    '| Package | Version | SPDX License | Copyright / Author | Homepage |',
    '| --- | --- | --- | --- | --- |',
    ...tableRows,
    '',
    buildStandardLicenseAppendix(),
    '',
  ].join('\n');
}

const prodLicenses = readProdLicenses();
const dexieNotice = readFileSync(resolve(ROOT, 'node_modules/dexie/NOTICE'), 'utf8');
const workboxLicense = readFileSync(resolve(ROOT, 'node_modules/workbox-core/LICENSE'), 'utf8');
const rawMarkdown = buildNoticesDocument(prodLicenses, dexieNotice, workboxLicense);
const prettierConfig = (await prettier.resolveConfig(resolve(ROOT, 'THIRD_PARTY_NOTICES.md'))) ?? {};
const formattedMarkdown = await prettier.format(rawMarkdown, {
  ...prettierConfig,
  filepath: resolve(ROOT, 'THIRD_PARTY_NOTICES.md'),
});
writeFileSync(resolve(ROOT, 'THIRD_PARTY_NOTICES.md'), formattedMarkdown, 'utf8');
console.log(
  `Generated THIRD_PARTY_NOTICES.md (${flattenSortedPackages(prodLicenses).length} runtime packages + Workbox v${WORKBOX_VERSION}).`,
);
