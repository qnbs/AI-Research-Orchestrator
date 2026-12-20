# GEMINI.md — Antigravity / Gemini CLI Adapter

This repository uses **[`AGENTS.md`](./AGENTS.md)** as its canonical agent instruction manual. Read and follow it in full together with its required-reading chain — do not duplicate policies here:

1. [`AGENTS.md`](./AGENTS.md) — project architecture, runtime invariants, conventions, and testing policy
2. [`.github/copilot-instructions.md`](./.github/copilot-instructions.md) — stack and safety summary
3. [`.cursor/index.mdc`](./.cursor/index.mdc) and [`.cursor/rules/*.mdc`](./.cursor/rules/) — modular rules (`000` catalog, `001` security, `010` English content, `011`/`013` dual merge gate, `012` Dependabot, `100`–`850` domain rules)
4. [`docs/adr/README.md`](./docs/adr/README.md) — Architecture Decision Records
5. [`docs/ci-branch-governance.md`](./docs/ci-branch-governance.md), [`docs/pr-merge-gate.md`](./docs/pr-merge-gate.md), [`docs/agent-execution-playbook.md`](./docs/agent-execution-playbook.md), and [`docs/project-facts.json`](./docs/project-facts.json)

If any summary conflicts with canonical sources or live CI gates, **`AGENTS.md`**, **`.cursor/rules/011-coderabbit-pr-gate.mdc`**, and live workflow definitions win.
