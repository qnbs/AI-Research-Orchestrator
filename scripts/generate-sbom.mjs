#!/usr/bin/env node
/**
 * Generates reproducible CycloneDX 1.5 JSON SBOMs (runtime, development,
 * distributed), SHA-256 checksums manifest, and (with --update-register)
 * docs/supply-chain/asset-register.json (#496 / WS-30).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';
import {
  buildCycloneDxBom,
  buildNpmPurl,
  formatSha256Checksums,
  integrityToCdxHashes,
  parsePnpmPackageKey,
  sha256Hex,
  toCycloneDxLicenses,
} from './lib/sbomCore.mjs';
import { classifyPublicAsset, hashDirectoryFiles, listFilesSorted, REPO_ROOT } from './lib/sbomFs.mjs';

function parseCliOptions(argv) {
  const outIdx = argv.indexOf('--out-dir');
  const outDir = outIdx >= 0 && argv[outIdx + 1] ? resolve(REPO_ROOT, argv[outIdx + 1]) : resolve(REPO_ROOT, 'dist-sbom');
  return {
    outDir,
    updateRegister: argv.includes('--update-register'),
    requireDist: argv.includes('--require-dist'),
  };
}

function readGitSha() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.trim();
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function loadPnpmLicenseMap(prodOnly) {
  const args = prodOnly ? ['licenses', 'list', '--prod', '--json'] : ['licenses', 'list', '--json'];
  const raw = execFileSync('pnpm', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  const parsed = JSON.parse(raw);
  const byNameVersion = new Map();
  for (const [spdx, entries] of Object.entries(parsed)) {
    for (const entry of entries) {
      for (const version of entry.versions ?? []) {
        byNameVersion.set(`${entry.name}@${version}`, {
          spdx,
          author: entry.author || '',
          homepage: entry.homepage || '',
        });
      }
    }
  }
  return byNameVersion;
}

function indexLockfileIntegrities(lockObj) {
  const map = new Map();
  for (const [pkgKey, meta] of Object.entries(lockObj?.packages ?? {})) {
    const { name, version } = parsePnpmPackageKey(pkgKey);
    const integrity = meta?.resolution?.integrity;
    if (integrity && !map.has(`${name}@${version}`)) {
      map.set(`${name}@${version}`, integrity);
    }
  }
  return map;
}

function buildNpmComponent({ name, version, spdx, integrity, scope }) {
  const purl = buildNpmPurl(name, version);
  const hashes = integrityToCdxHashes(integrity);
  const licenses = toCycloneDxLicenses(spdx);
  return {
    type: 'library',
    'bom-ref': purl,
    name,
    version,
    scope,
    purl,
    ...(hashes.length > 0 ? { hashes } : {}),
    ...(licenses.length > 0 ? { licenses } : {}),
  };
}

function buildVendoredWorkboxComponents(publicHashes) {
  return Object.entries(publicHashes)
    .filter(([relPath]) => relPath.startsWith('public/workbox-v'))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([relPath, digest]) => ({
      type: 'file',
      'bom-ref': `file:${relPath}`,
      name: relPath,
      scope: 'required',
      hashes: [{ alg: 'SHA-256', content: digest }],
      licenses: toCycloneDxLicenses('MIT'),
    }));
}

function buildRuntimeAndDevComponents({ prodMap, allMap, integrities, publicHashes }) {
  const runtimeComponents = [];
  for (const [key, info] of prodMap.entries()) {
    const { name, version } = parsePnpmPackageKey(key);
    runtimeComponents.push(
      buildNpmComponent({ name, version, spdx: info.spdx, integrity: integrities.get(key), scope: 'required' }),
    );
  }
  runtimeComponents.push(...buildVendoredWorkboxComponents(publicHashes));

  const devComponents = [];
  for (const [key, info] of allMap.entries()) {
    const { name, version } = parsePnpmPackageKey(key);
    const scope = prodMap.has(key) ? 'required' : 'excluded';
    devComponents.push(
      buildNpmComponent({ name, version, spdx: info.spdx, integrity: integrities.get(key), scope }),
    );
  }
  return { runtimeComponents, devComponents };
}

function buildDistributedComponents(distDir) {
  const files = listFilesSorted(distDir);
  return files.map((rel) => {
    const fullPath = join(distDir, rel);
    const digest = sha256Hex(readFileSync(fullPath));
    const size = statSync(fullPath).size;
    return {
      type: 'file',
      'bom-ref': `file:dist/${rel}`,
      name: `dist/${rel}`,
      scope: 'required',
      hashes: [{ alg: 'SHA-256', content: digest }],
      properties: [{ name: 'aro:bytes', value: String(size) }],
    };
  });
}

function buildAssetRegisterDocument(publicHashes) {
  const assets = Object.entries(publicHashes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([relPath, digest]) => ({
      path: relPath,
      ...classifyPublicAsset(relPath),
      distributedInBuild: true,
      sha256: digest,
    }));
  return {
    schemaVersion: 1,
    description:
      'Supplementary machine-readable register of non-package static and runtime assets for AI Research Orchestrator (#496).',
    nonFileAssetPolicies: [
      {
        id: 'typography-system-stacks',
        category: 'fonts',
        status: 'first-party-system-stacks',
        notes: 'External Google Fonts CDN removed in #495; native OS system font stacks only.',
      },
      {
        id: 'inline-react-svg-icons',
        category: 'ui-icons',
        status: 'first-party-original',
        notes: 'All UI icons under src/components/icons/ are first-party inline SVG components.',
      },
      {
        id: 'pdf-standard-14-fonts',
        category: 'export-fonts',
        status: 'pdf-standard-14-builtin',
        notes: 'PDF exports use built-in PDF Standard-14 Helvetica without embedded font binaries.',
      },
      {
        id: 'synthetic-demo-corpus',
        category: 'example-fixtures',
        status: 'first-party-synthetic',
        notes: 'src/services/nonAi/sampleData.ts contains synthetic educational fixtures only (ADR 0016).',
      },
    ],
    assets,
  };
}

function writeJson(filePath, data) {
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

const options = parseCliOptions(process.argv.slice(2));
const pkg = JSON.parse(readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf8'));
const lockRaw = readFileSync(resolve(REPO_ROOT, 'pnpm-lock.yaml'), 'utf8');
const lockfileSha256 = sha256Hex(lockRaw);
const gitSha = readGitSha();
const integrities = indexLockfileIntegrities(yaml.load(lockRaw));
const prodMap = loadPnpmLicenseMap(true);
const allMap = loadPnpmLicenseMap(false);
const publicHashes = hashDirectoryFiles(resolve(REPO_ROOT, 'public'), 'public');

if (options.updateRegister) {
  const registerDir = resolve(REPO_ROOT, 'docs/supply-chain');
  mkdirSync(registerDir, { recursive: true });
  writeJson(resolve(registerDir, 'asset-register.json'), buildAssetRegisterDocument(publicHashes));
  console.log(`Updated docs/supply-chain/asset-register.json (${Object.keys(publicHashes).length} tracked public/ assets).`);
}

mkdirSync(options.outDir, { recursive: true });
const { runtimeComponents, devComponents } = buildRuntimeAndDevComponents({
  prodMap,
  allMap,
  integrities,
  publicHashes,
});

const baseMeta = {
  appName: pkg.name,
  appVersion: pkg.version,
  appLicense: pkg.license ?? 'Apache-2.0',
  gitSha,
  lockfileSha256,
};

const runtimeRootRef = `pkg:npm/${pkg.name}@${pkg.version}?scope=runtime`;
const runtimeBom = buildCycloneDxBom({
  ...baseMeta,
  scope: 'runtime',
  components: runtimeComponents,
  dependencies: [{ ref: runtimeRootRef, dependsOn: runtimeComponents.map((c) => c['bom-ref']) }],
});
writeJson(join(options.outDir, 'sbom-runtime.cdx.json'), runtimeBom);

const devRootRef = `pkg:npm/${pkg.name}@${pkg.version}?scope=development`;
const devBom = buildCycloneDxBom({
  ...baseMeta,
  scope: 'development',
  components: devComponents,
  dependencies: [{ ref: devRootRef, dependsOn: devComponents.map((c) => c['bom-ref']) }],
});
writeJson(join(options.outDir, 'sbom-development.cdx.json'), devBom);

const checksumEntries = [
  { path: 'pnpm-lock.yaml', sha256: lockfileSha256 },
  { path: 'sbom-runtime.cdx.json', sha256: sha256Hex(readFileSync(join(options.outDir, 'sbom-runtime.cdx.json'))) },
  { path: 'sbom-development.cdx.json', sha256: sha256Hex(readFileSync(join(options.outDir, 'sbom-development.cdx.json'))) },
];

const distDir = resolve(REPO_ROOT, 'dist');
if (existsSync(distDir)) {
  const distComponents = buildDistributedComponents(distDir);
  const distRootRef = `pkg:npm/${pkg.name}@${pkg.version}?scope=distributed`;
  const distBom = buildCycloneDxBom({
    ...baseMeta,
    scope: 'distributed',
    components: distComponents,
    dependencies: [{ ref: distRootRef, dependsOn: distComponents.map((c) => c['bom-ref']) }],
  });
  const distBomPath = join(options.outDir, 'sbom-distributed.cdx.json');
  writeJson(distBomPath, distBom);
  checksumEntries.push({ path: 'sbom-distributed.cdx.json', sha256: sha256Hex(readFileSync(distBomPath)) });
  for (const comp of distComponents) {
    checksumEntries.push({ path: comp.name, sha256: comp.hashes[0].content });
  }
} else if (options.requireDist) {
  console.error('generate-sbom FAILED: --require-dist set but dist/ does not exist. Run pnpm run build first.');
  process.exit(1);
}

writeFileSync(join(options.outDir, 'checksums-sha256.txt'), formatSha256Checksums(checksumEntries), 'utf8');
console.log(
  `generate-sbom OK (runtime=${runtimeComponents.length}, development=${devComponents.length}, checksums=${checksumEntries.length}).`,
);
