# UX baseline

Rendered checks and screenshots for every view and key state (#509, part of #540).
Workflow: `.github/workflows/ux-baseline.yml`. Code: `src/test/e2e/ux/`.

## Coverage

Six parallel jobs cover dark, light and matrix in English and German. Each job visits every
surface at 1440, 390 and 320 CSS px.

| Scenario          | Surfaces                                                       |
| ----------------- | -------------------------------------------------------------- |
| `onboarding`      | First-run screen                                               |
| `demo/<view>`     | All eleven views with the demo library                         |
| `empty/<view>`    | Library, history, dashboard and collections without data       |
| `sample-topic`    | Search form opened from the sample topic                       |
| `run-empty`       | Search that finds no article                                   |
| `stored-report`   | Saved report, all sections open, with a table and a long query |
| `run-in-progress` | Search waiting for PubMed                                      |
| `run-complete`    | Finished report, heuristic mode                                |
| `run-partial`     | Report canceled during synthesis                               |
| `run-failed`      | PubMed unreachable                                             |
| `offline`         | Search form after the connection drops                         |

`run-complete` is also captured with print styles. `run-complete-print.jpg` shows the styles in one
piece at A4 width, `run-complete-print.pdf` the pages with their breaks. Every job, German ones
included, fails there on text below the contrast minimum, on overflow or on visible navigation.
Closed sections are part of that check, because they are printed.

All data is synthetic, and requests to external services are mocked or blocked.

## Checks

| Finding             | Meaning                                                                   |
| ------------------- | ------------------------------------------------------------------------- |
| `overflow@<width>`  | The document is wider than the viewport                                   |
| `h1-count:<n>`      | Assistive technology finds a number of `h1` elements other than one       |
| `h1-not-visible`    | No `h1` is visible on the page                                            |
| `contrast:<target>` | Text below 4.5:1, or below 3:1 for large text; judged in the English jobs |

Transitions and animations end at once while measuring. Service workers stay enabled, because
blocking them raises the registration-failed banner.

## Known issues

`src/test/e2e/ux/known-issues.json` lists the accepted findings per variant.

- A finding that is not listed fails the job.
- A listed finding that no longer occurs also fails the job. Remove it in the same pull request.
- The ratchet job fails when the list contains a finding that the base commit does not list for the same variant and surface. Replacing one defect with another therefore fails too.

After a repair, download the artifacts of the run and rebuild the list:

```bash
gh run download <run-id> --pattern 'ux-baseline-*' --dir ux-artifacts
node scripts/ux-known-issues.mjs collect ux-artifacts
```

Run a single surface locally, for example the light theme in German:

```bash
UX_THEME=light UX_LOCALE=de pnpm exec playwright test --config=playwright.ux.config.ts -g onboarding
```

## Not covered

A green run does not prove WCAG conformance. These need other evidence:

- hover, focus and error states, dialogs, menus and the command palette
- text over background images, pseudo-elements and content behind translucent fixed bars
- text that changes opacity while it is measured
- a second defect on the same surface whose tag and color classes match a listed one; this gap closes for a surface once its contrast entries are gone
- contrast of icons and other graphics (SC 1.4.11)
- Firefox, WebKit, real devices, screen readers, 200 % zoom and text-spacing overrides
- live-model reports and the PDF export
