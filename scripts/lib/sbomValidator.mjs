/**
 * Fail-closed structural, CycloneDX 1.5 schema, provenance, privacy/path-leak,
 * and digest validators for SBOMs, asset register, and checksum manifests (#496).
 */
import { SBOM_GENERATOR_NAME, SBOM_GENERATOR_VERSION, SBOM_SPEC_VERSION } from './sbomCore.mjs';
import { checkLeakedPathsOrSecrets } from './sbomLeakCheck.mjs';
import { validateAssetRegister, validateChecksumsManifest } from './sbomManifestValidator.mjs';
import { validateCycloneDx15Schema } from './sbomSchemaValidator.mjs';

export { validateAssetRegister, validateChecksumsManifest };

const UUID_URN_RE = /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const GIT_SHA_RE = /^[0-9a-f]{40}$/i;
const SHA256_RE = /^[0-9a-f]{64}$/;
const LOWER_HEX_RE = /^[0-9a-f]+$/;

const SUPPORTED_HASH_LENGTHS = Object.freeze({
  'SHA-256': 64,
  'SHA-384': 96,
  'SHA-512': 128,
});

const ALLOWED_COMPONENT_SCOPES = Object.freeze({
  runtime: new Set(['required']),
  development: new Set(['required', 'excluded']),
  distributed: new Set(['required']),
});

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function assertRule(ok, message, errors) {
  if (!ok) errors.push(message);
}

function getMetadataProp(bom, name) {
  const props = Array.isArray(bom.metadata?.properties) ? bom.metadata.properties : [];
  return props.find((p) => p?.name === name)?.value;
}

function validateBomHeader(bom, expectedScope, errors) {
  assertRule(
    bom.bomFormat === 'CycloneDX',
    `SBOM (${expectedScope}) bomFormat must be "CycloneDX"`,
    errors,
  );
  assertRule(
    bom.specVersion === SBOM_SPEC_VERSION,
    `SBOM (${expectedScope}) specVersion must be "${SBOM_SPEC_VERSION}"`,
    errors,
  );
  assertRule(
    UUID_URN_RE.test(String(bom.serialNumber ?? '')),
    `SBOM (${expectedScope}) serialNumber must be a valid urn:uuid`,
    errors,
  );
  assertRule(bom.version === 1, `SBOM (${expectedScope}) version must be integer 1`, errors);
}

function validateBomTools(bom, expectedScope, errors) {
  const tools = Array.isArray(bom.metadata?.tools?.components) ? bom.metadata.tools.components : [];
  const hasGenerator = tools.some(
    (t) => t?.name === SBOM_GENERATOR_NAME && t?.version === SBOM_GENERATOR_VERSION,
  );
  assertRule(
    hasGenerator,
    `SBOM (${expectedScope}) metadata.tools must declare ${SBOM_GENERATOR_NAME}@${SBOM_GENERATOR_VERSION}`,
    errors,
  );
}

function validateLockfileProperty(bom, expectedScope, expectedLockfileSha256, errors) {
  const lockHash = String(getMetadataProp(bom, 'aro:lockfileSha256') ?? '');
  if (!SHA256_RE.test(lockHash)) {
    errors.push(`SBOM (${expectedScope}) missing valid aro:lockfileSha256 digest`);
    return;
  }
  const matches = !expectedLockfileSha256 || lockHash === expectedLockfileSha256;
  assertRule(
    matches,
    `SBOM (${expectedScope}) aro:lockfileSha256 does not match live pnpm-lock.yaml`,
    errors,
  );
}

