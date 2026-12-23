import type { BrowserContext, Page } from '@playwright/test';
import { VIEWS } from '../../../types/ui';
import {
  completeOnboardingWithSampleTopic,
  navigateToView,
  seedFakeGeminiApiKey,
  skipOnboarding,
  waitForDemoKbSeed,
} from '../e2eHelpers';
import type { KnowledgeBaseEntry } from '../../../types';
import { mockGeminiHangingSynthesis } from '../fixtures/networkMocks';
import {
  buildEsearchJson,
  buildEsummaryJson,
  buildPubmedArticleXml,
  PIPELINE_PUBMED_ARTICLE,
} from '../fixtures/pubmedArticle';
import { STORED_REPORT } from '../fixtures/storedReport';

export const THEMES = ['dark', 'light', 'matrix'] as const;
export const LOCALES = ['en', 'de'] as const;
export const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
] as const;

export type Theme = (typeof THEMES)[number];
export type Locale = (typeof LOCALES)[number];
export interface Variant {
  theme: Theme;
  locale: Locale;
}

const TOPIC = 'aspirin cardiovascular prevention';
const REPORT_HEADING = /Research Report|Forschungsbericht/i;
const RUN_ACTIVE = /Running literature|Streaming|Literaturrecherche läuft|gestreamt/i;

type PubMedBehavior = 'respond' | 'empty' | 'fail' | 'hang';

/**
 * Service workers stay enabled in this lane (blocking them raises an artificial
 * registration banner), so mocks sit on the context: only there are requests visible
 * that the worker sends on behalf of the page.
 */
async function mockPubMed(context: BrowserContext, behavior: PubMedBehavior): Promise<void> {
  await context.route(
    (url) => url.hostname === 'eutils.ncbi.nlm.nih.gov',
    async (route) => {
      if (behavior === 'hang') return;
      if (behavior === 'fail') {
        await route.abort('failed');
        return;
      }
      const url = route.request().url();
      const headers = { 'access-control-allow-origin': '*' };
      if (url.includes('esearch')) {
        await route.fulfill({
          headers,
          contentType: 'application/json',
          body:
            behavior === 'empty'
              ? JSON.stringify({ esearchresult: { idlist: [] } })
              : buildEsearchJson(PIPELINE_PUBMED_ARTICLE.pmid),
        });
      } else if (url.includes('esummary')) {
        await route.fulfill({
          headers,
          contentType: 'application/json',
          body: buildEsummaryJson(PIPELINE_PUBMED_ARTICLE),
        });
      } else {
        await route.fulfill({
          headers,
          contentType: 'text/xml',
          body: buildPubmedArticleXml(PIPELINE_PUBMED_ARTICLE),
        });
      }
    },
  );
}

/** Nothing in this lane may reach a real service. */
async function blockExternalRequests(context: BrowserContext): Promise<void> {
  await context.route(
    (url) => url.protocol.startsWith('http') && url.hostname !== 'localhost',
    (route) => route.abort('failed'),
  );
}

/** Rewrites the stored settings row and reloads, as if the user had chosen them earlier. */
async function applyVariant(page: Page, variant: Variant, onboarded: boolean): Promise<void> {
  await page.waitForFunction(readSettingsRow);
  await page.evaluate(writeSettingsRow, { ...variant, onboarded });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator(`html.${variant.theme}`).waitFor({ state: 'attached' });
  if (onboarded) await page.locator('header').waitFor({ state: 'visible' });
}

function readSettingsRow(): Promise<boolean> {
  return new Promise((resolve) => {
    const open = indexedDB.open('AIResearchAppDatabase');
    open.onerror = () => resolve(false);
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('settings')) {
        db.close();
        resolve(false);
        return;
      }
      const read = db.transaction('settings').objectStore('settings').get('appSettings');
      read.onerror = () => resolve(false);
      read.onsuccess = () => {
        db.close();
        resolve(read.result?.hasCompletedOnboarding === true);
      };
    };
  });
}

function writeSettingsRow(next: Variant & { onboarded: boolean }): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('AIResearchAppDatabase');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('settings', 'readwrite');
      const store = tx.objectStore('settings');
      const read = store.get('appSettings');
      read.onsuccess = () => {
        store.put({
          ...read.result,
          theme: next.theme,
          appLanguage: next.locale,
          hasCompletedOnboarding: next.onboarded,
        });
      };
      tx.onerror = () => reject(tx.error);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
    };
  });
}

function writeLibraryEntry(entry: KnowledgeBaseEntry): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('AIResearchAppDatabase');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('knowledgeBaseEntries', 'readwrite');
      tx.objectStore('knowledgeBaseEntries').put(entry);
      tx.onerror = () => reject(tx.error);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
    };
  });
}

