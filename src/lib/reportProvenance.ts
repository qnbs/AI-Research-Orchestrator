import type { ReportGenerationProvenance, ResearchReport } from '../types';

/** Which AI wrote a report. The details can come from an imported file, so nothing is certain. */
type Origin = Pick<
  ReportGenerationProvenance,
  'providerId' | 'model' | 'answeredBy' | 'costUsd' | 'openRouterPrivacy'
>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): boolean => typeof value === 'string';

const IS_VALID: Record<keyof Origin, (value: unknown) => boolean> = {
  // Also the id of a provider that a later version added.
  providerId: isText,
  model: isText,
  answeredBy: (value) => Array.isArray(value) && value.every(isText),
  costUsd: (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0,
  openRouterPrivacy: (value) =>
    isRecord(value) &&
    (value.dataCollection === 'deny' || value.dataCollection === 'allow') &&
    typeof value.zdr === 'boolean',
};

/** Drops details that cannot be read, so that a damaged one never hides or breaks a report. */
export function cleanProvenance(provenance: unknown): ReportGenerationProvenance | undefined {
  if (!isRecord(provenance)) return undefined;
  const readable = Object.entries(provenance).filter(
    ([field, value]) => !Object.hasOwn(IS_VALID, field) || IS_VALID[field as keyof Origin](value),
  );
  return Object.fromEntries(readable) as unknown as ReportGenerationProvenance;
}

/** For reports from a file: the report itself stays, whatever its origin details look like. */
export function withCleanProvenance(report: ResearchReport): ResearchReport {
  if (report.generationProvenance === undefined) return report;
  return { ...report, generationProvenance: cleanProvenance(report.generationProvenance) };
}