function validateBomMetadata(bom, expectedScope, expectedLockfileSha256, errors) {
  const root = bom.metadata?.component;
  const hasRoot = isNonEmptyString(root?.name) && isNonEmptyString(root?.version);
  assertRule(hasRoot, `SBOM (${expectedScope}) missing metadata.component name/version`, errors);
  validateBomTools(bom, expectedScope, errors);
  const scopeProp = getMetadataProp(bom, 'aro:scope');
  assertRule(
    scopeProp === expectedScope,
    `SBOM expected aro:scope="${expectedScope}", got "${String(scopeProp)}"`,
    errors,
  );
  const gitSha = String(getMetadataProp(bom, 'aro:gitSha') ?? '');
  assertRule(
    GIT_SHA_RE.test(gitSha),
    `SBOM (${expectedScope}) missing valid 40-char hex aro:gitSha`,
    errors,
  );
  validateLockfileProperty(bom, expectedScope, expectedLockfileSha256, errors);
}

function isValidHashEntry(hash) {
  if (!isPlainObject(hash)) return false;
  const expectedLen = Object.hasOwn(SUPPORTED_HASH_LENGTHS, hash.alg)
    ? SUPPORTED_HASH_LENGTHS[hash.alg]
    : 0;
  const content = String(hash.content ?? '');
  return expectedLen > 0 && content.length === expectedLen && LOWER_HEX_RE.test(content);
}

function hasValidSha256(hashes) {
  return hashes.some(
    (hash) => hash?.alg === 'SHA-256' && SHA256_RE.test(String(hash?.content ?? '')),
  );
}

function validateComponentHashes(comp, expectedScope, errors) {
  const hashes = Array.isArray(comp.hashes) ? comp.hashes : [];
  hashes.forEach((hash) => {
    assertRule(
      isValidHashEntry(hash),
      `SBOM (${expectedScope}) component ${comp.name} has invalid hash entry`,
      errors,
    );
  });
  const fileHashOk = comp.type !== 'file' || hasValidSha256(hashes);
  assertRule(
    fileHashOk,
    `SBOM (${expectedScope}) file component ${comp.name} missing 64-hex SHA-256 hash`,
    errors,
  );
}

function validateComponentScopeAndType(comp, expectedScope, errors) {
  const allowedScopes = ALLOWED_COMPONENT_SCOPES[expectedScope];
  const scopeOk = !allowedScopes || allowedScopes.has(comp.scope);
  assertRule(
    scopeOk,
    `SBOM (${expectedScope}) component ${comp.name} has invalid scope "${String(comp.scope)}"`,
    errors,
  );
  const distTypeOk = expectedScope !== 'distributed' || comp.type === 'file';
  assertRule(distTypeOk, `SBOM (distributed) component ${comp.name} must have type "file"`, errors);
  const purlOk = comp.type !== 'library' || String(comp.purl ?? '').startsWith('pkg:npm/');
  assertRule(
    purlOk,
    `SBOM (${expectedScope}) library ${comp.name} missing valid pkg:npm/ purl`,
    errors,
  );
}

function hasComponentIdentity(comp) {
  return (
    isNonEmptyString(comp?.['bom-ref']) &&
    isNonEmptyString(comp?.name) &&
    isNonEmptyString(comp?.type)
  );
}

function validateComponentEntry(comp, expectedScope, errors) {
  if (!hasComponentIdentity(comp)) {
    errors.push(`SBOM (${expectedScope}) component missing bom-ref/name/type`);
    return;
  }
  validateComponentScopeAndType(comp, expectedScope, errors);
  validateComponentHashes(comp, expectedScope, errors);
}

function indexDistributedHashes(components, errors) {
  const recorded = new Map();
  components.forEach((comp) => {
    if (!isPlainObject(comp) || !isNonEmptyString(comp.name)) return;
    assertRule(
      !recorded.has(comp.name),
      `SBOM (distributed) declares duplicate file name: ${comp.name}`,
      errors,
    );
    const hashes = Array.isArray(comp.hashes) ? comp.hashes : [];
    const sha256 = hashes.find((h) => h?.alg === 'SHA-256')?.content;
    recorded.set(comp.name, sha256);
  });
  return recorded;
}

