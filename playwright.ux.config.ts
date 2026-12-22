import { defineConfig, devices } from '@playwright/test';

/**
 * Rendered UX baseline lane (#509), one theme and locale per run (UX_THEME, UX_LOCALE).
 * Separate from playwright.config.ts because it needs service workers enabled: blocking
 * them raises the registration-failed banner and distorts every measurement.
 */
export default defineConfig({
  testDir: './src/test/e2e/ux',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 3 : 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'off',
    contextOptions: { reducedMotion: 'reduce' },
    serviceWorkers: 'allow',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--no-sandbox', '--disable-setuid-sandbox'] },
      },
    },
  ],
  webServer: {
    command: 'pnpm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
