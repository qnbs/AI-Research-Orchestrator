#!/usr/bin/env node
/**
 * Generates reproducible CycloneDX 1.5 JSON SBOMs (runtime, development,
 * distributed), SHA-256 checksums manifest, and (with --update-register)
 * docs/supply-chain/asset-register.json (#496 / WS-30).
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parsePnpmLockfile } from './lib/pnpmLockfile.mjs';
import {
  compareCodeUnits,
  extractCopyrightLine,
  hashLicenseFileText,
  readPackageLicenseFile,
} from './lib/packageLicenseFiles.mjs';
import {
  buildCycloneDxBom,
  buildLockfileDependencyGraph,
  buildNpmPurl,
  collectReachableRuntimePurls,
  formatSha256Checksums,
  indexLockfilePackages,
  integrityToCdxHashes,
  sha256Hex,
  toCycloneDxLicenses,
} from './lib/sbomCore.mjs';
import {
  classifyPublicAsset,
  hashDirectoryFiles,
  isKnownVendoredWorkboxAsset,
  listFilesSorted,
  readPathFlag,
  REPO_ROOT,
} from './lib/sbomFs.mjs';

const GIT_SHA_RE = /^[0-9a-f]{40}$/i;

function canonicalizePath(targetPath) {
  let current = resolve(targetPath);
  const tail = [];
  while (!existsSync(current)) {
    const parent = dirname(current);
    if (parent === current) break;
    tail.unshift(basename(current));
    current = parent;
  }
  const base = existsSync(current) ? realpathSync(current) : current;
  return tail.length > 0 ? join(base, ...tail) : base;
}

function isSameOrInsideDir(candidate, parentDir) {
  const rel = relative(parentDir, candidate);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function assertSafeOutDir(outDir) {
  const canonicalOut = canonicalizePath(outDir);
  const forbiddenInputs = [
    { label: 'dist/', dir: resolve(REPO_ROOT, 'dist') },
    { label: 'public/', dir: resolve(REPO_ROOT, 'public') },
  ];
  for (const { label, dir } of forbiddenInputs) {
    const canonicalDir = canonicalizePath(dir);
    if (isSameOrInsideDir(outDir, dir) || isSameOrInsideDir(canonicalOut, canonicalDir)) {
      throw new Error(`--out-dir must lie outside inventoried input directory ${label}`);
    }
  }
}

function parseCliOptions(argv) {
  const outFlag = readPathFlag(argv, '--out-dir');
  if (outFlag.error) throw new Error(outFlag.error);
  const outDir = outFlag.present
    ? resolve(REPO_ROOT, outFlag.value)
    : resolve(REPO_ROOT, 'dist-sbom');
  assertSafeOutDir(outDir);
  return {
    outDir,
    updateRegister: argv.includes('--update-register'),
    requireDist: argv.includes('--require-dist'),
  };
}

function readGitSha() {
  const envSha = (process.env.GITHUB_SHA ?? '').trim();
  if (GIT_SHA_RE.test(envSha)) return envSha.toLowerCase();
  const gitSha = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  }).trim();
  if (!GIT_SHA_RE.test(gitSha)) {
    throw new Error(`Unable to determine valid 40-char git SHA (got "${gitSha}")`);
  }
  return gitSha.toLowerCase();
}

function resolvePathsForVersion(paths, idx) {
  return Array.isArray(paths) && idx < paths.length ? [paths[idx]] : [];
}

function recordEntryVersions(spdx, entry, byNameVersion) {
  const versions = entry.versions ?? [];
  versions.forEach((version, idx) => {
    const licenseText = readPackageLicenseFile(resolvePathsForVersion(entry.paths, idx));
    byNameVersion.set(`${entry.name}@${version}`, {
      spdx,
      copyright: extractCopyrightLine(licenseText, entry.author),
      licenseFileSha256: hashLicenseFileText(licenseText),
    });
  });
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
      recordEntryVersions(spdx, entry, byNameVersion);
    }
  }
  return byNameVersion;
}

const UNINSTALLED_LICENSE_INFO = Object.freeze({
  spdx: 'NOASSERTION',
  copyright: '',
  licenseFileSha256: '',
});

function buildNpmComponent({ name, version, info, integrity, scope }) {
  const purl = buildNpmPurl(name, version);
  const hashes = integrityToCdxHashes(integrity);
  const licenses = toCycloneDxLicenses(info.spdx);
  const properties = info.licenseFileSha256
    ? [{ name: 'aro:licenseFileSha256', value: info.licenseFileSha256 }]
    : [];
  return {
    type: 'library',
    'bom-ref': purl,
    name,
    version,
    scope,
    purl,
    ...(info.copyright && info.copyright !== 'See package metadata'
      ? { copyright: info.copyright }
      : {}),
    ...(hashes.length > 0 ? { hashes } : {}),
    ...(licenses.length > 0 ? { licenses } : {}),
    ...(properties.length > 0 ? { properties } : {}),
  };
}

function buildVendoredWorkboxComponents(publicHashes) {
  return Object.entries(publicHashes)
    .filter(([relPath]) => isKnownVendoredWorkboxAsset(relPath))
    .sort(([a], [b]) => compareCodeUnits(a, b))
    .map(([relPath, digest]) => ({
      type: 'file',
      'bom-ref': `file:${relPath}`,
      name: relPath,
      scope: 'required',
      hashes: [{ alg: 'SHA-256', content: digest }],
      licenses: toCycloneDxLicenses('MIT'),
    }));
}

function buildScopedComponent(pkgMeta, info, scope) {
  return buildNpmComponent({
    name: pkgMeta.name,
    version: pkgMeta.version,
    info,
    integrity: pkgMeta.integrity,
    scope,
  });
}

function buildInventoryComponents({ licenseMap, lockPackages, shouldIncludePurl, scopeForPurl }) {
  const byKey = new Map();
  for (const [key, pkgMeta] of lockPackages.entries()) {
    if (!shouldIncludePurl(pkgMeta.purl)) continue;
    const info = licenseMap.get(key) ?? UNINSTALLED_LICENSE_INFO;
    byKey.set(key, buildScopedComponent(pkgMeta, info, scopeForPurl(pkgMeta.purl)));
  }
  return [...byKey.values()];
}

function buildRuntimeAndDevComponents({
  prodMap,
  allMap,
  runtimePurls,
  lockPackages,
  publicHashes,
}) {
  const runtimeNpm = buildInventoryComponents({
    licenseMap: prodMap,
    lockPackages,
    shouldIncludePurl: (purl) => runtimePurls.has(purl),
    scopeForPurl: () => 'required',
  });
  const vendoredWorkbox = buildVendoredWorkboxComponents(publicHashes);
  const runtimeComponents = [...runtimeNpm, ...vendoredWorkbox];
  const devComponents = buildInventoryComponents({
    licenseMap: allMap,
    lockPackages,
    shouldIncludePurl: () => true,
    scopeForPurl: (purl) => (runtimePurls.has(purl) ? 'required' : 'excluded'),
  });
  return { runtimeNpm, vendoredWorkbox, runtimeComponents, devComponents };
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

function buildNonFileAssetPolicies() {
  return [
    {
      id: 'typography-system-stacks',
      category: 'fonts',
      status: 'first-party-system-stacks',
      notes: 'External Google Fonts CDN removed in #495; native OS system font stacks only.',
    },
    {
      id: 'inline-react-svg-icons',
      category: 'ui-icons',
      status: 'mixed-first-party-heroicons-mit-lucide-isc',
      notes:
        'UI icons under src/components/icons/ combine first-party SVG components with MIT-licensed Heroicons v2 outline paths (Copyright (c) Tailwind Labs, Inc.; e.g., AcademicCapIcon, BeakerIcon) and ISC-licensed Lucide paths (BrainIcon, CitationIcon, DnaIcon), attributed in THIRD_PARTY_NOTICES.md.',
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
      notes:
        'src/services/nonAi/sampleData.ts contains synthetic educational fixtures only (ADR 0016).',
    },
  ];
}

function buildAssetRegisterDocument(publicHashes) {
  const assets = Object.entries(publicHashes)
    .sort(([a], [b]) => compareCodeUnits(a, b))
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
    nonFileAssetPolicies: buildNonFileAssetPolicies(),
    assets,
  };
}

function writeJson(filePath, data) {
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function handleAbsentDistArtifacts(distBomPath, requireDist, detail) {
  if (requireDist) {
    throw new Error(`--require-dist set but ${detail}. Run pnpm run build first.`);
  }
  rmSync(distBomPath, { force: true });
}

function writeDistributedArtifacts({ baseMeta, outDir, requireDist, checksumEntries }) {
  const distDir = resolve(REPO_ROOT, 'dist');
  const distBomPath = join(outDir, 'sbom-distributed.cdx.json');
  const distComponents = existsSync(distDir) ? buildDistributedComponents(distDir) : [];
  if (distComponents.length === 0) {
    const detail = existsSync(distDir) ? 'dist/ contains no files' : 'dist/ does not exist';
    handleAbsentDistArtifacts(distBomPath, requireDist, detail);
    return;
  }
  const distRootRef = `pkg:npm/${baseMeta.appName}@${baseMeta.appVersion}?scope=distributed`;
  const distBom = buildCycloneDxBom({
    ...baseMeta,
    scope: 'distributed',
    components: distComponents,
    dependencies: [{ ref: distRootRef, dependsOn: distComponents.map((c) => c['bom-ref']) }],
  });
  writeJson(distBomPath, distBom);
  checksumEntries.push({
    path: 'sbom-distributed.cdx.json',
    sha256: sha256Hex(readFileSync(distBomPath)),
  });
  distComponents.forEach((comp) => {
    checksumEntries.push({ path: comp.name, sha256: comp.hashes[0].content });
  });
}

function main() {
  const options = parseCliOptions(process.argv.slice(2));
  const pkg = JSON.parse(readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf8'));
  const lockRaw = readFileSync(resolve(REPO_ROOT, 'pnpm-lock.yaml'), 'utf8');
  const lockObj = parsePnpmLockfile(lockRaw);
  const lockfileSha256 = sha256Hex(lockRaw);
  const gitSha = readGitSha();
  const lockPackages = indexLockfilePackages(lockObj);
  const runtimePurls = collectReachableRuntimePurls(lockObj);
  const prodMap = loadPnpmLicenseMap(true);
  const allMap = loadPnpmLicenseMap(false);
  const publicHashes = hashDirectoryFiles(resolve(REPO_ROOT, 'public'), 'public');

  if (options.updateRegister) {
    const registerDir = resolve(REPO_ROOT, 'docs/supply-chain');
    mkdirSync(registerDir, { recursive: true });
    writeJson(
      resolve(registerDir, 'asset-register.json'),
      buildAssetRegisterDocument(publicHashes),
    );
    console.log(
      `Updated docs/supply-chain/asset-register.json (${Object.keys(publicHashes).length} tracked public/ assets).`,
    );
  }

  mkdirSync(options.outDir, { recursive: true });
  const { runtimeNpm, vendoredWorkbox, runtimeComponents, devComponents } =
    buildRuntimeAndDevComponents({ prodMap, allMap, runtimePurls, lockPackages, publicHashes });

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
    dependencies: buildLockfileDependencyGraph(lockObj, {
      rootRef: runtimeRootRef,
      includedPurls: new Set(runtimeNpm.map((c) => c['bom-ref'])),
      extraRootRefs: vendoredWorkbox.map((c) => c['bom-ref']),
      includeDev: false,
    }),
  });
  const runtimePath = join(options.outDir, 'sbom-runtime.cdx.json');
  writeJson(runtimePath, runtimeBom);

  const devRootRef = `pkg:npm/${pkg.name}@${pkg.version}?scope=development`;
  const devBom = buildCycloneDxBom({
    ...baseMeta,
    scope: 'development',
    components: devComponents,
    dependencies: buildLockfileDependencyGraph(lockObj, {
      rootRef: devRootRef,
      includedPurls: new Set(devComponents.map((c) => c['bom-ref'])),
      includeDev: true,
    }),
  });
  const devPath = join(options.outDir, 'sbom-development.cdx.json');
  writeJson(devPath, devBom);

  const checksumEntries = [
    { path: 'pnpm-lock.yaml', sha256: lockfileSha256 },
    { path: 'sbom-runtime.cdx.json', sha256: sha256Hex(readFileSync(runtimePath)) },
    { path: 'sbom-development.cdx.json', sha256: sha256Hex(readFileSync(devPath)) },
  ];

  writeDistributedArtifacts({
    baseMeta,
    outDir: options.outDir,
    requireDist: options.requireDist,
    checksumEntries,
  });

  writeFileSync(
    join(options.outDir, 'checksums-sha256.txt'),
    formatSha256Checksums(checksumEntries),
    'utf8',
  );
  console.log(
    `generate-sbom OK (runtime=${runtimeComponents.length}, development=${devComponents.length}, checksums=${checksumEntries.length}).`,
  );
}

try {
  main();
} catch (err) {
  console.error(`generate-sbom FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
