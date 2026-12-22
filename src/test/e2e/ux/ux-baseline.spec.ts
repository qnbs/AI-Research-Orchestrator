/**
 * Rendered UX baseline (#509): overflow, page headings and text contrast for every view and
 * key state, with screenshots. Known defects live in `known-issues.json`; that list may only
 * shrink. Coverage and workflow: `docs/ux-baseline.md`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { navigateToView } from '../e2eHelpers';
import { auditPage, type PageAudit } from './auditPage';
import knownIssues from './known-issues.json' with { type: 'json' };
import { diffFindings, toFindingIds, type Findings } from './knownIssues';
import { LOCALES, SCENARIOS, THEMES, WIDTHS, type Variant } from './surfaces';

const pick = <T extends string>(value: string | undefined, allowed: readonly T[]): T => {
  const match = allowed.find((item) => item === (value ?? allowed[0]));
  if (!match) throw new Error(`Unknown UX variant "${value}", expected ${allowed.join(', ')}`);
  return match;
};

const variant: Variant = {
  theme: pick(process.env.UX_THEME, THEMES),
  locale: pick(process.env.UX_LOCALE, LOCALES),
};
const variantId = `${variant.theme}-${variant.locale}`;
const known = (knownIssues as Record<string, Findings>)[variantId] ?? {};
/** Colors do not depend on the language, so contrast is judged once per theme. */
const withContrast = variant.locale === 'en';
const outDir = path.join(process.env.UX_OUT_DIR ?? 'ux-baseline-output', variantId);

/** Ends transitions and animations at once without skipping their final state. */
const SETTLED_CSS = `*, *::before, *::after {
  transition-duration: 0s !important; transition-delay: 0s !important;
  animation-duration: 0s !important; animation-delay: 0s !important;
  animation-iteration-count: 1 !important; caret-color: transparent !important; }`;

async function settle(page: Page): Promise<void> {
  // Framer Motion and Recharts animate in JavaScript, out of reach of the style above.
  const hasChart = (await page.locator('.recharts-surface').count()) > 0;
  await page.waitForTimeout(hasChart ? 1_800 : 400);
}

async function recordSurface(page: Page, surface: string): Promise<void> {
  await page.addStyleTag({ content: SETTLED_CSS });
  const observed = new Set<string>();
  const audits: Record<number, PageAudit> = {};
  for (const size of WIDTHS) {
    await page.setViewportSize(size);
    // A scrolled page paints the fixed header over the content; a resting pointer adds hover styles.
    await page.mouse.move(0, 0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await settle(page);
    const audit = await auditPage(page);
    audits[size.width] = audit;
    for (const id of toFindingIds(audit, size.width, withContrast)) observed.add(id);
    const file = path.join(outDir, `${surface.replace('/', '-')}-${size.width}.jpg`);
    await page.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 80 });
  }
  await page.setViewportSize(WIDTHS[0]);

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, `${surface.replace('/', '-')}.json`),
    JSON.stringify(
      { variant: variantId, surface, findings: [...observed].sort(), audits },
      null,
      2,
    ),
  );
  const { added, stale } = diffFindings(known[surface] ?? [], [...observed]);
  expect.soft(added, `${surface}: new UX defects`).toEqual([]);
  expect.soft(stale, `${surface}: repaired, remove from known-issues.json`).toEqual([]);
}

test.describe(`UX baseline ${variantId}`, () => {
  for (const scenario of SCENARIOS) {
    test(scenario.name, async ({ page }) => {
      test.setTimeout(180_000);
      await scenario.open(page, variant);
      if (!scenario.views) {
        await recordSurface(page, scenario.name);
        return;
      }
      for (const view of scenario.views) {
        await navigateToView(page, `#${view}`);
        await recordSurface(page, `${scenario.name}/${view}`);
      }
    });
  }
});

test.describe('audit self-check', () => {
  test('measures composited contrast, overflow and headings', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setContent(`<body style="margin:0;background:#fff">
      <h1 style="position:absolute;width:1px;height:1px;overflow:hidden">Hidden</h1>
      <p class="text-ok" style="color:#000">Readable</p>
      <p class="text-pale" style="color:#aaa">Pale</p>
      <div style="background:rgba(0,0,0,.5)"><p class="text-composited" style="color:#777">Mixed</p></div>
      <div style="opacity:.3"><p class="text-faded" style="color:#000">Faded</p></div>
      <div style="background:linear-gradient(#fff,#000)"><p class="text-gradient" style="color:#000">Stops</p></div>
      <button class="text-disabled" style="color:#ccc" disabled>Disabled</button>
      <div style="width:500px;height:1px"></div>
    </body>`);
    const audit = await auditPage(page);
    expect(audit.overflowPx).toBe(110);
    expect([audit.h1Total, audit.h1Visible]).toEqual([1, 0]);
    expect(audit.contrast.map((failure) => failure.target)).toEqual([
      'p.text-composited',
      'p.text-faded',
      'p.text-gradient',
      'p.text-pale',
    ]);
    // #aaa on white is a published reference value.
    expect(audit.contrast.find((f) => f.target === 'p.text-pale')?.ratio).toBeCloseTo(2.32, 2);
  });
});
