# Design system

The app is a calm instrument for searching and reading scientific literature. Type, spacing and line length carry the design. Color carries meaning.

Tokens live in `src/index.css`. `scripts/check-contrast.mjs` checks them, and the [UX baseline](ux-baseline.md) measures the rendered pages.

## Rules

1. **Use tokens, not palette classes.** `text-red-400` ignores the theme and fails lint. `text-danger` switches with it, so no `dark:` pair is needed.
2. **Turquoise means action or selection.** Headings use `text-text-primary`.
3. **Status is never color alone.** Add a word or an icon with a label.
4. **Do not dim text with opacity.** Use `text-text-secondary`. An unavailable target dims its icon and explains why.
5. **Effects belong to the page background.** No gradients, glow or glass on text, buttons and content.

## Color roles

| Role                                  | Classes                                                                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Page, card, hovered row               | `bg-background`, `bg-surface`, `bg-surface-hover`                                              |
| Main and supporting text              | `text-text-primary`, `text-text-secondary`                                                     |
| Component edge, decorative line       | `border-border`, `border-border-subtle`                                                        |
| Action or selection                   | `text-brand-accent`, `bg-brand-accent text-brand-text-on-accent`                               |
| Success, warning, danger, information | `text-success`, `bg-success/10`, `border-success/20`; the same for `warning`, `danger`, `info` |
| Destructive button                    | `bg-danger text-background`, built into `<UiButton variant="danger">`                          |

Text on a tint uses the tint's own token, for example `bg-warning/10 text-warning`. Tints stay at 15 % or below, because contrast is checked up to there.

## Page heading

Every view and every state of it, empty ones included, starts with `<PageHeader title description action>` (`src/components/ui/PageHeader.tsx`). It holds the only `h1`. Everything below starts at `h2`. The UX baseline fails on a missing, hidden or second `h1`.

## Buttons

Buttons come from `src/components/ui/UiPrimitives.tsx`. A raw `<button>` is for controls that are no plain action, such as tabs, menu items and accordion headings.

| Job                                                 | Component                            |
| --------------------------------------------------- | ------------------------------------ |
| Main action of an area, once per area               | `<UiButton>`                         |
| Any other action                                    | `<UiButton variant="secondary">`     |
| Action that should stay in the background           | `<UiButton variant="ghost">`         |
| The step that deletes something, after confirmation | `<UiButton variant="danger">`        |
| Action shown only as an icon                        | `<UiIconButton label="…">`           |
| Icon that deletes something                         | `<UiIconButton label tone="danger">` |

- Sizes: `md` is 44 px high and the default. `sm` (36 px) is for banners and dense lists, `lg` for the one main action of a page.
- An icon toggle sets `aria-pressed`; `UiIconButton` fills it while it is on.
- `isBusy` shows a spinner and blocks a second click. Do not build another spinner.
- The label says what happens: "Delete collection", not "OK".
- An unavailable button keeps readable text, so `disabled` needs no extra classes.

## Type

- Interface text and chart labels are at least 12 px (`text-xs`). Lint rejects smaller classes.
- Reading text (reports, abstracts, help) uses `text-text-primary` and at most 70 characters per line (`max-w-[70ch]`).
- Markdown is rendered only by `ScientificProse` (`src/components/ui/`). It sanitizes last, and `topHeading` puts the headings one level below the section title. Static JSX uses the class `scientific-prose`.
- The styles are written by hand in `src/index.css` instead of using `@tailwindcss/typography`: they need few rules, use our tokens in all three themes, and add no dependency.

## Charts

- Axis, legend and slice labels use `var(--color-text-secondary)` or `var(--color-text-primary)`, never the series color.
- Text inside a colored tile is dark in every theme, and the tile is opaque.
- Every chart has a table with the same data for screen readers.

## Slide, depths and stains

> Draft for the owner's decision in #609. Nothing here is built yet.

| Token            | Bright    | Dark      | Matrix    | Use                                                                              |
| ---------------- | --------- | --------- | --------- | -------------------------------------------------------------------------------- |
| `label`          | `#dfe7e7` | `#1d2735` | `#05301a` | Label end of a slide. Never put turquoise text on it (4.36:1 in the light theme) |
| `supports`       | `#54418f` | `#b3a2f0` | `#c3b4ff` | Sign `=` and the word                                                            |
| `contradicts`    | `#a8305f` | `#f48db2` | `#ff9cc2` | Sign `≠` and the word                                                            |
| `text-secondary` | as today  | as today  | as today  | Dashed sign `?` and the word "unclear"                                           |

- **Label.** Year, source, kind of study, journal. A missing year reads "No year". A preprint has a dashed frame. A retracted article has an inverted label that names the year of the retraction, and is not used in a report.
- **Pooled evidence.** Meta-analyses and systematic reviews show two more glass edges at the bottom, like a stack of slides. The kind of study is still written out.
- **Depth.** One radio group with three options, operated by click or arrow keys. In the abstract the passage is underlined; at the third depth it is set larger and the sentence before it stays visible in grey.
- **Statement.** Behind each sentence stand sign, source numbers and word, for example "4, 5 support". The button opens the evidence below the paragraph, supporting sources on the left and contradicting ones on the right. A sentence without evidence says "no passage".
- **Corners** are 3 px on slides and 4 px on controls. Slides have a 3 px lower edge and no shadow.
- The two stains are almost equally bright. Without color only sign and word tell them apart, so neither may be dropped.

## Before a pull request

1. Run `pnpm run lint` and `pnpm run check:contrast`.
2. Look at the change in light, dark and matrix, in English and German, at 1440, 390 and 320 px. The UX baseline job uploads these images.
3. Remove fixed entries from `src/test/e2e/ux/known-issues.json`. Never add one.
