# Design

One page on how the app should feel. Tokens, components and class names are in the [design system](design-system.md); measured checks are in the [UX baseline](ux-baseline.md).

## Character

A calm instrument for reading. Content comes first, decoration stays in the page background, and nothing competes with the report.

## Idea: under the lens

> Draft for the owner's decision in #609.

The logo is a microscope, and the app works like one.

- **Three depths.** Overview, abstract, passage: always in this order, with the same three signs, in results, report and library. Going deeper keeps the place on the page.
- **One slide per article.** Every article is a specimen slide with a label at its end: year, kind of study, journal, source. The fields and their order never change. In a dense list the labels form one band, on a phone the slide stands upright with its label on top.
- **Bright field, dark field, fluorescence.** These are the light, the dark and the matrix theme.
- **Two stains.** Violet with `=` supports, pink with `≠` contradicts, a dashed grey `?` is unclear. The word always stands next to the sign.
- **What you read is set in the serif, what you operate is set in the system font.**

The memorable part is the step from a sentence to the passage it rests on. Everything around it stays quiet.

## Principles

1. **One main action per area.** Everything else is quieter. Red is only for the step that destroys something.
2. **Say what happened and what to do next.** Empty, loading, failed and partial states each have their own words and an action.
3. **Plain words.** The same thing has the same name everywhere, in English and German.
4. **Phone and desktop are equal.** Targets are 44 px, nothing scrolls sideways at 320 px, and nothing needs a mouse to appear.
5. **Light, dark and matrix are equal.** Text reaches a contrast of 4.5:1 in each of them, and meaning never depends on color alone.
6. **Keyboard and screen reader reach everything.** Focus is visible, and state is announced and not only shown.
7. **Motion explains or stays away.** Reduced motion is respected.
8. **Reports also work on paper.** Print and PDF carry the same content and the same numbers as the screen.

## Before you change something visible

Reuse a shared component first. Then check the result with the [`verify` skill](../.claude/skills/verify/SKILL.md).
