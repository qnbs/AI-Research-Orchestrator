/**
 * Shared Playwright helpers for E2E specs.
 * Prefer getByRole; keep waits justified and short.
 */
import { expect, type Page } from '@playwright/test';
import { onboardingTranslations } from '../../i18n/onboardingTranslations';
import { DEMO_KB_ENTRY_COUNT, DEMO_KB_UNIQUE_ARTICLE_COUNT } from '../../services/nonAi/sampleData';

export { DEMO_KB_UNIQUE_ARTICLE_COUNT, DEMO_KB_ENTRY_COUNT };

async function waitForKnowledgeBaseStore(page: Page, timeout = 30_000) {
  await page.waitForFunction(
    async () => {
      const db = await new Promise<IDBDatabase | null>((resolve) => {
        const req = indexedDB.open('AIResearchAppDatabase');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      if (!db?.objectStoreNames.contains('knowledgeBaseEntries')) {
        db?.close();
        return false;
      }
      db.close();
      return true;
    },
    { timeout },
  );
}

async function waitForIndexedDbEntryCount(page: Page, minCount: number, timeout = 45_000) {
  await page.waitForFunction(
    async (expectedMin) => {
      const db = await new Promise<IDBDatabase | null>((resolve) => {
        const req = indexedDB.open('AIResearchAppDatabase');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      if (!db?.objectStoreNames.contains('knowledgeBaseEntries')) {
        db?.close();
        return false;
      }
      const count = await new Promise<number>((resolve, reject) => {
        const tx = db.transaction('knowledgeBaseEntries', 'readonly');
        const req = tx.objectStore('knowledgeBaseEntries').count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('indexedDB count failed'));
      });
      db.close();
      return count >= expectedMin;
    },
    minCount,
    { timeout },
  );
}

/** EN sample topic from `onboarding.sampleTopic` — keep in sync with that key. */
export const ONBOARDING_SAMPLE_TOPIC_EN = onboardingTranslations.en['onboarding.sampleTopic'];

/**
 * Mark demo seed handled before the app script runs. Writing these flags after
 * `goto` races the first-launch seed effect and can leave unexpected KB rows.
 */
async function suppressDemoSeedBeforeNavigation(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('aro.demoDataDismissed', '1');
      localStorage.setItem('aro.demoDataSeeded', '1');
    } catch {
      /* ignore */
    }
  });
}

/** Topic field: labeled textarea (`inputForm.topic.label`, EN+DE). */
export function researchTopicField(page: Page) {
  return page.getByRole('textbox', {
    name: /primary research topic|primäres forschungsthema/i,
  });
}

/**
 * Dismiss onboarding via the named CTA and wait for a stable app `<header>`.
 *
 * Firefox can lose a fast onboarding click while Redux/settings hydrate, so we
 * always wait for the shell (with a longer timeout) and retry the click once.
 */
async function completeOnboardingViaButton(page: Page, buttonName: RegExp) {
  const startBtn = page.getByRole('button', { name: buttonName });
  const header = page.locator('header');

  if (await header.isVisible().catch(() => false)) {
    return;
  }

  await Promise.race([
    startBtn.waitFor({ state: 'visible', timeout: 15_000 }),
    header.waitFor({ state: 'visible', timeout: 15_000 }),
  ]);

  if (await startBtn.isVisible().catch(() => false)) {
    await startBtn.click();
    if (await startBtn.isVisible().catch(() => false)) {
      await startBtn.click();
    }
    await startBtn.waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {
      /* header wait below is authoritative */
    });
  }

  await header.waitFor({ state: 'visible', timeout: 20_000 });
}

/**
 * Navigate to the app and skip the onboarding screen if it is shown.
 */
export async function skipOnboarding(page: Page) {
  await suppressDemoSeedBeforeNavigation(page);
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  await completeOnboardingViaButton(page, /start researching/i);
}

/**
 * First-run sample-topic path (`NOW-P0-JOURNEY-01` / J1): complete onboarding
 * via the secondary CTA so Orchestrator opens with the educational topic.
 */
export async function completeOnboardingWithSampleTopic(page: Page) {
  await suppressDemoSeedBeforeNavigation(page);
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  await completeOnboardingViaButton(page, /start with a sample topic/i);
}

/**
 * Navigate to a view via in-page hash change (no full reload).
 */
export async function navigateToView(page: Page, viewHash: string) {
  await page.evaluate((h) => {
    window.location.hash = h;
  }, viewHash);
  await page.waitForFunction((hash) => window.location.hash === hash, viewHash, {
    timeout: 15_000,
  });
  // Allow lazy Suspense boundaries to resolve
  await page.waitForTimeout(750);
}

