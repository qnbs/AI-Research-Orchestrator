/**
 * Multi-provider Settings flow — provider dropdown + heuristic mode chrome.
 * Ollama health probes are mocked (no live Local AI server required).
 */
import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';
import { navigateToView, skipOnboarding } from './e2eHelpers';
import { mockEuropePmcRoutes, mockPubMedRoutes } from './fixtures/networkMocks';
import {
  ANSWERING_MODEL,
  FREE_MODEL,
  mockOpenRouter,
  OPENROUTER_KEY,
} from './fixtures/openRouterMocks';
import {
  OLLAMA_E2E_LOOPBACK,
  configureOllamaLoopback,
  mockOllamaHealthy,
  mockOllamaUnavailable,
} from './ollamaMocks';

async function openAiConfiguration(page: Page) {
  await navigateToView(page, '#settings');
  const aiTab = page.getByRole('tab', { name: /AI Configuration|KI-Konfiguration/i });
  await aiTab.waitFor({ state: 'visible', timeout: 10_000 });
  await aiTab.click();
  await page.locator('#ai-provider').waitFor({ state: 'visible', timeout: 10_000 });
}

test.describe('Provider selection flow', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboarding(page);
    await openAiConfiguration(page);
  });

  test('AI provider select lists all built-in providers', async ({ page }) => {
    const select = page.locator('#ai-provider');
    await expect(select).toBeVisible();
    const options = select.locator('option');
    await expect(options).toHaveCount(6);
    await expect(select.locator('option[value="gemini"]')).toHaveCount(1);
    await expect(select.locator('option[value="openai"]')).toHaveCount(1);
    await expect(select.locator('option[value="anthropic"]')).toHaveCount(1);
    await expect(select.locator('option[value="openrouter"]')).toHaveCount(1);
    await expect(select.locator('option[value="ollama"]')).toHaveCount(1);
    await expect(select.locator('option[value="heuristic"]')).toHaveCount(1);
  });

  test('switching provider updates the select value', async ({ page }) => {
    const select = page.locator('#ai-provider');
    for (const id of ['openai', 'anthropic', 'openrouter', 'ollama', 'gemini'] as const) {
      await select.selectOption(id);
      await expect(select).toHaveValue(id);
    }
  });

  test('heuristic provider shows offline/non-AI description', async ({ page }) => {
    const select = page.locator('#ai-provider');
    await select.selectOption('heuristic');
    await expect(select).toHaveValue('heuristic');
    // Either availability message is fine — both prove the heuristic branch rendered.
    await expect(
      page
        .getByText(
          /non-ai programmatic research engine|determinist|offline|costs nothing|unavailable in this environment/i,
        )
        .first(),
    ).toBeVisible({ timeout: 5_000 });
  });

  test('model field remains visible after provider change', async ({ page }) => {
    const select = page.locator('#ai-provider');
    await select.selectOption('openai');
    await expect(page.locator('#ai-model')).toBeVisible({ timeout: 5_000 });
    await select.selectOption('anthropic');
    await expect(page.locator('#ai-model')).toBeVisible({ timeout: 5_000 });
  });

  test('Ollama health panel diagnoses unavailable server', async ({ page }) => {
    await mockOllamaUnavailable(page);

    const select = page.locator('#ai-provider');
    await select.selectOption('ollama');
    await expect(page.getByTestId('ollama-health-panel')).toBeVisible({ timeout: 5_000 });
    await configureOllamaLoopback(page);
    await expect(page.getByTestId('ollama-health-fail')).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText(/Local AI runs the model|Local AI führt das Modell/i),
    ).toBeVisible();
  });

  test('Ollama health panel lists discovered models when available', async ({ page }) => {
    await mockOllamaHealthy(page);

    const select = page.locator('#ai-provider');
    await select.selectOption('ollama');
    await expect(page.getByTestId('ollama-health-panel')).toBeVisible({ timeout: 5_000 });
    await configureOllamaLoopback(page);
    await expect(page.locator('#ai-base-url')).toHaveValue(OLLAMA_E2E_LOOPBACK);
    await expect(page.getByTestId('ollama-health-ok')).toBeVisible({ timeout: 15_000 });
    // Prove the panel probed the configured loopback, not a silent localhost fallback.
    await expect(page.getByTestId('ollama-health-ok')).toContainText('127.0.0.1');
    await expect(page.getByTestId('ollama-discovered-models')).toBeVisible();
    await expect(
      page.getByTestId('ollama-discovered-models').locator('option[value="llama3.1:8b"]'),
    ).toHaveCount(1);
  });
});

async function openOpenRouterSettings(page: Page) {
  await skipOnboarding(page);
  await openAiConfiguration(page);
  await page.locator('#ai-provider').selectOption('openrouter');
}

async function saveOpenRouterKey(page: Page) {
  await page.locator('#api-key-input').fill(OPENROUTER_KEY);
  await page
    .getByRole('tabpanel')
    .getByRole('button', { name: /^save$/i })
    .first()
    .click();
  await expect(page.getByText(/API key saved securely/i)).toBeVisible();
}

async function startOpenRouterResearch(page: Page) {
  await navigateToView(page, '#orchestrator');
  await page.locator('#researchTopic').fill('COVID cognition with a free model');
  await page.locator('button[type="submit"]').first().click();
  await expect(page.getByRole('heading', { name: 'Research Report' })).toBeVisible({
    timeout: 45_000,
  });
}

