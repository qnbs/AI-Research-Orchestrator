/** Reminds to check the model names at the vendors again (docs/model-catalog-policy.md). */
const MAX_AGE_DAYS = 60;
const DAY_MS = 86_400_000;

function parseStrictIsoDate(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return Number.NaN;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  const matchesCalendar =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() + 1 === month &&
    check.getUTCDate() === day;
  return matchesCalendar ? ms : Number.NaN;
}

/** The warning, or null while the check is recent. Time alone never fails the build. */
export function modelCatalogAgeWarning(catalogSource, now = Date.now()) {
  const date = /MODEL_CATALOG_VERIFIED_AT\s*=\s*'(\d{4}-\d{2}-\d{2})'/.exec(catalogSource)?.[1];
  if (!date) return 'MODEL_CATALOG_VERIFIED_AT was not found in modelCatalog.ts.';
  const verifiedAt = parseStrictIsoDate(date);
  if (!Number.isFinite(verifiedAt)) {
    return `MODEL_CATALOG_VERIFIED_AT (${date}) is not a valid calendar date.`;
  }
  const elapsedMs = now - verifiedAt;
  if (elapsedMs < 0) {
    return `MODEL_CATALOG_VERIFIED_AT (${date}) is in the future. Set the actual verification date.`;
  }
  if (elapsedMs <= MAX_AGE_DAYS * DAY_MS) return null;
  const days = Math.floor(elapsedMs / DAY_MS);
  return `The AI models were last checked ${days} days ago (${date}). Compare them with the pages of the vendors.`;
}

function assertSelfTest(ok, message) {
  if (!ok) throw new Error(message);
}

export function runModelCatalogAgeSelfTest() {
  const source = "export const MODEL_CATALOG_VERIFIED_AT = '2026-01-01';";
  const after = (days) => modelCatalogAgeWarning(source, Date.parse('2026-01-01') + days * DAY_MS);
  const utcDay60 = Date.UTC(2026, 2, 2, 0, 0, 0);
  const cases = [
    [after(60) === null, '60 days must not warn'],
    [modelCatalogAgeWarning(source, utcDay60) === null, 'exact UTC day-60 boundary must not warn'],
    [
      Boolean(modelCatalogAgeWarning(source, utcDay60 + 1)?.includes('60 days')),
      '1 ms past UTC day-60 boundary must warn',
    ],
    [Boolean(after(60.5)?.includes('60 days')), '60.5 days must warn'],
    [Boolean(after(61)?.includes('61 days')), '61 days must warn'],
    [Boolean(after(-1)?.includes('future')), 'a future date must warn'],
    [
      Boolean(
        modelCatalogAgeWarning("export const MODEL_CATALOG_VERIFIED_AT = '2026-13-01';")?.includes(
          'valid calendar date',
        ),
      ),
      'an invalid calendar date must warn',
    ],
    [Boolean(modelCatalogAgeWarning('')), 'a missing date must warn'],
  ];
  for (const [ok, message] of cases) assertSelfTest(ok, message);
}