/**
 * Navigate to Knowledge Base and wait for the lazy view shell to attach.
 */
export async function navigateToKnowledgeBase(page: Page) {
  await navigateToView(page, '#knowledgeBase');
  await page
    .locator('[data-testid="kb-content"], div.h-\\[calc\\(100vh-200px\\)\\]')
    .first()
    .waitFor({ state: 'attached', timeout: 30_000 });
}

/**
 * Wait until the Knowledge Base article-count heading shows the expected total.
 */
export async function waitForKbArticleCount(page: Page, count: number) {
  const pattern = new RegExp(`^${count} Articles Found$`, 'i');
  const locator = page
    .getByRole('heading', { level: 2, name: pattern })
    .or(page.getByText(pattern));

  // Poll body text first — survives WebKit heading-role gaps and empty-state races.
  await page.waitForFunction(
    (expected) => {
      const re = new RegExp(`^${expected} Articles Found$`, 'im');
      return re.test(document.body.innerText);
    },
    count,
    { timeout: 90_000 },
  );

  await locator.first().waitFor({ state: 'visible', timeout: 15_000 });
}

/**
 * First-launch KB path: clear demo flags + KB table, reload, skip onboarding, wait for demo seed.
 */
export async function prepareFirstLaunchDemoKb(page: Page) {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');

  await waitForKnowledgeBaseStore(page);

  // Block demo seed while clearing IndexedDB so importKbEntries cannot race the clear transaction.
  await page.evaluate(async () => {
    try {
      localStorage.setItem('aro.demoDataSeeded', '1');
      localStorage.setItem('aro.demoDataDismissed', '1');
    } catch {
      /* ignore quota / private mode */
    }

    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('AIResearchAppDatabase');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('indexedDB open failed'));
    });
    if (!db.objectStoreNames.contains('knowledgeBaseEntries')) {
      db.close();
      throw new Error('knowledgeBaseEntries store missing');
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('knowledgeBaseEntries', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('indexedDB transaction failed'));
      tx.objectStore('knowledgeBaseEntries').clear();
    });
    db.close();
  });

  await page.evaluate(() => {
    try {
      localStorage.removeItem('aro.demoDataSeeded');
      localStorage.removeItem('aro.demoDataDismissed');
    } catch {
      /* ignore quota / private mode */
    }
  });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await completeOnboardingViaButton(page, /start researching/i);

  await waitForDemoKbSeed(page);

  // Cold mounts can fulfill fetchKnowledgeBase before importKbEntries finishes — reload so
  // Redux hydrates from the persisted demo rows before the KB view assertion runs.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('header').waitFor({ state: 'visible', timeout: 20_000 });
  await waitForIndexedDbEntryCount(page, DEMO_KB_ENTRY_COUNT, 30_000);
}

export async function waitForDemoKbSeed(page: Page, timeout = 60_000) {
  await page.waitForFunction(
    async (minEntries) => {
      try {
        if (localStorage.getItem('aro.demoDataSeeded') !== '1') {
          return false;
        }
      } catch {
        return false;
      }

      const db = await new Promise<IDBDatabase | null>((resolve) => {
        const req = indexedDB.open('AIResearchAppDatabase');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      if (!db?.objectStoreNames.contains('knowledgeBaseEntries')) {
        db?.close();
        return false;
      }

      const count = await new Promise<number>((resolve, reject) => {
        const tx = db.transaction('knowledgeBaseEntries', 'readonly');
        const req = tx.objectStore('knowledgeBaseEntries').count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('indexedDB count failed'));
      });
      db.close();

      if (count < minEntries) {
        try {
          localStorage.removeItem('aro.demoDataSeeded');
        } catch {
          /* ignore */
        }
        return false;
      }

      return true;
    },
    DEMO_KB_ENTRY_COUNT,
    { timeout },
  );
}

/** Valid-format Gemini fixture key: AIza + 35 alphanumerics (39 chars). Not a real secret. */
export const E2E_FAKE_GEMINI_KEY = 'AIza1234567890123456789012345678901234a';

/**
 * Persist a fake Gemini key through Settings so live-mode inference is active.
 * localStorage `gemini_api_key` is not the vault; the encrypted IndexedDB slot is.
 */
export async function seedFakeGeminiApiKey(page: Page, key = E2E_FAKE_GEMINI_KEY) {
  await navigateToView(page, '#settings');
  const aiTab = page.getByRole('tab', { name: /AI Configuration|KI-Konfiguration/i });
  await aiTab.waitFor({ state: 'visible', timeout: 10_000 });
  await aiTab.click();
  await page.locator('#api-key-input').waitFor({ state: 'visible', timeout: 10_000 });
  await page.locator('#api-key-input').fill(key);
  await page
    .getByRole('tabpanel')
    .getByRole('button', { name: /^(save|speichern)$/i })
    .first()
    .click();
  await page
    .getByText(/API key saved securely|API-Schlüssel.*gespeichert/i)
    .waitFor({ state: 'visible', timeout: 15_000 });
}

/** Open Settings from header chrome (desktop icons or mobile overflow menu). */
export async function openSettingsFromChrome(page: Page) {
  const viewport = page.viewportSize();
  if (viewport && viewport.width < 768) {
    await page.getByRole('button', { name: /more options/i }).click();
    await page.getByRole('button', { name: /^settings$/i }).click();
  } else {
    await page
      .getByRole('button', { name: /settings/i })
      .first()
      .click();
  }
}

/** Set Knowledge Base articles-per-page via Settings (persists to Dexie). */
export async function setKnowledgeBaseArticlesPerPage(page: Page, perPage: 2 | 10 | 20 | 50) {
  await navigateToView(page, '#settings');
  await page.getByRole('tab', { name: /Knowledge Base/i }).click();
  await page.locator('#kb-page').waitFor({ state: 'visible', timeout: 10_000 });
  await page.locator('#kb-page').selectOption(String(perPage));
  // The status line does not change while the write runs, so read the stored row.
  await expect.poll(() => page.evaluate(readStoredArticlesPerPage)).toBe(perPage);
}

/** Runs in the browser: the page size currently stored in IndexedDB. */
function readStoredArticlesPerPage(): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('AIResearchAppDatabase');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const read = database.transaction('settings').objectStore('settings').getAll();
      read.onerror = () => reject(read.error);
      read.onsuccess = () => {
        database.close();
        resolve(read.result[0]?.knowledgeBase?.articlesPerPage);
      };
    };
  });
}