/** Opens a stored report from the dashboard, with every section open. */
async function openStoredReport(page: Page, variant: Variant): Promise<void> {
  await openWithoutLibrary(page, variant);
  await page.evaluate(writeLibraryEntry, STORED_REPORT);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await navigateToView(page, '#orchestrator');
  await page
    .getByRole('button', { name: /View (Full )?Report|Bericht (ansehen|anzeigen)/i })
    .click();
  await page.getByRole('heading', { name: REPORT_HEADING }).waitFor({ state: 'visible' });
  const closed = page.locator('main h3 button[aria-expanded="false"]');
  while ((await closed.count()) > 0) await closed.first().click();
}

async function openWithoutLibrary(page: Page, variant: Variant): Promise<void> {
  await blockExternalRequests(page.context());
  await skipOnboarding(page);
  await applyVariant(page, variant, true);
}

async function openWithDemoLibrary(page: Page, variant: Variant): Promise<void> {
  await blockExternalRequests(page.context());
  await page.goto('/');
  await page.getByRole('button', { name: /start researching/i }).click();
  await page.locator('header').waitFor({ state: 'visible' });
  await waitForDemoKbSeed(page);
  await applyVariant(page, variant, true);
}

async function startSearch(page: Page): Promise<void> {
  await navigateToView(page, '#orchestrator');
  await page.locator('#researchTopic').fill(TOPIC);
  await page.locator('button[type="submit"]').first().click();
  await page.getByTestId('research-brief-summary').waitFor({ state: 'visible' });
}

async function runSearch(page: Page, variant: Variant, pubmed: PubMedBehavior): Promise<void> {
  await openWithoutLibrary(page, variant);
  await mockPubMed(page.context(), pubmed);
  await startSearch(page);
  if (pubmed !== 'hang') {
    await page
      .getByRole('heading', { name: REPORT_HEADING })
      .waitFor({ state: 'visible', timeout: 60_000 });
    // The heading already shows while the report streams; the brief says when the run has ended.
    await page
      .getByTestId('research-brief-summary')
      .getByRole('status')
      .filter({ hasNotText: RUN_ACTIVE })
      .waitFor({ state: 'visible', timeout: 60_000 });
  }
}

export interface Scenario {
  name: string;
  open: (page: Page, variant: Variant) => Promise<void>;
  /** Views to visit afterwards; without them the scenario itself is the surface. */
  views?: readonly string[];
}

export const SCENARIOS: readonly Scenario[] = [
  {
    name: 'onboarding',
    open: async (page, variant) => {
      await blockExternalRequests(page.context());
      await skipOnboarding(page);
      await applyVariant(page, variant, false);
      await page.locator('h1').first().waitFor({ state: 'visible' });
    },
  },
  { name: 'demo', open: openWithDemoLibrary, views: VIEWS },
  {
    name: 'empty',
    open: openWithoutLibrary,
    views: ['knowledgeBase', 'history', 'dashboard', 'collections'],
  },
  {
    name: 'sample-topic',
    open: async (page, variant) => {
      await blockExternalRequests(page.context());
      await completeOnboardingWithSampleTopic(page);
      await applyVariant(page, variant, true);
      await navigateToView(page, '#orchestrator');
    },
  },
  { name: 'run-complete', open: (page, variant) => runSearch(page, variant, 'respond') },
  { name: 'run-empty', open: (page, variant) => runSearch(page, variant, 'empty') },
  { name: 'stored-report', open: openStoredReport },
  { name: 'run-in-progress', open: (page, variant) => runSearch(page, variant, 'hang') },
  { name: 'run-failed', open: (page, variant) => runSearch(page, variant, 'fail') },
  {
    name: 'run-partial',
    open: async (page, variant) => {
      await blockExternalRequests(page.context());
      await skipOnboarding(page);
      // The key form is driven in English, before the variant is applied.
      await seedFakeGeminiApiKey(page);
      await applyVariant(page, variant, true);
      await mockPubMed(page.context(), 'respond');
      await mockGeminiHangingSynthesis(page);
      await startSearch(page);
      await page
        .getByRole('heading', { name: REPORT_HEADING })
        .waitFor({ state: 'visible', timeout: 60_000 });
      await page.getByRole('button', { name: /Cancel research|Recherche abbrechen/i }).click();
      await page
        .getByRole('status')
        .filter({ hasText: /PARTIAL REPORT|TEILBERICHT/ })
        .waitFor({ state: 'visible' });
    },
  },
  {
    name: 'offline',
    open: async (page, variant) => {
      await openWithDemoLibrary(page, variant);
      await navigateToView(page, '#orchestrator');
      await page.context().setOffline(true);
      // The demo banner shares its styling, so wait for the offline text itself.
      await page
        .getByRole('status')
        .filter({ hasText: /offline/i })
        .waitFor({ state: 'visible' });
    },
  },
];
