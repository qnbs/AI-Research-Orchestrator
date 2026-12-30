# Design

One page on how the app should feel. Tokens, components and class names are in the [design system](design-system.md); measured checks are in the [UX baseline](ux-baseline.md).

## Character

A calm instrument for reading. Content comes first, decoration stays in the page background, and nothing competes with the report.

The chosen direction is "Under the lens" (#615): three depths like three objectives (overview, abstract, passage), every article is a slide with the same label, and two stains show "supports" and "contradicts", always with the word. Light is brightfield, dark is darkfield, matrix is fluorescence.

## Principles

1. **One main action per area.** Everything else is quieter. A red button is only for the step that destroys something; red text marks errors and low values.
2. **Say what happened and what to do next.** Empty, loading, failed and partial states each have their own words and an action.
3. **Plain words.** The same thing has the same name everywhere, in English and German.
4. **Phone and desktop are equal.** Targets are 44 px (36 px only in banners and dense lists), nothing scrolls sideways at 320 px, and nothing needs a mouse to appear.
5. **Light, dark and matrix are equal.** Text reaches a contrast of 4.5:1 in each of them (large text 3:1), and meaning never depends on color alone.
6. **Keyboard and screen reader reach everything.** Focus is visible, and state is announced and not only shown.
7. **Motion explains or stays away.** Reduced motion is respected.
8. **Reports also work on paper.** Print and PDF carry the same content and the same numbers as the screen.

## Before you change something visible

Reuse a shared component first. Then check the result with the [`verify` skill](../.claude/skills/verify/SKILL.md).
