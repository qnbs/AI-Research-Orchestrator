import type { Settings } from '../types';
import { clampScanDefaults } from './scanLimits';

export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isContainer = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const keysOf = (...values: object[]): Set<string> => new Set(values.flatMap(Object.keys));

/** Compares JSON-like values. A missing field equals one that is `undefined`. */
export function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!isContainer(a) || !isContainer(b)) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  return [...keysOf(a, b)].every((key) => valuesEqual(a[key], b[key]));
}

const pathOf = (parent: string, key: string): string => (parent ? `${parent}.${key}` : key);

/** Paths such as `ai.temperature` whose value differs. A list counts as one value. */
export function changedPaths(before: unknown, after: unknown, path = ''): string[] {
  if (isPlainObject(before) && isPlainObject(after)) {
    return [...keysOf(before, after)].flatMap((key) =>
      changedPaths(before[key], after[key], pathOf(path, key)),
    );
  }
  return valuesEqual(before, after) ? [] : [path];
}

function mergeValue(
  stored: unknown,
  local: unknown,
  edited: ReadonlySet<string>,
  path = '',
): unknown {
  if (edited.has(path)) return local;
  if (!isPlainObject(stored) || !isPlainObject(local)) return stored;
  const merged = [...keysOf(stored, local)]
    .map((key) => [key, mergeValue(stored[key], local[key], edited, pathOf(path, key))] as const)
    .filter(([, value]) => value !== undefined);
  return Object.fromEntries(merged);
}

/** These fields only make sense together: a model belongs to its provider and address. */
const CONNECTION = ['provider', 'model', 'customBaseUrl', 'approvedEndpointOrigin'].map(
  (field) => `ai.${field}`,
);

/**
 * What the user edited in this tab wins, everything else comes from `stored`. The AI connection
 * is taken as a whole from one side, and scan limits that no longer fit together are brought
 * into range.
 */
export function mergeSettings(
  stored: Settings,
  local: Settings,
  edited: ReadonlySet<string>,
): Settings {
  const isConnectionEdited = CONNECTION.some((path) => edited.has(path));
  const paths = isConnectionEdited ? new Set([...edited, ...CONNECTION]) : edited;
  const merged = mergeValue(stored, local, paths) as Settings;
  return { ...merged, defaults: clampScanDefaults(merged.defaults) };
}
