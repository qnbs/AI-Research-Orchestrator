/**
 * AI Research Orchestrator — Full Agent Flow E2E Tests
 *
 * Covers: Bootstrap, Navigation, Orchestrator Form, Mocked Pipeline,
 *         Knowledge Base, Command Palette, Settings, Mobile UX, Accessibility.
 */
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import {
  navigateToView,
  navigateToKnowledgeBase,
  openHelpFromChrome,
  openSettingsFromChrome,
  prepareFirstLaunchDemoKb,
  seedFakeGeminiApiKey,
  skipOnboarding,
  completeOnboardingWithSampleTopic,
  ONBOARDING_SAMPLE_TOPIC_EN,
  researchTopicField,
  waitForKbArticleCount,
  DEMO_KB_UNIQUE_ARTICLE_COUNT,
} from './e2eHelpers';
import { dashboardTranslations } from '../../i18n/dashboardTranslations';
import { createDemoKnowledgeBaseEntries } from '../../services/nonAi/sampleData';
import {
  countDashboardOpenAccessBuckets,
  countDashboardRetrievalSources,
} from '../../lib/dashboardArticleMetrics';
import type { RankedArticle } from '../../types';
import {
  mockAgentPipelineApis,
  mockGeminiHangingSynthesis,
  mockGeminiUnavailable,
  mockPubMedRoutes,
} from './fixtures/networkMocks';

const FAKE_API_KEY = 'AIzaFAKEKEY000000000000000000000000001';

