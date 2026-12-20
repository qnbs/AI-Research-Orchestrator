/**
 * Offline OWASP CycloneDX 1.5 JSON Schema validator backed by the pinned
 * `@cyclonedx/cyclonedx-library` schema bundle + Ajv (#496 / WS-30).
 */
import { Spec, Validation } from '@cyclonedx/cyclonedx-library';

let cachedValidator = null;

function getSchemaValidator() {
  if (!cachedValidator) {
    cachedValidator = new Validation.JsonValidator(Spec.Version.v1dot5);
  }
  return cachedValidator;
}

function formatSchemaIssue(issue) {
  const path = issue?.instancePath || '/';
  const message = issue?.message || 'schema violation';
  return `${path}: ${message}`;
}

/**
 * Validates a BOM object against the official CycloneDX 1.5 JSON Schema offline.
 * @param {unknown} bom
 * @param {string} expectedScope
 * @returns {Promise<string[]>}
 */
export async function validateCycloneDx15Schema(bom, expectedScope) {
  const validator = getSchemaValidator();
  const result = await validator.validate(JSON.stringify(bom));
  if (!result) return [];
  const issues = Array.isArray(result) ? result : [result];
  return issues.slice(0, 10).map((issue) => {
    return `SBOM (${expectedScope}) schema error at ${formatSchemaIssue(issue)}`;
  });
}
