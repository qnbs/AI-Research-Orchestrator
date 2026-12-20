import { readFileSync, readdirSync } from 'node:fs';
import { basename, extname } from 'node:path';
import ts from 'typescript';
import { test, expect, type Page } from '@playwright/test';

// Derive expected views independently of the worker, including nested
// components whose export alias differs from the module name.
function lazyViewFiles() {
  const source = readFileSync('src/app/lazyViews.ts', 'utf8');
  const imports = ts
    .preProcessFile(source)
    .importedFiles.filter(({ fileName }) => fileName.startsWith('.'));
  expect(imports.length).toBeGreaterThan(0);
  const chunks = readdirSync('dist/chunks');
  return imports.map(({ fileName }) => {
    const view = basename(fileName, extname(fileName));
    const matches = chunks.filter((file) => file.startsWith(`${view}-`) && file.endsWith('.js'));
    expect(matches, `Expected a built chunk for ${fileName}`).toHaveLength(1);
    return `chunks/${matches[0]}`;
  });
}

async function expectHelpTargets(page: Page) {
  const sections = page.getByRole('tablist', { name: /help & documentation/i }).getByRole('tab');
  await expect(sections).toHaveCount(4);
  const sizes = await sections.evaluateAll((buttons) =>
    buttons.map((button) => {
      const rect = button.getBoundingClientRect();
      return Math.min(rect.width, rect.height);
    }),
  );
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
}

/**
 * Proves the production service-worker registration lifecycle against a real
 * `vite preview` build served under the GitHub Pages subpath
 * (/AI-Research-Orchestrator/), the exact deployment target
 * .github/workflows/deploy.yml builds with. This is the regression guard for
 * the 531885f defect (ADR 0004, 2026-08-05 amendment): register-sw.js derives
 * its registration scope from `document.querySelector('base[href]')`, which
 * silently fell back to `/` in production when no build step injected the tag.
 *
 * Run via `pnpm run test:e2e:pwa` (playwright.pwa.config.ts) - deliberately
 * NOT part of the blocking e2e.yml/e2e-cross-browser.yml matrix yet; those
 * configs block service workers entirely (see playwright.config.ts) so
 * cross-origin network mocks keep working under WebKit.
 */
test.describe('PWA service-worker registration on the deployed subpath', () => {
  test('registers with the correct scope and controls the page', async ({ page, baseURL }) => {
    // NOT '/' - an origin-absolute path overrides baseURL's own path
    // (/AI-Research-Orchestrator/) per WHATWG URL resolution, navigating to the
    // server root instead of the deployed subpath and escaping the worker's scope.
    await page.goto('./');
    await page.waitForLoadState('load');

    const registration = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return { scope: reg.scope, hasController: Boolean(navigator.serviceWorker.controller) };
    });

    expect(registration.scope).toBe(new URL('/AI-Research-Orchestrator/', baseURL!).href);

    // A worker becomes the controller once activated on a page it precached -
    // reload once so this page is under its control, matching real first-visit
    // behavior (register-sw.js does not reload on the very first activation).
    await page.reload();
    await page.waitForLoadState('load');
    const hasControllerAfterReload = await page.evaluate(() =>
      Boolean(navigator.serviceWorker.controller),
    );
    expect(hasControllerAfterReload).toBe(true);
  });

  test('serves the cached app shell while offline after the first successful install', async ({
    page,
    context,
  }) => {
    // NOT '/' - an origin-absolute path overrides baseURL's own path
    // (/AI-Research-Orchestrator/) per WHATWG URL resolution, navigating to the
    // server root instead of the deployed subpath and escaping the worker's scope.
    await page.goto('./');
    await page.waitForLoadState('load');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

    // An online reload warms runtime caches and hides a broken first install.
    // Verify Cache Storage directly so an HTTP cache hit cannot mask missing files.
    const inventory = await page.evaluate(async () => {
      const { scope } = await navigator.serviceWorker.ready;
      const name = (await caches.keys()).find(
        (key) => key.startsWith('workbox-precache-') && key.endsWith(`-${scope}`),
      );
      if (!name) throw new Error('Missing Workbox precache for this scope');
      const cache = await caches.open(name);
      const keys = (await cache.keys()).map((request) => new URL(request.url));
      const paths = keys.filter((url) => url.origin === location.origin).map((url) => url.pathname);
      const urls = Array.from(
        document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
          'script[src], link[rel="modulepreload"], link[rel="stylesheet"]',
        ),
        (node) => new URL('src' in node ? node.src : node.href).pathname,
      );
      const revisions = ['index.html', 'manifest.json', 'register-sw.js'].map((file) => {
        const url = new URL(file, scope);
        const key = keys.find(
          (entry) => entry.origin === url.origin && entry.pathname === url.pathname,
        );
        return key?.searchParams.get('__WB_REVISION__');
      });
      return { missing: urls.filter((url) => !paths.includes(url)), revisions, paths, scope };
    });
    expect(inventory.missing).toEqual([]);
    expect(inventory.revisions[0]).toMatch(/^[a-f0-9]{64}$/);
    expect(new Set(inventory.revisions).size).toBe(1);
    for (const file of lazyViewFiles()) {
      expect(inventory.paths).toContain(new URL(file, inventory.scope).pathname);
    }

    await context.setOffline(true);
    try {
      await page.reload();
      await expect(page.getByRole('button', { name: /start researching/i })).toBeVisible({
        timeout: 10_000,
      });
      await page.getByRole('button', { name: /start researching/i }).click();
      await page.getByRole('button', { name: /help/i }).first().click();
      await expectHelpTargets(page);
      const guideTab = page.getByRole('tab', { name: /^User Guide/ });
      const faqTab = page.getByRole('tab', { name: /^FAQ/ });
      await expect(guideTab).toHaveAttribute('aria-selected', 'true');
      await guideTab.focus();
      await page.keyboard.press('ArrowRight');
      await expect(faqTab).toHaveAttribute('aria-selected', 'true');
      await expect(faqTab).toBeFocused();
      await page.keyboard.press('Home');
      await expect(guideTab).toHaveAttribute('aria-selected', 'true');
      await expect(guideTab).toBeFocused();
      await page.setViewportSize({ width: 320, height: 720 });
      await expectHelpTargets(page);
      // Search from the default Guide tab and verify recovery steps in FAQ surface directly.
      await page.getByRole('textbox', { name: /search documentation/i }).fill('blank page');
      const recovery = page.getByRole('button', { name: /blank page/i });
      await expect(recovery).toHaveAttribute('aria-expanded', 'true');
      await recovery.press('Enter');
      await expect(recovery).toHaveAttribute('aria-expanded', 'false');
      await recovery.press('Enter');
      await expect(recovery).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByText(/Keep IndexedDB intact/)).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(320);
    } finally {
      await context.setOffline(false);
    }
  });
});