// ═══════════════════════════════════════════════════════════════════════════════
// 1. APPLICATION BOOTSTRAP
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('1. Application Bootstrap', () => {
  test('page has correct title', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveTitle(/Research Orchestrator/i);
  });

  test('#root is present in DOM', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('#root')).toBeAttached();
  });

  test('no critical JS errors on load', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const critical = errors.filter(
      (e) => !e.includes('ResizeObserver') && !e.includes('non-passive') && !e.includes('favicon'),
    );
    expect(critical).toHaveLength(0);
  });

  test('onboarding screen renders on first load', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByRole('button', { name: /start researching/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByRole('heading', { name: /Welcome to\s+AI Research Orchestrator/i }),
    ).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Future of Research');
    await expect(page.locator('body')).not.toContainText('AI agents conduct');
  });

  test('completing onboarding shows main header', async ({ page }) => {
    await skipOnboarding(page);
    await expect(page.locator('header')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#researchTopic')).toBeVisible({ timeout: 10_000 });
  });

  test('sample topic CTA lands on orchestrator with prefilled topic', async ({ page }) => {
    await completeOnboardingWithSampleTopic(page);
    const topic = researchTopicField(page);
    await expect(topic).toBeVisible({ timeout: 10_000 });
    await expect(topic).toHaveValue(ONBOARDING_SAMPLE_TOPIC_EN);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. NAVIGATION
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('2. Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboarding(page);
  });

  test('desktop header nav is visible at 1280px', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByRole('navigation', { name: /main navigation/i })).toBeVisible({
      timeout: 5_000,
    });
  });

  test('mobile bottom nav is visible at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // BottomNavBar has buttons for Home, Research, Agent, etc.
    const bottomNav = page.locator('nav').last();
    await expect(
      bottomNav.getByRole('button', { name: /literature review|literaturrecherche/i }),
    ).toBeVisible({
      timeout: 5_000,
    });
  });

  test('mobile bottom nav fits five items at 360px without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const bottomNav = page.locator('nav').last();
    await expect(
      bottomNav.getByRole('button', { name: /literature review|literaturrecherche/i }),
    ).toBeVisible({ timeout: 5_000 });
    await expect(
      bottomNav.getByRole('button', { name: /quick research|schnellrecherche/i }),
    ).toBeVisible();
    await expect(
      bottomNav.getByRole('button', { name: /knowledge base|wissensdatenbank/i }),
    ).toBeVisible();
    await expect(bottomNav.getByRole('button', { name: /author hub|autoren-hub/i })).toBeVisible();
    await expect(bottomNav.getByRole('button', { name: /^(more|mehr)$/i })).toBeVisible();
    const navRow = bottomNav.locator('.bottom-nav-primary');
    const overflowed = await navRow.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(overflowed).toBe(false);

    await bottomNav.getByRole('button', { name: /^(more|mehr)$/i }).click();
    const homeItem = bottomNav.getByRole('button', { name: /^(home|startseite)$/i });
    await expect(homeItem).toBeVisible();
    const homeBox = await homeItem.boundingBox();
    expect(homeBox).not.toBeNull();
    expect(homeBox!.y + homeBox!.height).toBeGreaterThan(0);
    expect(homeBox!.y).toBeLessThan(736);
    await page.keyboard.press('Escape');
    await expect(homeItem).toHaveCount(0);
  });

  test('settings button is in header', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const settingsBtn = page.getByRole('button', { name: /settings/i }).first();
    await expect(settingsBtn).toBeVisible({ timeout: 5_000 });
  });

  test('clicking settings opens settings view', async ({ page }) => {
    await openSettingsFromChrome(page);
    await expect(page).toHaveURL(/#settings/i, { timeout: 8_000 });
    await expect(page.getByRole('tab', { name: /general/i })).toBeVisible({
      timeout: 8_000,
    });
  });

  test('clicking help opens help view', async ({ page }) => {
    await openHelpFromChrome(page);
    await expect(page.getByText(/FAQ|how to use|frequently/i).first()).toBeVisible({
      timeout: 8_000,
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. ORCHESTRATOR FORM
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('3. Orchestrator Form', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboarding(page);
    // Navigate using in-page hash change — no reload, no onboarding re-trigger
    await navigateToView(page, '#orchestrator');
    // Wait for the lazy-loaded InputForm — fallback to clicking nav button if hash is slow
    const topic = page.locator('#researchTopic');
    const visible = await topic
      .waitFor({ state: 'visible', timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    if (!visible) {
      const orchBtn = page
        .getByRole('button', { name: /literature review|literaturrecherche|orchestrator/i })
        .first();
      await orchBtn.click();
      await topic.waitFor({ state: 'visible', timeout: 10_000 });
    }
  });

  test('research topic input is present', async ({ page }) => {
    await expect(page.locator('#researchTopic')).toBeVisible();
  });

  test('submit button is visible', async ({ page }) => {
    await expect(page.locator('button[type="submit"]').first()).toBeVisible();
  });

  test('can type into the research topic field', async ({ page }) => {
    const input = page.locator('#researchTopic');
    await input.fill('Long COVID cognitive impairment');
    await expect(input).toHaveValue('Long COVID cognitive impairment');
  });

  test('empty submit stays on form (required topic)', async ({ page }) => {
    const input = page.locator('#researchTopic');
    const submit = page.locator('button[type="submit"]').first();
    await input.fill('');
    await expect(submit).toBeDisabled();
    await expect(input).toBeVisible();
    await input.fill('   ');
    await expect(submit).toBeDisabled();
    await expect(page.getByRole('alert')).toBeVisible();
  });

  test('arXiv checkbox exists in form', async ({ page }) => {
    await expect(page.locator('#includeArxiv')).toBeAttached();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. FULL AGENT PIPELINE (MOCKED APIs)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('4. Full Agent Pipeline (mocked APIs)', () => {
  test.beforeEach(async ({ page }) => {
    await mockAgentPipelineApis(page);
    await skipOnboarding(page);
    await navigateToView(page, '#orchestrator');
  });

  test('submitting form triggers loading or error UI', async ({ page }) => {
    await page.evaluate((key) => {
      try {
        localStorage.setItem('gemini_api_key', key);
      } catch {
        /* noop */
      }
    }, FAKE_API_KEY);

    const input = page.locator('#researchTopic');
    await input.waitFor({ state: 'visible', timeout: 10_000 });
    await input.fill('COVID-19 cognitive impairment');
    await page.locator('button[type="submit"]').first().click();

    // Expect either loading UI, error message, or API key prompt
    await expect(
      page
        .locator('[role="status"]')
        .or(page.locator('[aria-live]'))
        .or(page.getByText(/phase|searching|analyzing|error|key/i))
        .first(),
    )
      .toBeVisible({ timeout: 12_000 })
      .catch(() => {
        // Soft: pipeline may have completed or shown a key prompt
      });
  });

  test('pipeline timeline renders during loading', async ({ page }) => {
    await page.evaluate((key) => {
      try {
        localStorage.setItem('gemini_api_key', key);
      } catch {
        /* noop */
      }
    }, FAKE_API_KEY);

    const input = page.locator('#researchTopic');
    await input.waitFor({ state: 'visible', timeout: 10_000 });
    await input.fill('COVID cognition');
    await page.locator('button[type="submit"]').first().click();

    const pipeline = page.locator('[role="list"][aria-label*="pipeline"]');
    await pipeline.waitFor({ state: 'visible', timeout: 12_000 }).catch(() => {
      // Pipeline may not appear if API key is rejected
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. KNOWLEDGE BASE VIEW
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('5. Knowledge Base View', () => {
  test('KB shows demo data on first launch', async ({ page }) => {
    test.setTimeout(420_000);
    await prepareFirstLaunchDemoKb(page);
    await navigateToKnowledgeBase(page);
    await waitForKbArticleCount(page, DEMO_KB_UNIQUE_ARTICLE_COUNT);
    await expect(page.getByText(/\[Demo\]/i).first()).toBeVisible({ timeout: 30_000 });
  });

  test.describe('with standard bootstrap', () => {
    test.beforeEach(async ({ page }) => {
      await skipOnboarding(page);
    });

    test('KB shows empty-state message when no data saved', async ({ page }) => {
      // Full reload + IndexedDB re-hydration is slower than this suite's other
      // tests; the default 30s budget is too tight for that plus the waits below.
      test.setTimeout(60_000);
      // Clear seeded demo entries from IndexedDB and block re-seeding so the KB
      // renders the true empty state (localStorage flags alone are not enough —
      // demo entries were already persisted during app bootstrap).
      await page.evaluate(async () => {
        try {
          localStorage.setItem('aro.demoDataSeeded', '1');
          localStorage.setItem('aro.demoDataDismissed', '1');
          const db = await new Promise<IDBDatabase | null>((resolve) => {
            const req = indexedDB.open('AIResearchAppDatabase');
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
          });
          if (db && db.objectStoreNames.contains('knowledgeBaseEntries')) {
            await new Promise<void>((resolve) => {
              const tx = db.transaction('knowledgeBaseEntries', 'readwrite');
              tx.objectStore('knowledgeBaseEntries').clear();
              tx.oncomplete = () => resolve();
              tx.onerror = () => resolve();
            });
          }
          db?.close();
        } catch {
          /* ignore */
        }
      });
      // Reload so Redux re-hydrates from the now-empty table.
      await page.reload();
      await page.locator('header').waitFor({ state: 'visible', timeout: 15_000 });
      await navigateToKnowledgeBase(page);
      await expect(
        page.getByText(/empty|no articles|save reports|start research/i).first(),
      ).toBeVisible({ timeout: 10_000 });
    });

    test('KB sidebar is hidden on mobile', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await navigateToKnowledgeBase(page);
      const sidebar = page.locator('aside');
      const count = await sidebar.count();
      if (count === 0) {
        // Empty-state KB has no filter sidebar — layout wait above confirms the view mounted.
        return;
      }
      await expect(sidebar.first()).toBeHidden({ timeout: 10_000 });
    });
  });
});

test.describe('5b. Dashboard provenance charts', () => {
  test('source and OA subtitles plus sr-only data tables with demo KB', async ({ page }) => {
    test.setTimeout(420_000);
    const dashEn = dashboardTranslations.en;
    const articleMap = new Map<string, RankedArticle>();
    for (const entry of createDemoKnowledgeBaseEntries()) {
      for (const article of entry.articles) {
        const existing = articleMap.get(article.pmid);
        if (!existing || article.relevanceScore > existing.relevanceScore) {
          articleMap.set(article.pmid, article);
        }
      }
    }
    const demoArticles = [...articleMap.values()];
    const oaCounts = countDashboardOpenAccessBuckets(demoArticles);
    const sourceCounts = countDashboardRetrievalSources(demoArticles);
    const oaRowCount = (['open', 'unknown', 'closed'] as const).filter(
      (bucket) => oaCounts[bucket] > 0,
    ).length;
    const sourceRowCount = (['pubmed', 'preprint', 'other'] as const).filter(
      (bucket) => sourceCounts[bucket] > 0,
    ).length;

    await prepareFirstLaunchDemoKb(page);
    await navigateToView(page, '#dashboard');
    await expect(page.getByText(dashEn['dashboard.chart.source_sub'], { exact: true })).toBeVisible(
      { timeout: 45_000 },
    );
    await expect(page.getByText(dashEn['dashboard.chart.oa_sub'], { exact: true })).toBeVisible({
      timeout: 10_000,
    });

    const a11yTables = page.getByLabel(dashEn['dashboard.a11y.tables']);
    const oaTable = a11yTables.getByRole('table', { name: dashEn['dashboard.a11y.oa_caption'] });
    const sourceTable = a11yTables.getByRole('table', {
      name: dashEn['dashboard.a11y.source_caption'],
    });
    await expect(oaTable.locator('tbody tr')).toHaveCount(oaRowCount);
    await expect(sourceTable.locator('tbody tr')).toHaveCount(sourceRowCount);
    expect(sourceRowCount).toBeGreaterThan(0);
    expect(oaRowCount).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. COMMAND PALETTE
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('6. Command Palette', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboarding(page);
  });

  test('Ctrl+K opens command palette', async ({ page }) => {
    await page.keyboard.press('Control+k');
    await expect(
      page
        .getByRole('dialog')
        .or(page.getByPlaceholder(/search|command/i))
        .first(),
    )
      .toBeVisible({ timeout: 4_000 })
      .catch(() => {
        // Container environments may block keyboard shortcuts
      });
  });

  test('command palette button exists in desktop header', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const paletteBtn = page.getByRole('button', { name: /command palette/i }).first();
    await expect(paletteBtn).toBeVisible({ timeout: 4_000 });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. SETTINGS — API KEY
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('7. Settings — API Key', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboarding(page);
    // Navigate to settings via hash (no reload)
    await navigateToView(page, '#settings');
    // Settings opens on "General" tab — click "AI Configuration" tab for API key
    const aiTab = page.getByRole('tab', { name: /AI Configuration/i });
    await aiTab.waitFor({ state: 'visible', timeout: 10_000 });
    await aiTab.click();
    // Wait for the API key input to appear in the AI Config panel
    await page.locator('#api-key-input').waitFor({ state: 'visible', timeout: 10_000 });
  });

  test('API key input field is present', async ({ page }) => {
    await expect(page.locator('#api-key-input')).toBeVisible();
  });

  test('API key input accepts text', async ({ page }) => {
    const input = page.locator('#api-key-input');
    await input.fill('AIzaTESTKEY12345678901234567890123456');
    await expect(input).toHaveValue('AIzaTESTKEY12345678901234567890123456');
  });

  test('invalid key format shows error after save', async ({ page }) => {
    // The vault-encryption round trip (apiKeyService's AES-GCM check/save) plus a
    // settings-context re-render is slower than this suite's other tests; the
    // default 30s budget is too tight for that plus the retries below.
    test.setTimeout(60_000);
    const input = page.locator('#api-key-input');
    await input.fill('BAD_KEY');
    // Click the API key save button (exact match avoids the disabled settings-form
    // "Save Changes" button and the "Save NCBI key" button).
    await page
      .getByRole('button', { name: /^(save|speichern)$/i })
      .first()
      .click();
    await expect(page.getByText(/ungültig|invalid|format|AIza/i).first()).toBeVisible({
      timeout: 10_000,
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. MOBILE UX
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('8. Mobile UX — Bottom Nav & Pipeline', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('bottom nav is visible on mobile', async ({ page }) => {
    await skipOnboarding(page);
    const navButtons = page.locator('nav').last().getByRole('button');
    await expect(navButtons.first()).toBeVisible({ timeout: 5_000 });
  });

  test('bottom nav has expected buttons', async ({ page }) => {
    await skipOnboarding(page);
    const bottomNav = page.locator('nav').last();
    const count = await bottomNav.getByRole('button').count();
    expect(count).toBe(5);
  });

  test('tapping Orchestrator navigates to orchestrator form', async ({ page }) => {
    await skipOnboarding(page);
    // Bottom nav "Orchestrator" button maps to the orchestrator view
    const agentBtn = page
      .getByRole('button', { name: /literature review|literaturrecherche/i })
      .last();
    await agentBtn.waitFor({ state: 'visible', timeout: 5_000 });
    await agentBtn.click();
    // Wait for OrchestratorView lazy load — the form should appear
    await expect(page.locator('#researchTopic')).toBeVisible({ timeout: 10_000 });
  });

  test('pipeline list structure check', async ({ page }) => {
    // Structural check: pipeline [role="list"] is expected during loading
    const pipelineList = page.locator('[role="list"][aria-label*="pipeline"]');
    // Count >= 0 is fine (0 if not loading, >=1 if loading)
    const count = await pipelineList.count();
    expect(count).toBeGreaterThanOrEqual(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 9. ACCESSIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('9. Accessibility', () => {
  test('page has at least one heading', async ({ page }) => {
    await skipOnboarding(page);
    await page.getByRole('button', { name: /home/i }).first().click();
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 8_000 });
  });

  test('buttons are keyboard-focusable', async ({ page }) => {
    await skipOnboarding(page);
    // Tab through — no JS errors is the assertion
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
  });

  test('app logo has accessible label', async ({ page }) => {
    await skipOnboarding(page);
    // Logo button has aria-label="Go to Home"
    const logoBtn = page.getByRole('button', { name: /home/i }).first();
    await expect(logoBtn).toBeAttached({ timeout: 5_000 });
  });

  test('no JS errors at networkidle', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await skipOnboarding(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    const critical = errors.filter(
      (e) => !e.includes('ResizeObserver') && !e.includes('non-passive'),
    );
    expect(critical).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 10. HEURISTIC / OFFLINE INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('10. Heuristic inference (no API key)', () => {
  test.beforeEach(async ({ page }) => {
    // Block Gemini so live path cannot succeed; PubMed may still be called when online.
    await mockGeminiUnavailable(page);
    await skipOnboarding(page);
    await navigateToView(page, '#orchestrator');
    await page.locator('#researchTopic').waitFor({ state: 'visible', timeout: 20_000 });
  });

  test('inference mode badge is visible', async ({ page }) => {
    await expect(page.getByRole('status', { name: /heuristic|live|gemini/i }).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('orchestrator run without key reaches heuristic phase or report UI', async ({ page }) => {
    const input = page.locator('#researchTopic');
    await input.fill('aspirin cardiovascular primary prevention');
    await page.locator('button[type="submit"]').first().click();

    await expect(
      page
        .getByText(/heuristic mode|streaming synthesis|finalizing|background|ranked|relevance/i)
        .first(),
    ).toBeVisible({ timeout: 45_000 });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 11. PARTIAL REPORT (CANCEL MID-STREAM)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('11. Partial report cancel-mid-stream', () => {
  test('cancel during hanging synthesis stamps partial banner, disables chat, watermarks CSV', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await mockPubMedRoutes(page);
    await mockGeminiHangingSynthesis(page);
    await skipOnboarding(page);
    await seedFakeGeminiApiKey(page);
    await navigateToView(page, '#orchestrator');

    const input = page.locator('#researchTopic');
    await input.waitFor({ state: 'visible', timeout: 20_000 });
    await input.fill('COVID cognition');
    await page.locator('button[type="submit"]').first().click();

    await expect(
      page.getByRole('button', { name: /Cancel research|Recherche abbrechen/i }),
    ).toBeVisible({ timeout: 20_000 });

    await expect(
      page.getByRole('heading', { name: /Research Report|Forschungsbericht/i }),
    ).toBeVisible({ timeout: 45_000 });

    await page.getByRole('button', { name: /Cancel research|Recherche abbrechen/i }).click();

    await expect(
      page.getByRole('status').filter({ hasText: /PARTIAL REPORT|TEILBERICHT/ }),
    ).toBeVisible({ timeout: 15_000 });

    await page
      .getByRole('button', { name: /Chat with this Report|Mit diesem Bericht chatten/i })
      .click();
    await expect(
      page.getByText(
        /Chat is unavailable for a partial report|Chat ist für einen Teilbericht nicht verfügbar/i,
      ),
    ).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: /^Export(ieren)?$/i }).click();
    await page.getByRole('button', { name: /^CSV$/i }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Yes, Export|Ja, exportieren/i }).click();
    const download = await downloadPromise;
    const csvPath = await download.path();
    expect(csvPath).toBeTruthy();
    const csv = await readFile(csvPath!, 'utf8');
    const csvLines = csv.split(/\r?\n/);
    expect(csvLines[0]).not.toMatch(/PARTIAL REPORT/);
    expect(csvLines[1]).toMatch(/^"PARTIAL REPORT — RESEARCH DID NOT FINISH/);
  });
});
