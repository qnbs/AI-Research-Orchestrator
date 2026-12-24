/** Reminds to check the model names at the vendors again (docs/model-catalog-policy.md). */
const MAX_AGE_DAYS = 60;
const DAY_MS = 86_400_000;

/** The warning, or null while the check is recent. Time alone never fails the build. */
export function modelCatalogAgeWarning(catalogSource, now = Date.now()) {
  const date = /MODEL_CATALOG_VERIFIED_AT\s*=\s*'(\d{4}-\d{2}-\d{2})'/.exec(catalogSource)?.[1];
  if (!date) return 'MODEL_CATALOG_VERIFIED_AT was not found in modelCatalog.ts.';
  const days = Math.floor((now - Date.parse(date)) / DAY_MS);
  if (days <= MAX_AGE_DAYS) return null;
  return `The AI models were last checked ${days} days ago (${date}). Compare them with the pages of the vendors.`;
}

export function runModelCatalogAgeSelfTest() {
  const source = "export const MODEL_CATALOG_VERIFIED_AT = '2026-01-01';";
  const after = (days) =>
    modelCatalogAgeWarning(source, Date.parse('2026-01-01') + days * DAY_MS);
  if (after(60) !== null) throw new Error('60 days must not warn');
  if (!after(61)?.includes('61 days')) throw new Error('61 days must warn');
  if (!modelCatalogAgeWarning('')) throw new Error('a missing date must warn');
}
