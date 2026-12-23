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

/** Uneven pauses in ms, longer than a fade, so a repeating animation is not met in step. */
const AUDIT_PAUSES = [700, 1_100];
/** A failure counts once it was seen in this many audits in a row. */
const PERSISTENT = 3;
const MAX_AUDITS = 6;

/** Scrolls through the page once, because some content appears only when it enters the viewport. */
async function revealAll(page: Page): Promise<void> {
  await page.evaluate(async () => {
    // The height is read again each step, because revealed content can make the page longer.
    const isBelowEnd = (top: number) => top < document.documentElement.scrollHeight;
    for (let top = 0, step = 0; isBelowEnd(top) && step < 200; top += innerHeight / 2, step += 1) {
      window.scrollTo({ top, behavior: 'instant' });
      // The browser sometimes stops painting for good, and then no frame ever comes.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
        setTimeout(resolve, 100);
      });
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
}

/**
 * Keeps targets that fail in several audits in a row, whatever their ratio. Text caught in a fade
 * recovers in between; text that mounts late gets further audits to prove itself.
 */
async function auditSettled(page: Page): Promise<PageAudit> {
  let audit = await auditPage(page);
  let streaks = new Map(audit.contrast.map(({ target }) => [target, 1]));
  const isUndecided = () => [...streaks.values()].some((streak) => streak < PERSISTENT);
  for (let audits = 1; audits < PERSISTENT || (isUndecided() && audits < MAX_AUDITS); audits += 1) {
    await page.waitForTimeout(AUDIT_PAUSES[audits % AUDIT_PAUSES.length]);
    audit = await auditPage(page);
    const previous = streaks;
    streaks = new Map(
      audit.contrast.map(({ target }) => [target, (previous.get(target) ?? 0) + 1]),
    );
  }
  const persists = ({ target }: { target: string }) => (streaks.get(target) ?? 0) >= PERSISTENT;
  return { ...audit, contrast: audit.contrast.filter(persists) };
}

async function recordSurface(page: Page, surface: string): Promise<void> {
  await page.addStyleTag({ content: SETTLED_CSS });
  const observed = new Set<string>();
  const audits: Record<number, PageAudit> = {};
  for (const size of WIDTHS) {
    await page.setViewportSize(size);
    // A scrolled page paints the fixed header over the content; a resting pointer adds hover styles.
    await page.mouse.move(0, 0);
    await revealAll(page);
    await settle(page);
    const audit = await auditSettled(page);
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

/** Width of an A4 page at 96 dpi. */
const A4 = { width: 794, height: 1123 };

/** Proves that the audit reads closed sections, which are inert on screen but printed. */
async function expectAuditSeesClosedSections(page: Page): Promise<void> {
  const text = page.locator('main [role="region"][inert] p').filter({ visible: true }).first();
  await text.evaluate((el) => el.style.setProperty('color', '#eeeeee'));
  expect((await auditPage(page)).contrast, 'pale text in a closed section').not.toEqual([]);
  await text.evaluate((el) => el.style.removeProperty('color'));
}

/** The report on paper: sections open, controls and page frame gone, dark text in every theme. */
async function recordPrint(page: Page): Promise<void> {
  await page.setViewportSize(A4);
  await page.emulateMedia({ media: 'print' });
  await settle(page);
  await expectAuditSeesClosedSections(page);
  await expect.soft(page.getByRole('navigation')).toHaveCount(0);
  await expect.soft(page.getByRole('main').getByText('PMID: 39000001').last()).toBeVisible();
  const { contrast, overflowPx } = await auditPage(page);
  expect.soft({ contrast, overflowPx }, 'print').toEqual({ contrast: [], overflowPx: 0 });
  const file = path.join(outDir, 'run-complete-print.jpg');
  await page.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 80 });
  await page.emulateMedia({ media: null });
  await page.pdf({ path: path.join(outDir, 'run-complete-print.pdf'), format: 'A4' });
}

test.describe(`UX baseline ${variantId}`, () => {
  for (const scenario of SCENARIOS) {
    test(scenario.name, async ({ page }) => {
      test.setTimeout(180_000);
      await scenario.open(page, variant);
      if (!scenario.views) {
        await recordSurface(page, scenario.name);
        if (scenario.name === 'run-complete') await recordPrint(page);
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
  test('keeps drifting and late failures and drops text caught in a fade', async ({ page }) => {
    await page.setContent(`<body style="background:#fff">
      <p class="text-drifting">Drifting</p><p class="text-fading" style="opacity:.2">Fading</p>
      <p class="text-late">Late</p>
      <script>
        let tick = 0;
        const drifting = document.querySelector('.text-drifting');
        const drift = () => { drifting.style.color = ['#aaa', '#bbb', '#ccc'][tick++ % 3]; };
        drift();
        setInterval(drift, 300);
        setTimeout(() => { document.querySelector('.text-fading').style.opacity = 1; }, 600);
        setTimeout(() => { document.querySelector('.text-late').style.color = '#ccc'; }, 900);
      </script></body>`);
    const audit = await auditSettled(page);
    expect(audit.contrast.map((failure) => failure.target)).toEqual([
      'p.text-drifting',
      'p.text-late',
    ]);
  });

  test('measures composited contrast, overflow and headings', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setContent(`<body style="margin:0;background:#fff">
      <h1 style="position:absolute;width:1px;height:1px;overflow:hidden">Hidden</h1>
      <p class="text-ok" style="color:#000">Readable</p>
      <p class="text-pale" style="color:#aaa">Pale</p>
      <div style="background:rgba(0,0,0,.5)"><p class="text-composited" style="color:#777">Mixed</p></div>
      <div style="opacity:.3"><p class="text-faded" style="color:#000">Faded</p></div>
      <div style="background:linear-gradient(#fff,#000)"><p class="text-gradient" style="color:#000">Stops</p></div>
      <button class="text-on-gradient" style="color:#fff;background:linear-gradient(#000,#222)">Fine</button>
      <svg width="200" height="40"><rect width="100" height="40" fill="#000" />
        <text class="text-on-tile" x="10" y="25" fill="#fff">Tile</text>
        <text class="text-beside-tile" x="120" y="25" fill="#fff">Lost</text></svg>
      <div style="position:relative">
        <span class="text-on-pill" style="position:relative;z-index:10;color:#fff">Active</span>
        <div style="position:absolute;inset:0;background:#000"></div></div>
      <p class="text-clipped" style="color:transparent;background:none;background-clip:text">Gone</p>
      <button class="text-disabled" style="color:#ccc" disabled>Disabled</button>
      <p class="text-almost" style="color:#767776">Almost</p>
      <div style="background:linear-gradient(#000,#fff)"><p class="text-between-stops" style="color:#757575">Between</p></div>
      <div style="background:linear-gradient(#000 50%,#fff 50%)"><p class="text-hard-edge" style="color:#757575">Edge</p></div>
      <div style="background:linear-gradient(#000,#000),linear-gradient(#fff,#fff)"><p class="text-layers" style="color:#757575">Layers</p></div>
      <div style="background:linear-gradient(#000,#000),linear-gradient(#fff,#fff)"><p class="text-top-layer" style="color:#fff">Top</p></div>
      <div style="background:linear-gradient(#010101 0%,#101010 48%,#202020 96%,transparent 96%)"><p class="text-gap" style="color:#fff">Gap</p></div>
      <svg width="100" height="40"><g opacity=".5"><rect width="100" height="40" fill="#000" /><rect width="100" height="40" fill="#000" /></g>
        <text class="text-on-group" x="10" y="25" fill="#fff">Group</text></svg>
      <svg width="100" height="40"><defs><clipPath id="c"><rect width="100" height="40" /></clipPath></defs>
        <text class="text-on-clip" x="10" y="25" fill="#fff">Clip</text></svg>
      <div style="position:relative;z-index:0">
        <div style="position:absolute;inset:0;z-index:0;background:linear-gradient(#000,#000)"></div>
        <span class="text-on-sibling" style="position:relative;z-index:1;color:#000">Sibling</span></div>
      <svg width="100" height="40"><g opacity="0"><rect width="100" height="40" fill="#000" /></g>
        <text class="text-hidden-tile" x="10" y="25" fill="#fff">Tile</text></svg>
      <div style="position:relative">
        <div style="position:absolute;inset:0;z-index:2;background:#000"></div>
        <div style="position:absolute;inset:0;z-index:1;background:#fff"></div>
        <span class="text-on-stack" style="position:relative;z-index:3;color:#000">Stack</span></div>
      <svg width="100" height="40"><text class="text-thin-fill" x="10" y="25" fill="#000" fill-opacity=".1">Thin</text></svg>
      <input class="text-value" value="Topic" style="color:#fff;background:#fff" />
      <input class="text-empty" placeholder="Hint" style="color:#fff;background:#fff" />
      <textarea class="text-area" style="color:#fff;background:#fff">Notes</textarea>
      <select class="text-choice" style="color:#fff;background:#fff"><option>All</option></select>
      <div style="width:500px;height:1px"></div>
    </body>`);
    const audit = await auditPage(page);
    expect(audit.overflowPx).toBe(110);
    expect([audit.h1Total, audit.h1Visible]).toEqual([1, 0]);
    expect(audit.contrast.map((failure) => failure.target)).toEqual([
      'input.text-value',
      'p.text-almost',
      'p.text-between-stops',
      'p.text-clipped',
      'p.text-composited',
      'p.text-faded',
      'p.text-gap',
      'p.text-gradient',
      'p.text-pale',
      'select.text-choice',
      'span.text-on-sibling',
      'span.text-on-stack',
      'text.text-beside-tile',
      'text.text-hidden-tile',
      'text.text-on-clip',
      'text.text-on-group',
      'text.text-thin-fill',
      'textarea.text-area',
    ]);
    // #aaa on white is a published reference value.
    expect(audit.contrast.find((f) => f.target === 'p.text-pale')?.ratio).toBeCloseTo(2.32, 2);
  });
});