/** Matches `VIRTUAL_THRESHOLD` in `KnowledgeBaseSubComponents.tsx` (list virtual scroll). */
export const KB_LIST_VIRTUALIZATION_THRESHOLD = 30;

/** Seed a synthetic journal entry with `articleCount` unique PMIDs for virtualization E2E. */
export async function prepareKnowledgeBaseVirtualizationCorpus(
  page: Page,
  articleCount = KB_LIST_VIRTUALIZATION_THRESHOLD,
) {
  await skipOnboarding(page);
  await waitForKnowledgeBaseStore(page);
  await page.evaluate(async (count) => {
    try {
      localStorage.setItem('aro.demoDataSeeded', '1');
      localStorage.setItem('aro.demoDataDismissed', '1');
    } catch {
      /* ignore */
    }

    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('AIResearchAppDatabase');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('indexedDB open failed'));
    });

    if (!db.objectStoreNames.contains('knowledgeBaseEntries')) {
      db.close();
      throw new Error('knowledgeBaseEntries store missing');
    }

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('knowledgeBaseEntries', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('indexedDB clear failed'));
      tx.objectStore('knowledgeBaseEntries').clear();
    });

    const articles = Array.from({ length: count }, (_, i) => ({
      pmid: `e2e:virtual-${String(i + 1).padStart(3, '0')}`,
      title: `[E2E virtual] Synthetic article ${i + 1}`,
      authors: 'Virtual Author',
      journal: 'E2E Journal',
      pubYear: '2024',
      summary: 'Synthetic KB fixture for virtualization E2E.',
      relevanceScore: 0,
      relevanceExplanation: '',
      keywords: ['e2e', 'virtualization'],
      isOpenAccess: true,
      articleType: 'Other',
    }));

    const entry = {
      id: 'e2e-virtual-corpus',
      title: '[E2E] Virtual scroll corpus',
      timestamp: Date.now(),
      articles,
      sourceType: 'journal',
      journalProfile: {
        name: 'E2E Journal',
        issn: '0000-0000',
        description: 'Synthetic journal profile for E2E virtualization.',
        oaPolicy: 'Gold',
        focusAreas: ['e2e'],
      },
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('knowledgeBaseEntries', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('indexedDB put failed'));
      tx.objectStore('knowledgeBaseEntries').put(entry);
    });
    db.close();
  }, articleCount);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('header').waitFor({ state: 'visible', timeout: 20_000 });
}

/** Open Help from header chrome (desktop icons or mobile overflow menu). */
export async function openHelpFromChrome(page: Page) {
  const viewport = page.viewportSize();
  if (viewport && viewport.width < 768) {
    await page.getByRole('button', { name: /more options/i }).click();
    await page.getByRole('button', { name: /help/i }).click();
  } else {
    await page.getByRole('button', { name: /help/i }).first().click();
  }
}
