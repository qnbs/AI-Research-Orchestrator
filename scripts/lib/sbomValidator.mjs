/**
 * Fail-closed structural, privacy/path-leak, and hash validators for
 * CycloneDX 1.5 SBOMs, supplementary asset register, and checksum manifests (#496).
 */
import { SBOM_SPEC_VERSION } from './sbomCore.mjs';

const UUID_URN_RE = /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHA256_RE = /^[0-9a-f]{64}$/;
const HEX_HASH_RE = /^[0-9a-f]{64,128}$/;

/** Patterns that indicate host-local paths or secret leaks inside published supply-chain metadata. */
const FORBIDDEN_LEAK_PATTERNS = [
  /\/home\/[^/\s"']+/i,
  /\/Users\/[^/\s"']+/i,
  /[A-Za-z]:\\Users\\/i,
  /file:\/\//i,
  /AIza[0-9A-Za-z_-]{35}/,
  /sk-ant-[0-9A-Za-z_-]{20,}/,
  /ghp_[0-9A-Za-z]{30,}/,
];

function checkLeakedPathsOrSecrets(serialized, label, errors) {
  for (const pattern of FORBIDDEN_LEAK_PATTERNS) {
    if (pattern.test(serialized)) {
      errors.push(`${label} contains forbidden local path or secret pattern (${pattern})`);
    }
  }
}

function validateBomHeader(bom, expectedScope, errors) {
  if (bom.bomFormat !== 'CycloneDX') {
    errors.push(`SBOM (${expectedScope}) bomFormat must be "CycloneDX"`);
  }
  if (bom.specVersion !== SBOM_SPEC_VERSION) {
    errors.push(`SBOM (${expectedScope}) specVersion must be "${SBOM_SPEC_VERSION}"`);
  }
  if (!UUID_URN_RE.test(String(bom.serialNumber ?? ''))) {
    errors.push(`SBOM (${expectedScope}) serialNumber must be a valid urn:uuid`);
  }
}

function validateBomMetadata(bom, expectedScope, errors) {
  const root = bom.metadata?.component;
  if (!root?.name || !root?.version) {
    errors.push(`SBOM (${expectedScope}) missing metadata.component name/version`);
  }
  const props = Array.isArray(bom.metadata?.properties) ? bom.metadata.properties : [];
  const scopeProp = props.find((p) => p?.name === 'aro:scope')?.value;
  if (scopeProp !== expectedScope) {
    errors.push(`SBOM expected aro:scope="${expectedScope}", got "${String(scopeProp)}"`);
  }
  const lockHash = props.find((p) => p?.name === 'aro:lockfileSha256')?.value;
  if (!SHA256_RE.test(String(lockHash ?? ''))) {
    errors.push(`SBOM (${expectedScope}) missing valid aro:lockfileSha256 digest`);
  }
}

function validateComponentHashes(comp, expectedScope, errors) {
  const hashes = Array.isArray(comp.hashes) ? comp.hashes : [];
  if (comp.type === 'file' && hashes.length === 0) {
    errors.push(`SBOM (${expectedScope}) file component ${comp.name} missing SHA-256 hash`);
  }
  for (const hash of hashes) {
    if (!hash?.alg || !HEX_HASH_RE.test(String(hash?.content ?? ''))) {
      errors.push(`SBOM (${expectedScope}) component ${comp.name} has invalid hash entry`);
    }
  }
}

function validateComponentEntry(comp, expectedScope, errors) {
  if (!comp?.['bom-ref'] || !comp?.name || !comp?.type) {
    errors.push(`SBOM (${expectedScope}) component missing bom-ref/name/type`);
    return;
  }
  if (comp.type === 'library' && !String(comp.purl ?? '').startsWith('pkg:npm/')) {
    errors.push(`SBOM (${expectedScope}) library ${comp.name} missing valid pkg:npm/ purl`);
  }
  validateComponentHashes(comp, expectedScope, errors);
}

function validateBomComponents(bom, expectedScope, errors) {
  const components = Array.isArray(bom.components) ? bom.components : [];
  if (components.length === 0) {
    errors.push(`SBOM (${expectedScope}) components list must not be empty`);
    return;
  }
  for (const comp of components) {
    validateComponentEntry(comp, expectedScope, errors);
  }
}

/**
 * Validates a CycloneDX 1.5 JSON BOM object fail-closed.
 * @param {Record<string, any>} bom
 * @param {'runtime' | 'development' | 'distributed'} expectedScope
 */
export function validateCycloneDxBom(bom, expectedScope) {
  if (!bom || typeof bom !== 'object') {
    return [`SBOM (${expectedScope}) is not a valid JSON object`];
  }
  const errors = [];
  validateBomHeader(bom, expectedScope, errors);
  validateBomMetadata(bom, expectedScope, errors);
  validateBomComponents(bom, expectedScope, errors);
  if (!Array.isArray(bom.dependencies)) {
    errors.push(`SBOM (${expectedScope}) must include a dependencies array`);
  }
  checkLeakedPathsOrSecrets(JSON.stringify(bom), `SBOM (${expectedScope})`, errors);
  return errors;
}

function indexRegisterAssets(assets, errors) {
  const byPath = new Map();
  for (const asset of assets) {
    const valid =
      Boolean(asset?.path) &&
      Boolean(asset?.license) &&
      Boolean(asset?.provenance) &&
      SHA256_RE.test(String(asset?.sha256 ?? ''));
    if (!valid) {
      errors.push(`asset-register.json entry malformed: ${String(asset?.path)}`);
      continue;
    }
    byPath.set(asset.path, asset);
  }
  return byPath;
}

function compareRecordedAssets(byPath, actualPublicHashes, errors) {
  for (const [relPath, liveHash] of Object.entries(actualPublicHashes)) {
    const recorded = byPath.get(relPath);
    if (!recorded) {
      errors.push(`asset-register.json missing tracked asset: ${relPath}`);
    } else if (recorded.sha256 !== liveHash) {
      errors.push(`asset-register.json SHA-256 drift for ${relPath}`);
    }
  }
}

function detectStaleRegisterAssets(byPath, actualPublicHashes, errors) {
  for (const recordedPath of byPath.keys()) {
    if (!(recordedPath in actualPublicHashes)) {
      errors.push(`asset-register.json references non-existent asset: ${recordedPath}`);
    }
  }
}

/**
 * Validates docs/supply-chain/asset-register.json against actual public/ files.
 * @param {Record<string, any>} register
 * @param {Record<string, string>} actualPublicHashes Map of POSIX relative path -> SHA-256 hex
 */
export function validateAssetRegister(register, actualPublicHashes) {
  if (!register || register.schemaVersion !== 1 || !Array.isArray(register.assets)) {
    return ['asset-register.json must declare schemaVersion: 1 and an assets array'];
  }
  const errors = [];
  const byPath = indexRegisterAssets(register.assets, errors);
  compareRecordedAssets(byPath, actualPublicHashes, errors);
  detectStaleRegisterAssets(byPath, actualPublicHashes, errors);
  checkLeakedPathsOrSecrets(JSON.stringify(register), 'asset-register.json', errors);
  return errors;
}

function parseChecksumLines(lines, actualHashes, errors) {
  const seen = new Set();
  for (const line of lines) {
    const match = /^([0-9a-f]{64}) {2}(.+)$/.exec(line);
    if (!match) {
      errors.push(`Malformed checksum line: ${line}`);
      continue;
    }
    const [, digest, relPath] = match;
    seen.add(relPath);
    if (!(relPath in actualHashes)) {
      errors.push(`checksums-sha256.txt lists missing file: ${relPath}`);
    } else if (actualHashes[relPath] !== digest) {
      errors.push(`checksums-sha256.txt digest mismatch for ${relPath}`);
    }
  }
  return seen;
}

/**
 * Validates a sha256sum manifest against actual file digests.
 * @param {string} manifestText
 * @param {Record<string, string>} actualHashes
 */
export function validateChecksumsManifest(manifestText, actualHashes) {
  const lines = String(manifestText ?? '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return ['checksums-sha256.txt must not be empty'];
  }
  const errors = [];
  const seen = parseChecksumLines(lines, actualHashes, errors);
  for (const expectedPath of Object.keys(actualHashes)) {
    if (!seen.has(expectedPath)) {
      errors.push(`checksums-sha256.txt omits file: ${expectedPath}`);
    }
  }
  checkLeakedPathsOrSecrets(manifestText, 'checksums-sha256.txt', errors);
  return errors;
}
