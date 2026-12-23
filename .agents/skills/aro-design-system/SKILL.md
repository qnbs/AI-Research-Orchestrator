---
name: aro-design-system
description: Apply the AI Research Orchestrator design system when changing colors, typography, layout, shared UI components, charts, or theme behavior.
---

# Design system

- Read the [design system](../../../docs/design-system.md) before changing anything visible. Use its color roles; fixed Tailwind palette classes fail lint.
- Reuse shared components from `src/components/ui/` before writing a new `<button>`, card or dialog. Keep one name per destination in English and German, as listed in #536.
- Open the rendered result before claiming it works: light, dark and matrix, English and German, desktop and phone. The [UX baseline](../../../docs/ux-baseline.md) uploads these images and rejects new overflow, heading and contrast defects.
- Apply the [UI rules](../../../.cursor/rules/300-ui-components.mdc) for motion, focus and accessible names.
