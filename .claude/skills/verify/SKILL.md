---
name: verify
description: Check a visible or behavioral change of this app in a real browser before calling it done - light and dark, phone and desktop, English and German, console without errors.
---

# Verify a change in the browser

1. **Pick the flow.** Name the steps a user takes to reach the change and what they must see at the end. A build or unit test does not replace this.
2. **Start the server** with `pnpm run dev` in the background and stop it at the end. Check first that port 3000 is not taken by another checkout.
3. **Reuse a scenario** from `src/test/e2e/ux/surfaces.ts` if one reaches the change:

   ```bash
   VERIFY_SCENARIO=run-complete pnpm exec playwright test -c playwright.verify.config.ts
   ```

   Without a scenario that fits, or for further steps, write a scratch file outside the repository and add `VERIFY_FLOW=/absolute/path/flow.ts`. It runs after the scenario, `empty` by default:

   ```ts
   export default async ({ page, expect, locale }) => {
     await page.goto('/#settings');
     await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
   };
   ```

4. **Look at the pictures** in `verify-output/`. The run fails on page errors, sideways scrolling and console errors (except for blocked requests to other origins and one known CSP message), but only you can see whether the change looks right.
5. **Prove the check.** For a bug fix, the flow has to fail on `main`.
6. **Report** what you ran, what you saw and what you did not check. Real provider calls are never made here, so list them as not tested.

One run opens eight pages one after another, about seven minutes on a weak machine. Run nothing heavy beside it there and use `-g "light de phone"` while you work. Leave the full suites, other browsers and the matrix theme to GitHub Actions. For offline and install behavior use the `aro-offline-pwa-a11y` skill.
