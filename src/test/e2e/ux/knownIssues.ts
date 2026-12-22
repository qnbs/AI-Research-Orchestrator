import type { PageAudit } from './auditPage';

/** Surface name to its findings, e.g. `demo/history` to `['overflow@390', ...]`. */
export type Findings = Record<string, string[]>;

/** Turns one audit into stable ids. Sizes and ratios are left out so fonts cannot shift them. */
export function toFindingIds(audit: PageAudit, width: number, withContrast: boolean): string[] {
  const ids: string[] = [];
  if (audit.overflowPx > 0) ids.push(`overflow@${width}`);
  if (audit.h1Total !== 1) ids.push(`h1-count:${audit.h1Total}`);
  if (audit.h1Visible === 0) ids.push('h1-not-visible');
  if (withContrast) ids.push(...audit.contrast.map((failure) => `contrast:${failure.target}`));
  return ids;
}

export interface FindingsDiff {
  /** Regressions: observed but not listed. */
  added: string[];
  /** Repaired or renamed: listed but no longer observed, so the entry must be removed. */
  stale: string[];
}

export function diffFindings(known: readonly string[], observed: readonly string[]): FindingsDiff {
  const knownSet = new Set(known);
  const observedSet = new Set(observed);
  return {
    added: [...observedSet].filter((id) => !knownSet.has(id)).sort(),
    stale: [...knownSet].filter((id) => !observedSet.has(id)).sort(),
  };
}
