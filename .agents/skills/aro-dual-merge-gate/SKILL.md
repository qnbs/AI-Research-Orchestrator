---
name: aro-dual-merge-gate
description: Prepare, review, or merge an AI Research Orchestrator pull request, including review correction and exact-head CI evidence.
---

# PR delivery

1. Read the [merge gate](../../../docs/pr-merge-gate.md#quiescence-predicate-restated-from-011-step-7) and the [blocking checks inventory](../../../docs/ci-branch-governance.md). Capture the current PR head SHA before collecting results.
2. Use the [review correction loop](../../../.cursor/rules/013-pr-review-correction-loop.mdc) to collect review bodies as well as threads. Recheck the head after a push and use the canonical arrival and disposition rules before declaring quiescence.
3. Use the [execution playbook](../../../docs/agent-execution-playbook.md) to record the PR, resulting main, and deployed evidence under their respective SHAs.
