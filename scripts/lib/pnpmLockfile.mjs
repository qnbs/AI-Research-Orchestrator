import { isDeepStrictEqual } from 'node:util';
import { loadAll } from 'js-yaml';

const MANAGER_DOCUMENT_KEYS = new Set(['lockfileVersion', 'importers', 'packages', 'snapshots']);

function isRecord(value) {
  return Object.prototype.toString.call(value) === '[object Object]';
}

function optionalRecord(value, label) {
  if (value !== undefined && !isRecord(value)) {
    throw new Error(`${label} must be a mapping`);
  }
  return value ?? {};
}

function mergeRecordFields(target, source, label) {
  const conflicts = Object.keys(source).filter(
    (key) => Object.hasOwn(target, key) && !isDeepStrictEqual(target[key], source[key]),
  );
  if (conflicts.length > 0) {
    throw new Error(`Conflicting ${label} entry: ${conflicts.join(', ')}`);
  }
  return Object.fromEntries([...Object.entries(target), ...Object.entries(source)]);
}

function assertSectionEntry(section, key, value) {
  if (!isRecord(value)) throw new Error(`${section} entry must be a mapping: ${key}`);
}

function mergeLockfileSection(documents, section) {
  const merged = new Map();
  for (const [index, document] of documents.entries()) {
    const entries = optionalRecord(
      document[section],
      `${section} in lockfile document ${index + 1}`,
    );
    for (const [key, value] of Object.entries(entries)) {
      assertSectionEntry(section, key, value);
      if (section === 'importers') {
        const existing = optionalRecord(merged.get(key), `importer ${key}`);
        merged.set(key, mergeRecordFields(existing, value, `importer ${key}`));
      } else if (merged.has(key) && !isDeepStrictEqual(merged.get(key), value)) {
        throw new Error(`Conflicting ${section} entry: ${key}`);
      } else {
        merged.set(key, value);
      }
    }
  }
  return Object.fromEntries(merged);
}

function requireSingleDocument(document) {
  if (!isRecord(document)) throw new Error('pnpm lockfile document must be a mapping');
  for (const section of ['importers', 'packages', 'snapshots']) {
    mergeLockfileSection([document], section);
  }
  return document;
}

function validateManagerDocument(document) {
  const managerImporters = optionalRecord(document.importers, 'manager document importers');
  const managerRoot = optionalRecord(managerImporters['.'], 'manager document root importer');
  if (!isRecord(managerRoot.packageManagerDependencies)) {
    throw new Error('pnpm lockfile manager document is missing packageManagerDependencies');
  }

  const unsupportedKeys = Object.keys(document).filter((key) => !MANAGER_DOCUMENT_KEYS.has(key));
  if (unsupportedKeys.length > 0) {
    throw new Error(
      `Unsupported pnpm lockfile manager document sections: ${unsupportedKeys.join(', ')}`,
    );
  }
}

function validateDocumentPair(managerDocument, projectDocument) {
  if (![managerDocument, projectDocument].every(isRecord)) {
    throw new Error('pnpm lockfile documents must be mappings');
  }
  if (managerDocument.lockfileVersion !== projectDocument.lockfileVersion) {
    throw new Error('pnpm lockfile documents use different lockfile versions');
  }
  validateManagerDocument(managerDocument);
}

function mergePnpmLockfileDocuments(documents) {
  const [managerDocument, projectDocument] = documents;
  validateDocumentPair(managerDocument, projectDocument);
  return {
    ...projectDocument,
    importers: mergeLockfileSection(documents, 'importers'),
    packages: mergeLockfileSection(documents, 'packages'),
    snapshots: mergeLockfileSection(documents, 'snapshots'),
  };
}

/**
 * Reads a pnpm v9 lockfile written by pnpm 11 (one YAML document) or pnpm 12
 * with packageManagerDependencies (manager document followed by project graph).
 * @param {string} source
 * @returns {Record<string, unknown>}
 */
export function parsePnpmLockfile(source) {
  if (typeof source !== 'string') throw new TypeError('pnpm lockfile source must be text');
  const documents = loadAll(source);
  if (documents.length === 1) return requireSingleDocument(documents[0]);
  if (documents.length !== 2) {
    throw new Error(`Expected one or two pnpm lockfile documents; found ${documents.length}`);
  }
  return mergePnpmLockfileDocuments(documents);
}
