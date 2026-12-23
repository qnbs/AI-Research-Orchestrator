import { defineConfig } from '@playwright/test';
import uxConfig from './playwright.ux.config';

/** On-demand browser check of one flow, see `.claude/skills/verify/SKILL.md`. Not part of CI. */
export default defineConfig({
  ...uxConfig,
  testDir: './src/test/e2e/maintainer',
  testMatch: '**/verify.spec.ts',
  workers: 1,
});
