import type { Settings } from '../types';

export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

type Fields = Record<string, unknown>;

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

function mergeValue(base: unknown, stored: unknown, local: unknown): unknown {
  const versions = [base, stored, local];
  if (!versions.every(isPlainObject)) return valuesEqual(local, base) ? stored : local;
  return mergeFields(...(versions as [Fields, Fields, Fields]));
}

function mergeFields(base: Fields, stored: Fields, local: Fields): Fields {
  const merged = [...keysOf(stored, local)]
    .map((key) => [key, mergeValue(base[key], stored[key], local[key])] as const)
    .filter(([, value]) => value !== undefined);
  return Object.fromEntries(merged);
}

/** These fields only make sense together: a model belongs to its provider and address. */
const CONNECTION_FIELDS = [
  'provider',
  'model',
  'customBaseUrl',
  'approvedEndpointOrigin',
] as const satisfies readonly (keyof Settings['ai'])[];

const connectionOf = (ai: Settings['ai']): Partial<Settings['ai']> =>
  Object.fromEntries(CONNECTION_FIELDS.map((field) => [field, ai[field]]));

/**
 * Three-way merge: what this tab changed since `base` wins, everything else comes
 * from `stored`. The AI connection is taken as a whole from one side.
 */
export function mergeSettings(base: Settings, stored: Settings, local: Settings): Settings {
  const merged = mergeValue(base, stored, local) as Settings;
  const localConnection = connectionOf(local.ai);
  const source = valuesEqual(localConnection, connectionOf(base.ai))
    ? connectionOf(stored.ai)
    : localConnection;
  return { ...merged, ai: { ...merged.ai, ...source } };
}
