/**
 * Fail-closed validators for docs/supply-chain/asset-register.json and
 * sha256sum checksum manifests (#496 / WS-30).
 */
import { compareCodeUnits } from './sbomCore.mjs';
import { checkLeakedPathsOrSecrets } from './sbomLeakCheck.mjs';

const SHA256_RE = /^[0-9a-f]{64}$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidRegisterAsset(asset) {
  if (!isPlainObject(asset)) return false;
  return (
    isNonEmptyString(asset.path) &&
    isNonEmptyString(asset.license) &&
    isNonEmptyString(asset.provenance) &&
    SHA256_RE.test(String(asset.sha256 ?? ''))
  );
}

function indexRegisterAssets(assets, errors) {
  const byPath = new Map();
  for (const asset of assets) {
    if (!isValidRegisterAsset(asset)) {
      errors.push(`asset-register.json entry malformed: ${String(asset?.path)}`);
      continue;
    }
    if (byPath.has(asset.path)) {
      errors.push(`asset-register.json contains duplicate path: ${asset.path}`);
      continue;
    }
    byPath.set(asset.path, asset);
  }
  return byPath;
}

function isValidPolicyEntry(policy) {
  if (!isPlainObject(policy)) return false;
  return (
    isNonEmptyString(policy.id) &&
    isNonEmptyString(policy.category) &&
    isNonEmptyString(policy.status) &&
    isNonEmptyString(policy.notes)
  );
}

function validateNonFileAssetPolicies(policies, errors) {
  if (!Array.isArray(policies) || policies.length === 0) {
    errors.push('asset-register.json must include a non-empty nonFileAssetPolicies array');
    return;
  }
  for (const policy of policies) {
    if (!isValidPolicyEntry(policy)) {
      errors.push(`asset-register.json policy entry malformed: ${String(policy?.id)}`);
    }
  }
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
    if (!Object.hasOwn(actualPublicHashes, recordedPath)) {
      errors.push(`asset-register.json references non-existent asset: ${recordedPath}`);
    }
  }
}

function hasRegisterEnvelope(register) {
  return isPlainObject(register) && register.schemaVersion === 1 && Array.isArray(register.assets);
}

/**
 * Validates docs/supply-chain/asset-register.json against actual public/ files.
 * @param {unknown} register
 * @param {Record<string, string>} actualPublicHashes Map of POSIX relative path -> SHA-256 hex
 * @returns {string[]}
 */
export function validateAssetRegister(register, actualPublicHashes) {
  if (!hasRegisterEnvelope(register)) {
    return ['asset-register.json must declare schemaVersion: 1 and an assets array'];
  }
  const errors = [];
  validateNonFileAssetPolicies(register.nonFileAssetPolicies, errors);
  const byPath = indexRegisterAssets(register.assets, errors);
  compareRecordedAssets(byPath, actualPublicHashes, errors);
  detectStaleRegisterAssets(byPath, actualPublicHashes, errors);
  checkLeakedPathsOrSecrets(register, 'asset-register.json', errors);
  return errors;
}

function validateChecksumLineOrder(relPath, prevPath, seen, errors) {
  if (seen.has(relPath)) {
    errors.push(`checksums-sha256.txt contains duplicate path: ${relPath}`);
    return prevPath;
  }
  if (prevPath !== null && compareCodeUnits(prevPath, relPath) > 0) {
    errors.push(`checksums-sha256.txt is not in canonical lexical order at: ${relPath}`);
  }
  seen.add(relPath);
  return relPath;
}

function checkChecksumDigest(relPath, digest, actualHashes, errors) {
  if (!Object.hasOwn(actualHashes, relPath)) {
    errors.push(`checksums-sha256.txt lists missing file: ${relPath}`);
  } else if (actualHashes[relPath] !== digest) {
    errors.push(`checksums-sha256.txt digest mismatch for ${relPath}`);
  }
}

function parseChecksumLines(lines, actualHashes, errors) {
  const seen = new Set();
  let prevPath = null;
  for (const line of lines) {
    const match = /^([0-9a-f]{64}) {2}(.+)$/.exec(line);
    if (!match) {
      errors.push(`Malformed checksum line: ${line}`);
      continue;
    }
    const [, digest, relPath] = match;
    prevPath = validateChecksumLineOrder(relPath, prevPath, seen, errors);
    checkChecksumDigest(relPath, digest, actualHashes, errors);
  }
  return seen;
}

/**
 * Validates a sha256sum manifest for format, canonical order, uniqueness,
 * completeness, live digests, and absence of path/secret leaks.
 * @param {string} manifestText
 * @param {Record<string, string>} actualHashes
 * @returns {string[]}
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