async function selectFreeGlmModel(page: Page) {
  await page.getByRole('button', { name: 'Choose a model' }).click();
  const picker = page.getByRole('dialog', { name: 'OpenRouter models' });
  // Without JSON a run would fail, so such models are hidden at first.
  await expect(picker.getByText('Nemotron 3 Ultra')).toHaveCount(0);
  await picker.getByRole('searchbox').fill('glm');
  await picker.getByRole('button', { name: /GLM 5\.3/ }).click();
  await expect(picker).toHaveCount(0);
  await expect(page.locator('#ai-model')).toHaveValue(FREE_MODEL);
}

async function exportCsvAndVerifyOrigin(page: Page) {
  await page
    .getByRole('button', { name: /export/i })
    .first()
    .click();
  await page.getByRole('button', { name: 'CSV', exact: true }).click();
  const download = page.waitForEvent('download');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /export/i })
    .last()
    .click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(csv).toContain(`answered by: ${ANSWERING_MODEL}`);
}

test.describe('OpenRouter', () => {
  test('runs from the model choice to report, chat and export with a free model', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await mockPubMedRoutes(page);
    await mockEuropePmcRoutes(page);
    const { sent } = await mockOpenRouter(page);
    await openOpenRouterSettings(page);
    await saveOpenRouterKey(page);
    await selectFreeGlmModel(page);
    await page.getByRole('button', { name: 'Test connection and show limits' }).click();
    await expect(page.getByText(/42 of 50 requests left today/)).toBeVisible();

    await startOpenRouterResearch(page);
    const origin = page.getByText(`Answered by: ${ANSWERING_MODEL}`);
    await expect(origin).toBeVisible({ timeout: 30_000 });
    await expect(origin).toContainText('only providers that do not collect prompts');
    await expect(page.getByText(/The study reports brain fog/)).toBeVisible();

    await exportCsvAndVerifyOrigin(page);

    await page.getByRole('heading', { name: /Chat with this Report/ }).click();
    await page.getByPlaceholder(/follow-up question/i).fill('What was measured?');
    await page.getByRole('button', { name: /^send/i }).click();
    await expect(page.getByText('The study measured cognition.')).toBeVisible();

    // Queries, ranking, synthesis and chat: always the chosen model, never collected or charged.
    expect(sent).toHaveLength(4);
    for (const { model, provider } of sent) {
      expect(model).toBe(FREE_MODEL);
      expect(provider).toMatchObject({
        data_collection: 'deny',
        max_price: { prompt: 0, completion: 0 },
      });
    }
  });

  for (const [limitAt, sectionHeading, kept] of [
    ['ranking', /Articles found, not rated/, 'Not rated'],
    ['synthesis', /Ranked Articles/, '92'],
  ] as const) {
    test(`keeps the finished parts when the daily limit ends the ${limitAt}`, async ({ page }) => {
      test.setTimeout(120_000);
      await mockPubMedRoutes(page);
      await mockEuropePmcRoutes(page);
      await mockOpenRouter(page, { limitAt });
      await openOpenRouterSettings(page);
      await saveOpenRouterKey(page);
      await startOpenRouterResearch(page);
      await expect(
        page.getByRole('status').filter({ hasText: 'PARTIAL REPORT — this research run stopped' }),
      ).toBeVisible();
      await expect(
        page
          .getByRole('status')
          .filter({ hasText: 'Partial report — review or resume from checkpoint' }),
      ).toBeVisible();
      await expect(page.getByText(/daily limit/i).first()).toBeVisible();
      await page.getByRole('heading', { name: sectionHeading }).click();
      await expect(page.getByRole('heading', { name: /COVID Cognition Study/ })).toBeVisible();
      await expect(page.getByText(kept, { exact: true }).first()).toBeVisible();
    });
  }
});

test.describe('OpenRouter sign-in', () => {
  test('signs in at OpenRouter and leaves no code in the address', async ({ page }) => {
    const mock = await mockOpenRouter(page);
    await openOpenRouterSettings(page);
    await page.getByRole('button', { name: 'Sign in with OpenRouter' }).click();
    await expect(page.getByText(/Signed in with OpenRouter/)).toBeVisible({ timeout: 30_000 });
    expect(mock.authKeyExchanges).toBe(1);
    expect(new URL(page.url()).search).toBe('');
    await openAiConfiguration(page);
    await expect(page.locator('#ai-provider')).toHaveValue('openrouter');
    await expect(page.getByText(/key is stored securely/i)).toBeVisible();
  });

  test('rejects an OpenRouter callback with a wrong state and stores no key', async ({ page }) => {
    const mock = await mockOpenRouter(page, { tamperState: true });
    await openOpenRouterSettings(page);
    await page.getByRole('button', { name: 'Sign in with OpenRouter' }).click();
    await expect(page.getByText(/does not belong to this window/i)).toBeVisible({
      timeout: 30_000,
    });
    expect(mock.authKeyExchanges).toBe(0);
    expect(new URL(page.url()).search).toBe('');
    await openAiConfiguration(page);
    await page.locator('#ai-provider').selectOption('openrouter');
    await expect(page.getByText(/key is stored securely/i)).toHaveCount(0);
  });
});
