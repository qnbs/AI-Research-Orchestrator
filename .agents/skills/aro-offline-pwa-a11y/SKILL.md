---
name: aro-offline-pwa-a11y
description: Verify AI Research Orchestrator first-install offline boot, cache recovery, or accessible PWA and Help interactions.
---

# Offline and accessible PWA

- Read the [offline architecture decision](../../../docs/adr/0004-pwa-offline-strategy.md) before touching service worker registration, cache recovery, or base-path handling.
- Use the [PWA workflow](../../../.github/workflows/pwa-e2e.yml) for built-app registration and offline behavior. Exercise a fresh browser context with synthetic data. Check the first controlled reload and a lazy view when changing precaching. Check local research data survives cache recovery when changing that flow.
- Apply the [UI](../../../.cursor/rules/300-ui-components.mdc) and [testing rules](../../../.cursor/rules/800-testing-standards.mdc) to Help and recovery controls. Check keyboard navigation, focus, accessible names, and status feedback, and consult the [axe workflow](../../../.github/workflows/a11y.yml) for the hosted smoke gate.
