/**
 * Pure deterministic CycloneDX 1.5 SBOM, lockfile dependency graph, and
 * SHA-256 checksum manifest builders (#496 / WS-30).
 */
import { createHash } from 'node:crypto';
import parseSpdx from 'spdx-expression-parse';
import { compareCodeUnits } from './packageLicenseFiles.mjs';

export { compareCodeUnits };
export const SBOM_SPEC_VERSION = '1.5';
export const SBOM_GENERATOR_NAME = 'ai-research-orchestrator-sbom-generator';
export const SBOM_GENERATOR_VERSION = '1.1.0';

const SENTINEL_LICENSES = new Set(['NOASSERTION', 'NONE']);

/** @param {string | Buffer} data */
export function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}

/**
 * Splits a pnpm-lock.yaml v9 package key (`@scope/pkg@1.2.3` or `pkg@1.2.3`)
 * into `{ name, version }`. Strips any peer-dependency suffix `(react@...)`.
 * @param {string} rawKey
 */
export function parsePnpmPackageKey(rawKey) {
  const withoutPeers = String(rawKey).replace(/\(.*$/, '');
  const trimmed = withoutPeers.startsWith('/') ? withoutPeers.slice(1) : withoutPeers;
  const splitIdx = trimmed.lastIndexOf('@');
  if (splitIdx <= 0) {
    return { name: trimmed, version: '0.0.0' };
  }
  return {
    name: trimmed.slice(0, splitIdx),
    version: trimmed.slice(splitIdx + 1),
  };
}

/**
 * Builds a canonical Package URL (purl) for an npm package.
 * @param {string} name
 * @param {string} version
 */
export function buildNpmPurl(name, version) {
  const encodedName = name.startsWith('@') ? `%40${name.slice(1)}` : name;
  return `pkg:npm/${encodedName}@${encodeURIComponent(version)}`;
}

/**
 * Converts an SRI integrity string (`sha512-...`, `sha384-...`, or `sha256-...`)
 * into CycloneDX hash objects (`[{ alg, content }]`).
 * @param {string | undefined} integrity
 */
export function integrityToCdxHashes(integrity) {
  if (!integrity || typeof integrity !== 'string') return [];
  const match = /^(sha512|sha384|sha256)-([A-Za-z0-9+/=]+)$/.exec(integrity.trim());
  if (!match) return [];
  const algMap = { sha512: 'SHA-512', sha384: 'SHA-384', sha256: 'SHA-256' };
  const hex = Buffer.from(match[2], 'base64').toString('hex');
  return [{ alg: algMap[match[1]], content: hex }];
}

/**
 * Derives a deterministic RFC-4122-shaped `urn:uuid:...` from content seed
 * so identical lockfile/build inputs produce byte-for-byte reproducible SBOMs.
 * @param {string} seed
 */
export function deterministicUrnUuid(seed) {
  const hex = sha256Hex(seed).slice(0, 32);
  const part3 = `5${hex.slice(13, 16)}`;
  const variantNibble = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const part4 = `${variantNibble}${hex.slice(17, 20)}`;
  return `urn:uuid:${hex.slice(0, 8)}-${hex.slice(8, 12)}-${part3}-${part4}-${hex.slice(20, 32)}`;
}

function classifyValidSpdx(trimmed) {
  try {
    const parsed = parseSpdx(trimmed);
    const isSimpleId = Boolean(parsed.license) && !parsed.plus && !parsed.exception;
    return isSimpleId ? [{ license: { id: trimmed } }] : [{ expression: trimmed }];
  } catch {
    return [{ license: { name: trimmed } }];
  }
}

/**
 * Normalizes a license string into a schema-valid CycloneDX 1.5 `licenses`
 * array without fabricating SPDX claims.
 * Preserves explicit `NOASSERTION` vs `NONE` sentinels and routes non-SPDX
 * strings (e.g. `UNLICENSED`, `SEE LICENSE IN LICENSE`) to `license.name`.
 * @param {string | undefined} spdx
 */
export function toCycloneDxLicenses(spdx) {
  const trimmed = String(spdx ?? '').trim();
  const upper = trimmed.toUpperCase();
  if (!trimmed || upper === 'UNKNOWN') {
    return [{ license: { name: 'NOASSERTION' } }];
  }
  if (SENTINEL_LICENSES.has(upper)) {
    return [{ license: { name: upper } }];
  }
  return classifyValidSpdx(trimmed);
}

function resolveSnapshotDepPurl(depName, depVersionSpec, includedPurls) {
  const cleanSpec = String(depVersionSpec).replace(/\(.*$/, '').replace(/^npm:/, '');
  const atIdx = cleanSpec.lastIndexOf('@');
  const candidate =
    atIdx > 0
      ? buildNpmPurl(cleanSpec.slice(0, atIdx), cleanSpec.slice(atIdx + 1))
      : buildNpmPurl(depName, cleanSpec);
  return includedPurls.has(candidate) ? candidate : null;
}

function extractDepVersion(meta) {
  return typeof meta === 'string' ? meta : meta?.version;
}

function addResolvedDepsFromSection(section, includedPurls, targetSet, excludePurl = '') {
  if (!section) return;
  for (const [depName, meta] of Object.entries(section)) {
    const version = extractDepVersion(meta);
    if (!version) continue;
    const purl = resolveSnapshotDepPurl(depName, version, includedPurls);
    if (purl && purl !== excludePurl) targetSet.add(purl);
  }
}

function collectDirectRootDeps(importer, includeDev, includedPurls) {
  const deps = new Set();
  const sections = [importer?.dependencies, importer?.optionalDependencies];
  if (includeDev) {
    sections.push(
      importer?.devDependencies,
      importer?.configDependencies,
      importer?.packageManagerDependencies,
    );
  }
  sections.forEach((sec) => addResolvedDepsFromSection(sec, includedPurls, deps));
  return [...deps].sort(compareCodeUnits);
}

function addSnapshotNodeEdges(snapKey, snapMeta, includedPurls, edges) {
  const { name, version } = parsePnpmPackageKey(snapKey);
  const sourcePurl = buildNpmPurl(name, version);
  const targetSet = edges.get(sourcePurl);
  if (!targetSet) return;
  addResolvedDepsFromSection(snapMeta?.dependencies, includedPurls, targetSet, sourcePurl);
  addResolvedDepsFromSection(snapMeta?.optionalDependencies, includedPurls, targetSet, sourcePurl);
}

function collectSnapshotEdges(snapshots, includedPurls) {
  const edges = new Map();
  includedPurls.forEach((purl) => edges.set(purl, new Set()));
  for (const [snapKey, snapMeta] of Object.entries(snapshots ?? {})) {
    addSnapshotNodeEdges(snapKey, snapMeta, includedPurls, edges);
  }
  return edges;
}

/**
 * Indexes every package declared in `pnpm-lock.yaml` `packages` by `name@version`.
 * @param {Record<string, any>} lockObj
 * @returns {Map<string, { name: string; version: string; purl: string; integrity: string | undefined }>}
 */
export function indexLockfilePackages(lockObj) {
  const map = new Map();
  for (const [pkgKey, meta] of Object.entries(lockObj?.packages ?? {})) {
    const { name, version } = parsePnpmPackageKey(pkgKey);
    const key = `${name}@${version}`;
    if (!map.has(key)) {
      map.set(key, {
        name,
        version,
        purl: buildNpmPurl(name, version),
        integrity: meta?.resolution?.integrity,
      });
    }
  }
  return map;
}

function enqueueUnvisited(purls, visited, queue) {
  purls.forEach((purl) => {
    if (!visited.has(purl)) {
      visited.add(purl);
      queue.push(purl);
    }
  });
}

/**
 * Computes the set of npm purls reachable from `importers['.']` production
 * `dependencies` and `optionalDependencies` across `pnpm-lock.yaml` snapshots.
 * @param {Record<string, any>} lockObj
 * @returns {Set<string>}
 */
export function collectReachableRuntimePurls(lockObj) {
  const allPackages = indexLockfilePackages(lockObj);
  const allPurls = new Set([...allPackages.values()].map((p) => p.purl));
  const importer = lockObj?.importers?.['.'] ?? {};
  const seeds = collectDirectRootDeps(importer, false, allPurls);
  const edges = collectSnapshotEdges(lockObj?.snapshots, allPurls);
  const visited = new Set(seeds);
  const queue = [...seeds];
  while (queue.length > 0) {
    const current = queue.shift();
    enqueueUnvisited(edges.get(current) ?? [], visited, queue);
  }
  return visited;
}

/**
 * Builds package-to-package CycloneDX `dependencies` entries from pnpm-lock.yaml
 * v9 `importers['.']` and `snapshots`, preserving the root edge plus any extra
 * root-attached file refs (such as vendored Workbox files).
 * @param {Record<string, any>} lockObj
 * @param {{ rootRef: string; includedPurls: Set<string>; extraRootRefs?: string[]; includeDev: boolean }} options
 */
export function buildLockfileDependencyGraph(lockObj, options) {
  const importer = lockObj?.importers?.['.'] ?? {};
  const rootDeps = new Set([
    ...collectDirectRootDeps(importer, options.includeDev, options.includedPurls),
    ...(options.extraRootRefs ?? []),
  ]);
  const edges = collectSnapshotEdges(lockObj?.snapshots, options.includedPurls);
  const result = [{ ref: options.rootRef, dependsOn: [...rootDeps].sort(compareCodeUnits) }];
  for (const [ref, targets] of edges.entries()) {
    result.push({ ref, dependsOn: [...targets].sort(compareCodeUnits) });
  }
  return result.sort((a, b) => compareCodeUnits(a.ref, b.ref));
}

/**
 * Builds a deterministic CycloneDX 1.5 JSON BOM object using locale-independent
 * code-unit sorting.
 * @param {{
 *   scope: 'runtime' | 'development' | 'distributed';
 *   appName: string;
 *   appVersion: string;
 *   appLicense: string;
 *   gitSha: string;
 *   lockfileSha256: string;
 *   components: Array<Record<string, unknown>>;
 *   dependencies: Array<{ ref: string; dependsOn: string[] }>;
 * }} options
 */
export function buildCycloneDxBom(options) {
  const sortedComponents = [...options.components].sort((a, b) =>
    compareCodeUnits(String(a['bom-ref'] ?? ''), String(b['bom-ref'] ?? '')),
  );
  const sortedDeps = [...options.dependencies]
    .map((entry) => ({
      ref: entry.ref,
      dependsOn: [...new Set(entry.dependsOn)].sort(compareCodeUnits),
    }))
    .sort((a, b) => compareCodeUnits(a.ref, b.ref));

  const rootRef = `pkg:npm/${options.appName}@${options.appVersion}?scope=${options.scope}`;
  const seedPayload = JSON.stringify({
    scope: options.scope,
    appName: options.appName,
    appVersion: options.appVersion,
    gitSha: options.gitSha,
    lockfileSha256: options.lockfileSha256,
    components: sortedComponents,
    dependencies: sortedDeps,
  });

  return {
    bomFormat: 'CycloneDX',
    specVersion: SBOM_SPEC_VERSION,
    serialNumber: deterministicUrnUuid(seedPayload),
    version: 1,
    metadata: {
      tools: {
        components: [
          {
            type: 'application',
            name: SBOM_GENERATOR_NAME,
            version: SBOM_GENERATOR_VERSION,
          },
        ],
      },
      component: {
        type: 'application',
        'bom-ref': rootRef,
        name: options.appName,
        version: options.appVersion,
        licenses: toCycloneDxLicenses(options.appLicense),
      },
      properties: [
        { name: 'aro:scope', value: options.scope },
        { name: 'aro:gitSha', value: options.gitSha },
        { name: 'aro:lockfileSha256', value: options.lockfileSha256 },
      ],
    },
    components: sortedComponents,
    dependencies: sortedDeps,
  };
}

/**
 * Formats a canonically sorted sha256sum-compatible manifest (`<sha256>  <relPath>`).
 * @param {Array<{ path: string; sha256: string }>} entries
 */
export function formatSha256Checksums(entries) {
  return (
    [...entries]
      .sort((a, b) => compareCodeUnits(a.path, b.path))
      .map((entry) => `${entry.sha256}  ${entry.path}`)
      .join('\n') + '\n'
  );
}