function checkLiveDistEntry(relPath, liveHash, recorded, errors) {
  if (!recorded.has(relPath)) {
    errors.push(`SBOM (distributed) omits live dist file: ${relPath}`);
    return;
  }
  assertRule(
    recorded.get(relPath) === liveHash,
    `SBOM (distributed) SHA-256 drift for ${relPath}`,
    errors,
  );
}

function validateDistributedMatchesLive(components, expectedDistHashes, errors) {
  const recorded = indexDistributedHashes(components, errors);
  Object.entries(expectedDistHashes).forEach(([relPath, liveHash]) => {
    checkLiveDistEntry(relPath, liveHash, recorded, errors);
  });
  recorded.forEach((_hash, recordedPath) => {
    assertRule(
      Object.hasOwn(expectedDistHashes, recordedPath),
      `SBOM (distributed) lists stale non-existent file: ${recordedPath}`,
      errors,
    );
  });
}

function validateLibraryMembership(components, expectedScope, allowedLockfilePurls, errors) {
  const recordedPurls = new Set();
  components.forEach((comp) => {
    if (!isPlainObject(comp) || comp.type !== 'library') return;
    if (isNonEmptyString(comp.purl)) {
      assertRule(
        !recordedPurls.has(comp.purl),
        `SBOM (${expectedScope}) declares duplicate library purl: ${comp.purl}`,
        errors,
      );
      recordedPurls.add(comp.purl);
    }
    assertRule(
      allowedLockfilePurls.has(comp.purl),
      `SBOM (${expectedScope}) lists library absent from expected lockfile scope: ${String(comp.purl)}`,
      errors,
    );
  });
  allowedLockfilePurls.forEach((expectedPurl) => {
    assertRule(
      recordedPurls.has(expectedPurl),
      `SBOM (${expectedScope}) omits expected lockfile library: ${expectedPurl}`,
      errors,
    );
  });
}

function validateBomComponents(bom, expectedScope, options, errors) {
  const components = Array.isArray(bom.components) ? bom.components : [];
  if (components.length === 0) {
    errors.push(`SBOM (${expectedScope}) components list must not be empty`);
    return;
  }
  components.forEach((comp) => validateComponentEntry(comp, expectedScope, errors));
  if (options.expectedDistHashes) {
    validateDistributedMatchesLive(components, options.expectedDistHashes, errors);
  }
  if (options.allowedLockfilePurls) {
    validateLibraryMembership(components, expectedScope, options.allowedLockfilePurls, errors);
  }
}

function addUniqueBomRef(ref, refs, expectedScope, errors) {
  if (!isNonEmptyString(ref)) return;
  assertRule(!refs.has(ref), `SBOM (${expectedScope}) declares duplicate bom-ref: ${ref}`, errors);
  refs.add(ref);
}

function collectKnownBomRefs(bom, expectedScope, errors) {
  const refs = new Set();
  addUniqueBomRef(bom.metadata?.component?.['bom-ref'], refs, expectedScope, errors);
  const components = Array.isArray(bom.components) ? bom.components : [];
  components.forEach((comp) => {
    if (isPlainObject(comp)) addUniqueBomRef(comp['bom-ref'], refs, expectedScope, errors);
  });
  return refs;
}

function validateDependencyEntry(entry, knownRefs, expectedScope, errors) {
  assertRule(
    knownRefs.has(entry?.ref),
    `SBOM (${expectedScope}) dependency ref not declared in BOM: ${String(entry?.ref)}`,
    errors,
  );
  const targets = Array.isArray(entry?.dependsOn) ? entry.dependsOn : [];
  targets.forEach((target) => {
    assertRule(
      knownRefs.has(target),
      `SBOM (${expectedScope}) dependency dependsOn target not declared in BOM: ${String(target)}`,
      errors,
    );
  });
}

function getRootDependsOnSet(dependencies, rootRef) {
  const rootEntry = dependencies.find((d) => d?.ref === rootRef);
  return new Set(Array.isArray(rootEntry?.dependsOn) ? rootEntry.dependsOn : []);
}

