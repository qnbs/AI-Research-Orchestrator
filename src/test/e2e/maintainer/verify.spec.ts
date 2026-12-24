/** Runs one flow in every combination a user may have, with a picture of each result. */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import { LOCALES, SCENARIOS, type Locale, type Theme } from '../ux/surfaces';

interface FlowContext {
  page: Page;
  expect: typeof expect;
  theme: Theme;
  locale: Locale;
}
type Flow = (context: FlowContext) => Promise<void>;
interface FlowModule {
  default?: Flow | { default?: Flow };
}

const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
};
const THEMES: readonly Theme[] = ['light', 'dark'];

// Known defect, noted in #572: browsers reject this address in a Content Security Policy.
const KNOWN_ERROR = /invalid source: 'http:\/\/\[::1\]:11434'/;

/** Requests to other origins are blocked or mocked; a missing file of the app is a problem. */
function isExpectedError(message: ConsoleMessage, appOrigin: string): boolean {
  if (KNOWN_ERROR.test(message.text())) return true;
  const { url } = message.location();
  return (
    message.text().startsWith('Failed to load resource') &&
    URL.canParse(url) &&
    new URL(url).origin !== appOrigin
  );
}

const name = process.env.VERIFY_SCENARIO ?? 'empty';
const flowFile = process.env.VERIFY_FLOW;

async function loadFlow(): Promise<Flow | undefined> {
  if (!flowFile) return undefined;
  const loaded = (await import(pathToFileURL(path.resolve(flowFile)).href)) as FlowModule;
  // Playwright compiles a file outside the repository to CommonJS, which nests the export.
  const flow = typeof loaded.default === 'function' ? loaded.default : loaded.default?.default;
  if (!flow) throw new Error(`${flowFile} has no default export`);
  return flow;
}

for (const theme of THEMES) {
  for (const locale of LOCALES) {
    for (const [device, viewport] of Object.entries(VIEWPORTS)) {
      test(`${name} ${theme} ${locale} ${device}`, async ({ page, baseURL }) => {
        test.setTimeout(120_000);
        const scenario = SCENARIOS.find((candidate) => candidate.name === name);
        if (!scenario) {
          throw new Error(`Unknown scenario "${name}": ${SCENARIOS.map((s) => s.name).join(', ')}`);
        }
        const flow = await loadFlow();
        const appOrigin = new URL(baseURL ?? 'http://localhost:3000').origin;
        // The scenarios let every localhost port through, so a running Ollama could answer.
        // They add their own mocks later, and those come first.
        await page.context().route(
          (url) => url.hostname === 'localhost' && url.origin !== appOrigin,
          (route) => route.abort(),
        );
        const problems: string[] = [];
        page.on('pageerror', (error) => problems.push(error.message));
        page.on('console', (message) => {
          if (message.type() === 'error' && !isExpectedError(message, appOrigin)) {
            problems.push(message.text());
          }
        });

        await page.setViewportSize(viewport);
        await scenario.open(page, { theme, locale });
        await flow?.({ page, expect, theme, locale });

        // A scrolled page paints its fixed header into the middle of the picture.
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join('verify-output', `${name}-${theme}-${locale}-${device}.png`),
          fullPage: true,
        });
        const sideways = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect.soft(sideways, 'pixels the page scrolls sideways').toBeLessThanOrEqual(0);
        expect(problems, 'console and page errors').toEqual([]);
      });
    }
  }
}