function validateDistributedRootDeps(components, rootDeps, errors) {
  components.forEach((comp) => {
    if (!isPlainObject(comp)) return;
    assertRule(
      rootDeps.has(comp['bom-ref']),
      `SBOM (distributed) root dependency missing file ref: ${String(comp['bom-ref'])}`,
      errors,
    );
  });
}

function validateScopedComponentDep(comp, ctx) {
  if (!isPlainObject(comp)) return;
  if (comp.type === 'library') {
    assertRule(
      ctx.declaredDepRefs.has(comp['bom-ref']),
      `SBOM (${ctx.expectedScope}) dependencies missing library ref: ${String(comp['bom-ref'])}`,
      ctx.errors,
    );
    return;
  }
  if (comp.type === 'file') {
    assertRule(
      ctx.rootDeps.has(comp['bom-ref']),
      `SBOM (${ctx.expectedScope}) root dependency missing file ref: ${String(comp['bom-ref'])}`,
      ctx.errors,
    );
  }
}

function validateDependencyCompleteness(bom, declaredDepRefs, expectedScope, errors) {
  const rootRef = bom.metadata?.component?.['bom-ref'];
  const hasRoot = isNonEmptyString(rootRef) && declaredDepRefs.has(rootRef);
  assertRule(
    hasRoot,
    `SBOM (${expectedScope}) dependencies must include root component ref`,
    errors,
  );
  const components = Array.isArray(bom.components) ? bom.components : [];
  const rootDeps = getRootDependsOnSet(bom.dependencies, rootRef);
  if (expectedScope === 'distributed') {
    validateDistributedRootDeps(components, rootDeps, errors);
    return;
  }
  const ctx = { declaredDepRefs, rootDeps, expectedScope, errors };
  components.forEach((comp) => validateScopedComponentDep(comp, ctx));
}

function validateBomDependencies(bom, expectedScope, errors) {
  if (!Array.isArray(bom.dependencies)) {
    errors.push(`SBOM (${expectedScope}) must include a dependencies array`);
    return;
  }
  const knownRefs = collectKnownBomRefs(bom, expectedScope, errors);
  const declaredDepRefs = new Set();
  bom.dependencies.forEach((entry) => {
    if (isNonEmptyString(entry?.ref)) {
      assertRule(
        !declaredDepRefs.has(entry.ref),
        `SBOM (${expectedScope}) duplicate dependency ref: ${entry.ref}`,
        errors,
      );
      declaredDepRefs.add(entry.ref);
    }
    validateDependencyEntry(entry, knownRefs, expectedScope, errors);
  });
  validateDependencyCompleteness(bom, declaredDepRefs, expectedScope, errors);
}

/**
 * Validates a CycloneDX 1.5 JSON BOM object fail-closed against the official
 * CycloneDX 1.5 JSON Schema and project supply-chain invariants.
 * @param {unknown} bom
 * @param {'runtime' | 'development' | 'distributed'} expectedScope
 * @param {{
 *   expectedLockfileSha256?: string;
 *   expectedDistHashes?: Record<string, string>;
 *   allowedLockfilePurls?: Set<string>;
 * }} [options]
 * @returns {Promise<string[]>}
 */
export async function validateCycloneDxBom(bom, expectedScope, options = {}) {
  if (!isPlainObject(bom)) {
    return [`SBOM (${expectedScope}) is not a valid JSON object`];
  }
  const errors = await validateCycloneDx15Schema(bom, expectedScope);
  validateBomHeader(bom, expectedScope, errors);
  validateBomMetadata(bom, expectedScope, options.expectedLockfileSha256, errors);
  validateBomComponents(bom, expectedScope, options, errors);
  validateBomDependencies(bom, expectedScope, errors);
  checkLeakedPathsOrSecrets(bom, `SBOM (${expectedScope})`, errors);
  return errors;
}
