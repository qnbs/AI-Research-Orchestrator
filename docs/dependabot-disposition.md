# Dependabot PR disposition (2026-07-16)

Consolidation PR: [#25](https://github.com/qnbs/AI-Research-Orchestrator/pull/25) (`cursor/dependabot-batch-eec8`, includes Phase 0 audit merge).

| PR  | Change                              | SemVer           | Disposition                                                                                                     | Validation / acceptance evidence                                                             | Owner / next action | Status |
| --- | ----------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------- | ------ |
| #21 | dompurify 3.4.2 → 3.4.11            | Patch            | **Superseded** — consolidated at **3.4.12** (security audit)                                                    | Covered by consolidation gates                                                               | Maintainers / none  | Closed |
| #20 | actions/checkout 4 → 7              | Major            | **Included** in deploy.yml + security.yml                                                                       | `typecheck`, `lint`, `test:coverage`, `build`, `pnpm audit --audit-level=high` green for #25 | Maintainers / none  | Closed |
| #17 | actions/upload-pages-artifact 3 → 5 | Major            | **Included**                                                                                                    | `typecheck`, `lint`, `test:coverage`, `build`, `pnpm audit --audit-level=high` green for #25 | Maintainers / none  | Closed |
| #15 | actions/configure-pages 4 → 6       | Major            | **Included**                                                                                                    | `typecheck`, `lint`, `test:coverage`, `build`, `pnpm audit --audit-level=high` green for #25 | Maintainers / none  | Closed |
| #14 | actions/deploy-pages 4 → 5          | Major            | **Included**                                                                                                    | `typecheck`, `lint`, `test:coverage`, `build`, `pnpm audit --audit-level=high` green for #25 | Maintainers / none  | Closed |
| #13 | actions/setup-node 4 → 6            | Major            | **Included** in deploy.yml + security.yml                                                                       | `typecheck`, `lint`, `test:coverage`, `build`, `pnpm audit --audit-level=high` green for #25 | Maintainers / none  | Closed |
| #12 | typescript-eslint 8.24.0 → 8.59.2   | Minor within 8.x | **Included** (^8.59.2)                                                                                          | Covered by consolidation gates                                                               | Maintainers / none  | Closed |
| #11 | @google/genai 1.43.0 → 1.52.0       | Minor            | **Included** (^1.52.0)                                                                                          | Covered by consolidation gates                                                               | Maintainers / none  | Closed |
| #10 | @vitest/coverage-v8 3.2.4 → 4.1.5   | Major            | **Merged** — Vitest **4.1.10** + `@vitest/coverage-v8` **4.1.10** on `main` (`6f756fa`); tracking PR #10 closed | `typecheck`, `lint`, `test:coverage`, `build` green on Vitest 4                              | Maintainers / none  | Closed |
| #9  | react 19.2.4 → 19.2.5               | Patch            | **Included** (^19.2.5, with react-dom)                                                                          | Covered by consolidation gates                                                               | Maintainers / none  | Closed |
| #8  | @tailwindcss/postcss 4.2.1 → 4.2.4  | Patch            | **Included** (^4.2.4)                                                                                           | Covered by consolidation gates                                                               | Maintainers / none  | Closed |
| #7  | dexie 4.3.0 → 4.4.2                 | Minor            | **Included** (^4.4.2)                                                                                           | Covered by consolidation gates                                                               | Maintainers / none  | Closed |
| #5  | framer-motion 12.35.1 → 12.38.0     | Minor            | **Included** (^12.38.0)                                                                                         | Covered by consolidation gates                                                               | Maintainers / none  | Closed |
| #4  | lucide-react 0.577.0 → 1.14.0       | Major            | **Included** (^1.14.0) — app uses custom icons primarily; gates green                                           | `typecheck`, `lint`, `test:coverage`, `build`, `pnpm audit --audit-level=high` green for #25 | Maintainers / none  | Closed |
| #2  | globals 15.14.0 → 17.6.0            | Major            | **Included** (^17.6.0)                                                                                          | `typecheck`, `lint`, `test:coverage`, `build`, `pnpm audit --audit-level=high` green for #25 | Maintainers / none  | Closed |
| #1  | terser 5.46.0 → 5.46.2              | Patch            | **Included** (^5.46.2)                                                                                          | Covered by consolidation gates                                                               | Maintainers / none  | Closed |

Also: vite/vitest security pins via workspace overrides; high+ audit clean (1 moderate remaining in protobufjs transitive).

## Related non-Dependabot PRs

| PR  | Notes                                                                                                                                                          | Status |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| #23 | Phase 0-only branch — fully included in #25                                                                                                                    | Closed |
| #24 | CodeRabbit UTG tests — useful cases absorbed into #25; original PR failed audit on stale main                                                                  | Closed |
| #19 | v0.2.0 deep audit (June) — P0 core superseded by Phase 0 in #25; `FeatureErrorBoundary` absorbed; remaining UI splits (AgentDebugger etc.) deferred to backlog | Closed |
| #18 | Cursor Cloud AGENTS notes — superseded by expanded English Cloud section in `AGENTS.md` on #25 (also largely on `main` via #22)                                | Closed |
| #10 | Vitest 4 — closed; disposition in main Dependabot table (`@vitest/coverage-v8` → 4.1.10 on `main`)                                                             | Closed |

## 2026-07-21 triage (post-PR#33 remediation sprint)

18 branches were open at the start of this pass (not 16, as an earlier estimate had it — recounted directly from `git branch -a`). All were re-verified against `main` individually rather than trusted at face value.

| PR  | Change                                         | SemVer             | Disposition                                                                                                          | Validation / acceptance evidence                                                                                                                                                                                                                                                                                                                                                      | Status         |
| --- | ---------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| #34 | actions/upload-artifact 4.6.2 → 7.0.1          | Major              | **Merged** directly                                                                                                  | `typecheck`/`lint`/`test:run` unaffected (Action-only change); PR CI green                                                                                                                                                                                                                                                                                                            | Closed         |
| #35 | actions/dependency-review-action 4.9.0 → 5.0.0 | Major              | **Merged** directly                                                                                                  | PR CI green                                                                                                                                                                                                                                                                                                                                                                           | Closed         |
| #36 | actions/setup-node 6.5.0 → 7.0.0               | Major              | **Merged** directly                                                                                                  | PR CI green                                                                                                                                                                                                                                                                                                                                                                           | Closed         |
| #38 | actions/checkout 7.0.0 → 7.0.1                 | Patch              | **Merged** directly                                                                                                  | PR CI green                                                                                                                                                                                                                                                                                                                                                                           | Closed         |
| #41 | gitleaks/gitleaks-action 2.3.9 → 3.0.0         | Major              | **Merged** directly                                                                                                  | PR CI green                                                                                                                                                                                                                                                                                                                                                                           | Closed         |
| #42 | @reduxjs/toolkit 2.11.2 → 2.12.0               | Minor              | **Merged** directly                                                                                                  | PR CI green                                                                                                                                                                                                                                                                                                                                                                           | Closed         |
| #43 | jsdom 28.1.0 → 29.1.1                          | Major (dev-only)   | **Merged** directly                                                                                                  | PR CI green, test:run unaffected                                                                                                                                                                                                                                                                                                                                                      | Closed         |
| #44 | autoprefixer 10.4.27 → 10.5.4                  | Patch              | **Merged** directly                                                                                                  | PR CI green                                                                                                                                                                                                                                                                                                                                                                           | Closed         |
| #47 | @types/react 19.2.14 → 19.2.17                 | Patch              | **Superseded** — consolidated into a manual bump (below) after hitting a real lockfile merge conflict against `main` | typecheck/lint/test:run green post-consolidation                                                                                                                                                                                                                                                                                                                                      | Closed         |
| #48 | lint-staged 15.4.3 → 17.1.0                    | Major (dev tool)   | **Superseded** — consolidated with #47 for the same reason                                                           | typecheck/lint/test:run green post-consolidation; new lint-staged UI confirmed working on the next commit                                                                                                                                                                                                                                                                             | Closed         |
| #37 | github/codeql-action/analyze 3.37.1 → 4.37.1   | Major              | **Superseded** — consolidated with #39/#40                                                                           | See below                                                                                                                                                                                                                                                                                                                                                                             | Closed         |
| #39 | github/codeql-action/init 3.37.1 → 4.37.1      | Major              | **Superseded** — consolidated with #37/#40                                                                           | See below                                                                                                                                                                                                                                                                                                                                                                             | Closed         |
| #40 | github/codeql-action/autobuild 3.37.1 → 4.37.1 | Major              | **Superseded** — consolidated with #37/#39                                                                           | Each of #37/#39/#40 individually **failed** CodeQL with `Loaded a configuration file for version 'X', but running version 'Y'` — the three components must move together. Bumped all three in one PR; CodeQL passes.                                                                                                                                                                  | Closed         |
| #45 | eslint-plugin-react-hooks 5.1.0 → 7.1.1        | Major (2 versions) | 🔴 **Stop-and-ask, user confirmed "fix all 26 now"** — merged via #62                                                | v7 bundles new React Compiler-readiness rules; live-tested and found 26 new errors (21 `set-state-in-effect`, 3 `immutability`, 2 `preserve-manual-memoization`) - none false positives, 2 were genuine latent bugs (stale-response guard, NaN-passthrough validation) found via the new rules. typecheck/tests/lint all green, CodeRabbit/Greptile loop run to 0 unresolved threads. | Closed         |
| #46 | fake-indexeddb 6.0.0 → 6.2.5                   | Minor (dev-only)   | **Merged** via #60 - real breaking change fixed, not a version-only bump                                             | Fixed `TypeError: Cannot redefine property: indexedDB` by adding `configurable: true` to `src/test/setup.ts`'s global mock. 338/338 tests green.                                                                                                                                                                                                                                      | Closed         |
| #49 | @anthropic-ai/sdk 0.39.0 → 0.112.3             | Pre-1.0 large jump | 🔴 **Stop-and-ask, user confirmed merge** — merged via #61                                                           | SDK's own CHANGELOG.md records zero BREAKING CHANGES entries across the entire 0.39.0->0.112.4 range. typecheck/tests/lint all green.                                                                                                                                                                                                                                                 | Closed         |
| #50 | @vitejs/plugin-react 5.1.4 → 6.0.3             | Major              | **Superseded** — landed on `main` via Vite 8 migration (#66); see 2026-08-01 section below                           | `typecheck`, `build`, `bundle:budget` green on Vite 8 migration (#66)                                                                                                                                                                                                                                                                                                                 | Closed via #66 |
| #51 | vite 6.4.3 → 8.1.5                             | Major (2 versions) | **Superseded** — `vite@8.1.5` + `@vitejs/plugin-react@^6.0.3` on `main`                                              | Rolldown migration verified; Lighthouse + bundle budget green (#66)                                                                                                                                                                                                                                                                                                                   | Closed via #66 |

## 2026-07-23 batch (#97–#106) — triaged, superseded by 2026-08-01 consolidation

All 10 created within a few minutes of each other (triggered by this session's earlier merges). **Disposition finalized in 2026-08-01 consolidation (#113, safe-minors PR) and majors audit (#113/#119)** — table below is historical triage; do not treat "Open" as current state.

| PR   | Change                                   | SemVer             | Runtime or dev-only | Risk assessment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Recommended disposition                                                        | Status                     |
| ---- | ---------------------------------------- | ------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | -------------------------- |
| #98  | openai 4.104.0 → 6.48.0                  | Major (2 versions) | Runtime             | 🔴 **Highest risk in this batch.** Skips v5 entirely. Backs `src/services/providers/openai.ts` - a real, user-facing provider. OpenAI's SDK has a history of real breaking changes across majors (client construction, streaming API shape). typecheck passing is reassuring (would catch renamed/removed methods our code calls) but not sufficient alone for a 2-major jump on a live API client - needs a manual read of the SDK's own CHANGELOG/migration notes before merging, same diligence as #49 (`@anthropic-ai/sdk`) got. | **Stop-and-ask** before merging - don't auto-merge on green CI alone.          | **Closed** (#113/#119)     |
| #101 | dexie-react-hooks 1.1.7 → 4.4.0          | Major (3 versions) | Runtime             | High jump on the library bridging Dexie/IndexedDB to React (`useLiveQuery` etc., used across the Knowledge Base). typecheck green is a good sign but a 3-major jump warrants checking the package's own changelog for `useLiveQuery` signature changes before merging.                                                                                                                                                                                                                                                               | **Stop-and-ask** before merging.                                               | **Closed** (#113)          |
| #104 | marked 13.0.3 → 18.0.7                   | Major (5 versions) | Runtime             | Markdown renderer, used for report/chat display. A 5-major jump is large; `marked` has changed its extension/options API across majors before. Check for any custom `marked.use()` extension config in this codebase that might reference a removed/renamed option.                                                                                                                                                                                                                                                                  | **Stop-and-ask** before merging.                                               | **Closed** (#113)          |
| #97  | react-redux 9.2.0 → 9.3.0                | Minor              | Runtime             | Same major version (9.x), low risk. Redux Toolkit itself (`@reduxjs/toolkit`) already handled a similar minor bump directly in a past batch (#42).                                                                                                                                                                                                                                                                                                                                                                                   | Safe to merge directly once CI is genuinely green (retry `review` once).       | **Closed** (consolidation) |
| #105 | recharts 3.8.0 → 3.10.0                  | Minor              | Runtime             | Same major version (3.x), used extensively for charts across the app (ADR 0005). Minor bumps within an already-adopted major are routine.                                                                                                                                                                                                                                                                                                                                                                                            | Safe to merge directly once CI is genuinely green.                             | **Closed** (consolidation) |
| #106 | @tanstack/react-virtual 3.13.21 → 3.14.8 | Minor              | Runtime             | Same major version, low risk.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Safe to merge directly once CI is genuinely green.                             | **Closed** (consolidation) |
| #99  | typescript-eslint 8.64.0 → 8.65.0        | Minor              | Dev-only (lint)     | Lint tooling only, no runtime impact. Low risk.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Safe to merge directly.                                                        | **Closed** (consolidation) |
| #102 | @types/jsdom 28.0.0 → 28.0.3             | Patch              | Dev-only (types)    | Type declarations only, zero runtime risk.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Safe to merge directly.                                                        | **Closed** (consolidation) |
| #103 | eslint-config-prettier 9.1.0 → 10.1.8    | Major (dev tool)   | Dev-only (lint)     | Just disables ESLint rules that conflict with Prettier - a major bump here is very low-risk by nature of what the package does (it can only ever turn MORE rules off, never introduce new lint failures). Still, worth confirming `pnpm run lint` stays 0 warnings/errors post-bump given the project's zero-warnings policy.                                                                                                                                                                                                        | Safe to merge after confirming lint stays clean.                               | **Closed** (consolidation) |
| #100 | rollup-plugin-visualizer 6.0.11 → 7.0.1  | Major (dev tool)   | Dev-only (build)    | Only used by the opt-in `pnpm run analyze` bundle-visualizer script (`ANALYZE=1`), not part of any CI gate or the normal build path. Low blast radius even if something broke.                                                                                                                                                                                                                                                                                                                                                       | Safe to merge directly; low priority to even verify given it's opt-in tooling. | **Closed** (consolidation) |

Branches also cleaned up this pass (all individually re-verified via two-dot tree-diff against `main`, not taken on the disposition doc's word alone, per the standing rule that content must be verified per-branch): `feature/journal-hub-multi-provider`, `feature/non-ai-programmatic-research-engine` (post-merge of its own tooling PR), `cursor/cloud-dev-env-setup-2873`, `cursor/phase0-audit-perfection-eec8`, `coderabbitai/utg/5daadbd`, `cursor/setup-dev-environment-e575`, `cursor/phase2-release-and-p2-rest-eec8` — all confirmed zero unique content vs `main`. Two more (`cursor/deep-audit-v0.2.0-4790`, `fix-author-query`) had apparent unique files that turned out to be pre-restructure path duplicates or clearly-superseded early drafts (same concept implemented differently under main's current names) — deleted after explicit user confirmation given the residual uncertainty.

## 2026-08-01 processing (Master Sprint Phase 4)

Consolidation PR: `cursor/dependabot-safe-minors-aa80` (safe same-major / patches / Actions + brace-expansion audit unblocker).

| PR   | Change                                          | Disposition                                      | Status          |
| ---- | ----------------------------------------------- | ------------------------------------------------ | --------------- |
| #97  | react-redux 9.2.0 → 9.3.0                       | **Included** in consolidation                    | Superseded      |
| #99  | typescript-eslint 8.64.0 → 8.65.0               | **Included** in consolidation                    | Superseded      |
| #100 | rollup-plugin-visualizer 6.0.11 → 7.0.1         | **Included** in consolidation                    | Superseded      |
| #102 | @types/jsdom 28.0.0 → 28.0.3                    | **Included** in consolidation                    | Superseded      |
| #103 | eslint-config-prettier 9.1.0 → 10.1.8           | **Included** in consolidation (lint stays 0)     | Superseded      |
| #105 | recharts 3.8.0 → 3.10.0                         | **Included** in consolidation                    | Superseded      |
| #106 | @tanstack/react-virtual 3.13.21 → 3.14.8        | **Included** in consolidation                    | Superseded      |
| #108 | anthropics/claude-code-action 1.0.181 → 1.0.183 | **Included** (SHA pin updated in both workflows) | Superseded      |
| #98  | openai 4.104.0 → 6.48.0                         | Dedicated audit PR (runtime major)               | Merged via #113 |
| #101 | dexie-react-hooks 1.1.7 → 4.4.0                 | Dedicated audit PR (runtime major)               | Merged via #113 |
| #104 | marked 13.0.3 → 18.0.7                          | Dedicated audit PR (runtime major)               | Merged via #113 |

Also included: `brace-expansion` override bump for GHSA-mh99-v99m-4gvg (required for `pnpm audit --audit-level=high` on current main).

## 2026-08-01 majors (#98 / #101 / #104)

Dedicated PR: `cursor/dependabot-majors-aa80`.

| PR   | Change                          | Audit notes                                                                                                                                                                                                                                       | Disposition  | Status                  |
| ---- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ----------------------- |
| #98  | openai 4.104.0 → 6.48.0         | SDK MIGRATION.md: our adapter only uses `chat.completions.create` + async iterator streaming + `dangerouslyAllowBrowser` — all still valid. Added `max_completion_tokens` for gpt-5/o-series (default model is gpt-5). Provider unit tests green. | **Included** | Superseded by majors PR |
| #101 | dexie-react-hooks 1.1.7 → 4.4.0 | **No runtime imports** of `dexie-react-hooks` / `useLiveQuery` remain in `src/` (Dexie is used only via `databaseService.ts`). Bump is lockfile-hygiene; package retained for documented stack parity.                                            | **Included** | Superseded by majors PR |
| #104 | marked 13.0.3 → 18.0.7          | Call sites use `marked.parse(..., { breaks, gfm })` and cast to `string`. Runtime check: still sync string (not Promise) with these options. DOMPurify sanitization path unchanged. typecheck + export tests green.                               | **Included** | Superseded by majors PR |

## 2026-08-01 — openai 6 → 7 (#98 retarget)

Dependabot retargeted #98 to **openai 6.48.0 → 7.1.0** after #113 landed 4→6. Dedicated PR: `cursor/openai-7-upgrade-aa80` pins **^7.2.0** (7.3.0 blocked by `minimumReleaseAge: 1440` until mature).

| Change                  | Audit notes                                                                                                                                                                                                                                                        | Disposition | Status          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | --------------- |
| openai ^6.48.0 → ^7.2.0 | Upstream 7.0.0 breaking change is **Node.js ≥22 only** (already `engines.node >=22.12.0`). Adapter still uses `chat.completions.create` + async iterator + `dangerouslyAllowBrowser`. `pnpm run typecheck` + `vitest run src/services/providers` (27 tests) green. | **Adopt**   | Closed via #119 |

## 2026-08-01 — Vite 8 / plugin-react 6 + remaining majors

| PR / change                                     | Disposition                                                                                                                                                                                                                                                            | Status                          |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| #50 `@vitejs/plugin-react` 5→6 / #51 `vite` 6→8 | **Landed on `main`** via dedicated Vite 8 migration (#66); `package.json` pins `vite@8.1.5` + `@vitejs/plugin-react@^6.0.3`                                                                                                                                            | Closed / superseded             |
| Vitest 3 → 4 + `@vitest/coverage-v8` 4          | **Adopted** (`vitest@^4.1.10`, `@vitest/coverage-v8@^4.1.10`). Constructor mocks must use `function`/`class` (not arrows); SW integrity tests avoid re-entrant `addEventListener` spies after `window.location` replacement. `test:run` 564/564 + coverage gate green. | Landed via dedicated upgrade PR |

## 2026-08-29 consolidation (rule 012)

Consolidation PR: [#263](https://github.com/qnbs/AI-Research-Orchestrator/pull/263), squash-merged to `main` as `a477df03`. Base: `main` after #259 (audit gate), #260 (partial-status), #261 (reduced motion), and #262 (ADR 0021 docs). **Skip** unused `lucide-react` (#248): `package.json` remains `^1.14.0`; the lockfile currently resolves `1.24.0`, which is the Dependabot from-version toward `1.30.0`. No `src/` imports — drop the unused package in a later dedicated PR rather than bumping it here.

| PR   | Change                                                                     | SemVer          | Disposition                                                                                              | Status            |
| ---- | -------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------- | ----------------- |
| #236 | marked 18.0.7 → 18.0.11                                                    | Patch           | **Included** (`^18.0.11`)                                                                                | Closed via #263   |
| #237 | globals 17.7.0 → 17.11.0                                                   | Minor (dev)     | **Included** (`^17.11.0`)                                                                                | Closed via #263   |
| #238 | lint-staged 17.1.1 → 17.3.0                                                | Minor (dev)     | **Included** (`^17.4.1` — caret resolved past 17.3.0)                                                    | Closed via #263   |
| #240 | pnpm/action-setup 6.0.9 → 6.0.10                                           | Patch (Actions) | **Included** SHA `0977fd9` in deploy/e2e/cross-browser/a11y/pwa-e2e/security                             | Closed via #263   |
| #241 | @playwright/test 1.61.1 → 1.62.1                                           | Minor (dev)     | **Included** (`^1.62.1`)                                                                                 | Closed via #263   |
| #242 | recharts 3.10.0 → 3.10.1                                                   | Patch           | **Included** (`^3.10.1`)                                                                                 | Closed via #263   |
| #243 | @types/node 26.1.1 → 26.3.0                                                | Minor (dev)     | **Included** (`^26.4.0` — caret resolved past 26.3.0)                                                    | Closed via #263   |
| #244 | @tanstack/react-virtual 3.14.8 → 3.14.10                                   | Patch           | **Included** (`^3.14.10`)                                                                                | Closed via #263   |
| #246 | @types/react 19.2.17 → 19.2.18                                             | Patch (dev)     | **Included** (`^19.2.18`)                                                                                | Closed via #263   |
| #247 | terser 5.49.0 → 5.51.0                                                     | Minor (dev)     | **Included** (`^5.51.2`)                                                                                 | Closed via #263   |
| #248 | lucide-react lockfile `1.24.0` → `1.30.0` (`package.json` still `^1.14.0`) | Minor           | **Skipped** in #263 — unused in `src/`. Removed in the 2026-08-31 consolidation instead of bumping #284. | Closed via wave 2 |

## 2026-08-31 consolidation (rule 012)

Consolidation PR: #286 (`cursor/chore-dependabot-2026-08-31-7093`), squash-merged. TypeScript 6 (#274) landed as **#289** (`cursor/chore-typescript-6-7093`). **Remove** unused `lucide-react` instead of bumping #284 (landed in #286).

| PR   | Change                                             | SemVer          | Disposition                                                                                                                                                      | Status          |
| ---- | -------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| #274 | typescript 5.8.3 → 6.0.3                           | Major (dev)     | **Included** in #289. `tsc --noEmit` + ESLint zero-warning on 6.0.3. Workspace peer pin `6.0.3`. No compiler-option ADR (`strict` already on). Not TypeScript 7. | Landed #289     |
| #275 | dexie 4.4.4 → 4.4.5                                | Patch           | **Included** (`^4.4.5`). `databaseService.upgrade.test.ts` 3/3 green.                                                                                            | Closed via #286 |
| #276 | typescript-eslint 8.65.0 → 8.68.0                  | Minor (dev)     | **Included** (`^8.68.0`; lockfile resolved **8.69.0**). Lint zero-warning.                                                                                       | Closed via #286 |
| #277 | sharp 0.35.3 → 0.35.4                              | Patch (dev)     | **Included** (`^0.35.4`). Icons path still works (`pnpm run build`).                                                                                             | Closed via #286 |
| #278 | `@axe-core/playwright` 4.12.1 → 4.13.0             | Minor (dev)     | **Included** (`^4.13.0`). Watch a11y CI.                                                                                                                         | Closed via #286 |
| #279 | anthropics/claude-code-action 1.0.206 → 1.0.210    | Patch (Actions) | **Included** commit SHA `a874e9e` (v1.0.210 tag peeled to commit, not the annotated-tag object).                                                                 | Closed via #286 |
| #280 | jsdom 29.1.1 → 30.0.1 + `@types/jsdom` 28.0.3 → 30 | Major (dev)     | **Included** after `pnpm run test:run` 125/125. Dev-only test DOM.                                                                                               | Closed via #286 |
| #281 | `@vitejs/plugin-react` 6.0.3 → 6.1.1               | Minor (dev)     | **Included** (`^6.1.1`). Build + CSP hash patch + bundle budget green.                                                                                           | Closed via #286 |
| #282 | `@eslint/js` 9.39.4 → 9.39.5                       | Patch (dev)     | **Included** (`^9.39.5`).                                                                                                                                        | Closed via #286 |
| #283 | rollup-plugin-visualizer 7.0.1 → 7.1.1             | Minor (dev)     | **Included** (`^7.1.1`). Analyze-only.                                                                                                                           | Closed via #286 |
| #284 | lucide-react 1.24.0 → 1.35.0                       | Minor           | **Skipped bump. Removed** unused package + `vite.config.ts` `manualChunks` entry. No `src/` imports.                                                             | Closed via #286 |

August 29 Actions rows (#255–#258) remain in the 2026-08-29 table only (closed via #263). They are not part of this wave.

## 2026-09-03 — DOMPurify 3.4.13 (rule 012)

Single open Dependabot PR; patch on a production sanitizer. Adopt PR: [#296](https://github.com/qnbs/AI-Research-Orchestrator/pull/296) (`cursor/deps-dompurify-3413-52dc`). Not folded into the in-flight UI PR (#294).

| PR   | Change                    | SemVer | Disposition                                                                                                                                                                                                                                                                                                                                                       | Validation / acceptance evidence                                                                                                                                                          | Status             |
| ---- | ------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| #295 | dompurify 3.4.12 → 3.4.13 | Patch  | **Adopt.** Upstream 3.4.13 fixes hook removal during `IN_PLACE`, a hook clone-guard bypass, and `ownerDocument` clobbering during `IN_PLACE`. Call sites (`ReportDisplay`, `ChatInterface`, `ResearchResultsPanel`, `AuthorProfileView`, `exportText.stripHtmlTags`) use `sanitize` / `RETURN_DOM_FRAGMENT` only — no `IN_PLACE`, no `addHook`. Prefer the patch. | `typecheck` / `lint` / `format:check` on the bump commit; scoped Vitest for `ReportDisplay` + `exportService` HTML-strip path; #295 CI (deploy typecheck/lint/tests + Chromium E2E) green | Superseded by #296 |

## 2026-10-01 — full Dependabot consolidation (rule 012)

Consolidation PR: **#344** (`cursor/dependabot-d0-consolidation-d4f6`). Supersedes agent PRs #341–#343 and open Dependabot #314–#340.

| PR                                | Change                               | Disposition                                                                                                 |
| --------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| #337, #339–#340                   | CodeQL action 4.37.9 → 4.38.2        | **Included** — SHA `2892aa5e…` in `security.yml`                                                            |
| #331                              | pnpm/action-setup 6.0.10 → 6.1.0     | **Included** — SHA `ea17c68d…` all workflows                                                                |
| #334                              | codecov-action 5.5.5 → 7.1.1         | **Included** — SHA `303a32d7…` in `deploy.yml`                                                              |
| #314                              | deploy-pages 5.0.0 → 5.0.1           | **Included** — SHA `368f8252…`                                                                              |
| #338                              | claude-code-action 1.0.235 → 1.0.236 | **Merged** via #352 (SHA `8ce9314…`, `basic-ftp` pin)                                                       |
| #325                              | dompurify 3.4.13 → 3.4.14            | **Superseded** — consolidated at **3.4.16** (Wave C) + `minimumReleaseAgeExclude`                           |
| #321                              | @google/genai → 2.21.0               | **Included** (^2.21.0, exclude for maturity gate)                                                           |
| #319                              | openai → 7.10.0                      | **Superseded** — consolidated at **7.17.0** (mature)                                                        |
| #326                              | Vitest 4 → 5                         | **Included** — vitest + `@vitest/coverage-v8` **5.0.3**; `setup.ts` uses `@testing-library/jest-dom/vitest` |
| #316–#317, #315, #322, #318, #323 | dev patch minors                     | **Included**                                                                                                |
| #324                              | framer-motion 13.x                   | **Included** — ^13.2.0 (13.4.x) + maturity exclude                                                          |
| Anthropic SDK bump                | 0.112 → 0.130                        | **Included** — ^0.130.0 + maturity exclude                                                                  |

Also bundles audit baseline (#341), settings import P1 (#342), dead deps (#343).

## 2026-10-01 — Wave F (post-consolidation)

| PR   | Change              | Disposition                                    |
| ---- | ------------------- | ---------------------------------------------- |
| #349 | openai → **7.25.0** | **Merged** when green — 7.x patch, tests green |

Superseded open PRs **#341**, **#342**, **#343**: content on `main` via **#344**; close with link to `docs/audits/2026-10-01-wave-closeout.md`.

## 2026-10-03 — Dependabot queue (empty) + proactive patch consolidation

**Inventory (2026-10-03 UTC):** `gh pr list --author app/dependabot` returned **0** open PRs. Dependabot alerts API **403** on the cloud agent token — local `pnpm outdated` used instead.

| Package / area              | Latest vs current | Disposition in consolidation PR                               |
| --------------------------- | ----------------- | ------------------------------------------------------------- |
| `openai`                    | 7.27.0            | **Included** (7.x patch)                                      |
| `@google/genai`             | 2.26.0            | **Included** + maturity exclude                               |
| `@anthropic-ai/sdk`         | 0.131.0           | **Included** + maturity exclude                               |
| `marked`, `@tanstack/…`     | patch             | **Included**                                                  |
| Dev: `typescript-eslint`, … | patch/minor       | **Included**                                                  |
| `framer-motion`             | 13.5.0            | **Included** — Wave H PR (+ maturity exclude)                 |
| `workbox-*`                 | 7.0.0 → 7.4.1     | **Included** — Wave H PR (`workbox:copy`, `CACHE_VERSION` v2) |
| `eslint` / `@eslint/js`     | 10.x              | **Deferred** — major                                          |
| `typescript`                | 7.x               | **Deferred** — major                                          |
| `@types/react`              | 19.3.0            | **Deferred** — types churn                                    |

Consolidation PR: **#369** (`cursor/dependabot-d1-oct2026-patches-d4f6`).

## 2026-11-03 — Audit recovery consolidation (PR #407)

**Context:** 18 Dependabot PRs `#375`–`#393` (excluding closed/skipped `#378`) accumulated while PR workflows did not run (Actions approval/settings gap until 2026-11-03). **Consolidation PR:** [#407](https://github.com/qnbs/AI-Research-Orchestrator/pull/407) (`cursor/p0-audit-recovery-nov2026-33e3`).

| PR(s)                  | Area                                           | Disposition                                                                                             |
| ---------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| #375                   | vite 8.3.3                                     | **Superseded** by #407 (`vite` 8.3.3 pin + override)                                                    |
| #380, #386, #387, #379 | marked, jsdom, @types/node                     | **Superseded** partially — only items touched in #407; close after #407 merge or re-open targeted bumps |
| #382, #384             | @google/genai, openai                          | **Deferred** — not in #407 security wave; next consolidation after merge                                |
| #388, #390–#393        | react-redux, React, virtual, plugin-react, axe | **Deferred** — wave D4/D5 after #407                                                                    |
| #376, #377, #381, #385 | Actions / CodeQL action SHAs                   | **Deferred** — wave D2; rebase after #407 merge                                                         |
| #389                   | CodeQL action SHA only                         | **Deferred** — wave D2 (CodeQL action bump); not grouped with React/runtime wave                        |
| #383                   | claude-code-action                             | **Deferred** — governance-sensitive                                                                     |

**Validation target head (historical):** `2a857de` — first full required CI green after Actions re-enable ([Deploy 41722216617](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41722216617)). **Current #407 head** must pass the same required matrix and review gate before post-merge Dependabot cleanup; do not treat `2a857de` as the live validation SHA after later fix commits.

## 2026-11-04 — Post-merge peer resolution (PR #423)

**Context:** After #407 merge to `361842c1`, ten Dependabot `npm_and_yarn` update jobs on `main` failed with shared `ERR_PNPM_PEER_DEP_ISSUES` (`proxy-agent@6.5.0` vs `@puppeteer/browsers@3.2.6` peer `>=8.0.1`). App CI on `361842c1` remained green (including WebKit cross-browser).

**Repair PR:** [#423](https://github.com/qnbs/AI-Research-Orchestrator/pull/423) — workspace override `proxy-agent: 8.0.1`, DeepSource exclude `.devcontainer/Dockerfile`, Dockerfile `SHELL pipefail`. **Evidence:** Dependabot-style `pnpm install --lockfile-only` repro green; LHCI autorun in [deploy 41792029000](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41792029000).

**Next:** After #423 merge, re-run **one** representative Dependabot update (e.g. `@vitejs/plugin-react`) and confirm `dependency_file_not_resolvable` is gone before batching #398 waves.

## 2026-11-04 — Grouped security updater (post-#423)

**Run:** [41795929084](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41795929084) on `53a191f` — `security_update_not_possible` for four advisories blocked by workspace **override pins** (not proxy-agent; nine routine npm_and_yarn jobs succeeded).

| Package                | Override / lock             | Dependabot wants | Disposition                                                                                                                 |
| ---------------------- | --------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| brace-expansion@^1.1.7 | 1.1.20                      | 1.1.21           | **Fixed** — bump override to 1.1.21 (PR security-override-bumps)                                                            |
| fflate (jspdf)         | 0.8.2                       | 0.8.3            | **Fixed** — `'fflate@^0.8.0': 0.8.3`                                                                                        |
| ip-address             | 10.4.0                      | 10.7.4           | **Fixed** — override 10.7.4                                                                                                 |
| minimatch@3 (eslint)   | 3.1.5 (no 3.x patch on npm) | 11.0.1           | **Deferred** — major jump incompatible with eslint@9 minimatch@3 peer tree; `pnpm audit --audit-level=high` clean on `main` |

## 2026-11-04 — Post-#424 main health (`d6c7160`)

**Merge:** [#424](https://github.com/qnbs/AI-Research-Orchestrator/pull/424) — brace-expansion 1.1.21, fflate 0.8.3, ip-address 10.7.4.

**Required CI on `d6c7160366175373cc92e1457be7b1565ba9716f` (all success):**

| Workflow                                        | Run ID                                                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Deploy to GitHub Pages                          | [41798079042](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41798079042) |
| Security                                        | [41798078893](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41798078893) |
| E2E Tests                                       | [41798078848](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41798078848) |
| E2E Cross-Browser Smoke (Firefox/WebKit/mobile) | [41798078872](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41798078872) |
| A11y Smoke                                      | [41798078823](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41798078823) |
| PWA E2E                                         | [41798078928](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41798078928) |

Nine routine `npm_and_yarn` Dependabot updater jobs on the same SHA also succeeded. **Grouped Dependabot security updater:** no new run observed on `d6c7160` after #424 (prior failure [41795929084](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41795929084) on `53a191f` was addressed by #424 for three of four packages). Live GitHub Pages first-boot HTTP probe remains **not verified** ([#404](https://github.com/qnbs/AI-Research-Orchestrator/issues/404)).

### `minimatch@3.1.5` — evidence ledger (#396)

| Finding                | Detail                                                                                                                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Advisory               | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) marks `<11.0.1` affected; maintainer note targets v10.2.6 algorithm (`firstPhasePreProcess` / `optimizationLevel >= 2`).    |
| Installed `3.1.5`      | **Dev-only** via `eslint@9` → `@eslint/config-array` / `@eslint/eslintrc` / legacy `glob@7` (LHCI). **Not** in production browser bundle.                                                            |
| Also present           | `minimatch@10.2.6` via `typescript-eslint` → `@typescript-eslint/typescript-estree` → `glob@13` (Lighthouse/Sentry dev chain).                                                                       |
| Full audit             | `pnpm audit` (default severity) still reports **moderate** `minimatch` and nested `brace-expansion@4.x` under LHCI/typescript-eslint paths; `pnpm audit --audit-level=high` remains clean on `main`. |
| Upstream clarification | [advisory-database#10811](https://github.com/github/advisory-database/issues/10811) open — do not duplicate.                                                                                         |
| Disposition            | **Potential overbroad advisory range for v3.1.5; awaiting authoritative correction.** Do **not** override `minimatch@3` → `11` without compatibility proof.                                          |

## 2026-11-04 — Dependabot wave D2 (Actions SHA pins)

**Consolidation PR:** [#425](https://github.com/qnbs/AI-Research-Orchestrator/pull/425) — **merged** to `main` as `81b7b28`. Supersedes **#376** / **#377** (closed). Doc follow-up [#426](https://github.com/qnbs/AI-Research-Orchestrator/pull/426) merged as `c227c99`.

## 2026-11-04 — Dependabot wave D2b (CodeQL Action SHAs)

**Consolidation PR:** [#427](https://github.com/qnbs/AI-Research-Orchestrator/pull/427) — **merged** to `main` as `aec31b8`. `github/codeql-action` init/autobuild/analyze `@9b3254085494b55a0f7c4c2b3d2d52cc712ce370`. Supersedes **#381**, **#385**, **#389**.

## 2026-11-04 — Dependabot wave D3 (dev/test patches)

**Consolidation PR:** [#428](https://github.com/qnbs/AI-Research-Orchestrator/pull/428) — **merged** to `main` as `c33742f`. Supersedes **#386**, **#392**, **#393**, **#387**; close **#379** as duplicate of **#387**.

## 2026-11-04 — Dependabot wave D4 (runtime patch bumps)

**Consolidation PR:** [#429](https://github.com/qnbs/AI-Research-Orchestrator/pull/429) — **merged** to `main` as `ff48a4a`. Supersedes **#380**, **#388**, **#391**.

## 2026-11-04 — Dependabot wave D4b (React patch)

**Consolidation PR:** [#430](https://github.com/qnbs/AI-Research-Orchestrator/pull/430) — **merged** to `main` as `895b703`. Supersedes **#390**.

## 2026-11-04 — Dependabot wave D5 (provider SDKs)

**D5a — OpenAI:** [#432](https://github.com/qnbs/AI-Research-Orchestrator/pull/432) — **merged** to `main` as `d69b9ff`. Supersedes **#384**.

**D5b — Gemini:** [#433](https://github.com/qnbs/AI-Research-Orchestrator/pull/433) — **merged** to `main` as `aa506fa`. Supersedes **#382**.

**D5c — Claude action:** **merged** [#398](https://github.com/qnbs/AI-Research-Orchestrator/pull/398) to `main` as `0359cd0` — `anthropics/claude-code-action` SHA for **v1.0.266**; permissions unchanged. Supersedes **#383** (close with link).

| PR   | Title                                                | Disposition                                                              |
| ---- | ---------------------------------------------------- | ------------------------------------------------------------------------ |
| #342 | fix(settings): preserve provider model IDs on import | **Closed** — superseded by **#344** / on `main` since consolidation      |
| #343 | chore(deps): dexie-react-hooks + cmdk metadata       | **Closed** — superseded by **#358** (Wave B) and consolidation on `main` |

## 2026-11-04 — Grouped security updater post-#440 (`56edc68`)

**Run:** [41876634139](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41876634139) — `security_update_not_possible` for `brace-expansion` and `minimatch`. `pnpm audit --audit-level=high` on `main` remains clean.

| Package                  | Lock before                  | Fix                    | Disposition                         |
| ------------------------ | ---------------------------- | ---------------------- | ----------------------------------- |
| `brace-expansion@^5.0.0` | 5.0.11 (GHSA-q2hr-2g5m-vwhr) | override 5.0.12        | **Fixed** in security PR            |
| `brace-expansion@^2.0.2` | override 2.1.4               | 2.1.7                  | **Fixed** — stale override          |
| `minimatch`              | 3.1.5 + 10.2.6               | cross-major suggestion | **Deferred** — separate #396 review |

## 2026-11-04 — Brace-expansion fix landed (#441 → `493bef9`)

**PR:** [#441](https://github.com/qnbs/AI-Research-Orchestrator/pull/441) — merged to `main`. Grouped Dependabot security job [41876634139](https://github.com/qnbs/AI-Research-Orchestrator/actions/runs/41876634139) may still report `security_update_not_possible` for **`minimatch` only**; `brace-expansion` is resolved via workspace overrides (`5.0.12`, `2.1.7`, `1.1.21`). `pnpm audit --audit-level=high` on `main` remains clean; default-severity audit may still list moderate **`minimatch`** / **`glob`** on LHCI and eslint dev paths — **no global `minimatch@11` override** without eslint/typescript-eslint compatibility proof (#396 ledger above).

## 2026-11-05 — #396 closure refresh (`4c75740`)

**Evidence doc:** `docs/audits/2026-11-05-minimatch-396-evidence.md`. **Maintainer close text:** `docs/audits/2026-11-05-issue-closure-396.md`.

| Check                           | Result on `main`                                                 |
| ------------------------------- | ---------------------------------------------------------------- |
| `pnpm audit --audit-level=high` | **exit 0** (2 moderate `minimatch` dev-only at default severity) |
| `minimatch@3.1.5`               | eslint@9 dev tree — **deferred** (ledger unchanged)              |
| `minimatch@10.2.6`              | typescript-eslint / LHCI dev — within patched 10.x line          |

**Disposition:** **#396 ready for maintainer close** — high gate green; minimatch deferral documented, not ignored.

## 2026-12-06 — P0 security audit recovery (#396, supersedes #491)

Live `pnpm audit --audit-level=high` on `main` (`3d087e8`) failed with **5 high/critical** advisories (14 reportable advisories total: 1 critical, 4 high, 9 moderate — excluding the already-ignored dev-only `picomatch` `GHSA-fc5q-39xc-vjpf`), blocking every open PR's `pnpm audit (high+)` check (including Dependabot **#491**).

| Package / PR           | Change                       | Advisories remediated                                                                                                               | Scope & disposition                                                                                     |
| ---------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `dompurify` (**#491**) | `^3.4.17` → `^3.5.1`         | **HIGH** `GHSA-hrxw-jjj6-2g2j` (`<3.5.0`), **MODERATE** `GHSA-qm7q-q8h9-jg8q` (`<3.4.18`)                                           | **Production runtime** (`dependencies` + `jspdf`). Supersedes **#491** (`3.5.0`); regression test added |
| `ws`                   | override `8.21.1` → `8.23.1` | **HIGH** `GHSA-37g9-w4hg-h9qr` (`<8.23.0`, unbounded automatic pong DoS)                                                            | **Production + dev** (`@google/genai`, `openai`, `@lhci/cli`). Same 8.x major                           |
| `cross-spawn@^7.0.0`   | override `7.0.6` → `7.1.2`   | **CRITICAL** `GHSA-ghv9-86vm-4v8m` (`<7.1.0`), **HIGH** `GHSA-m6qr-m48x-3xhh` (`<7.1.0`), **HIGH** `GHSA-w3gc-668g-rf8f` (`<7.1.1`) | **Dev-only** (`eslint@9` chain). Same 7.x major                                                         |
| `basic-ftp`            | override `6.2.1` → `6.2.6`   | **MODERATE** `GHSA-5pm8-86m8-9m6r` (`<=6.2.3`), `GHSA-r4jh-29pc-gfqr` (`<=6.2.2`)                                                   | **Dev-only** (`@lhci/cli` chain). Resolves 2026-12-06 Dependabot `security_update_not_possible` failure |
| `terser`               | `^5.51.2` → `^5.51.4`        | **MODERATE** `GHSA-6jpm-p5cq-9q44` (`<5.51.3`)                                                                                      | **Dev-only** (`devDependencies` + `vite`)                                                               |
| `glob@^13.0.0`         | override `13.0.6` → `13.0.7` | **MODERATE** `GHSA-3g3m-2fjr-6pw4` (`<13.0.7`)                                                                                      | **Dev-only** (`@lhci/cli` → `lighthouse` → `@sentry/node`). Keeps `glob@7` untouched                    |
| `picomatch`            | `4.0.7` (unchanged)          | `GHSA-fc5q-39xc-vjpf` (`<=4.0.7`, no patched npm release as of 2026-12-06)                                                          | **Dev-only** temporary exception retained, guarded by `check:audit-ignore-paths`                        |
| `minimatch` / `glob`   | `3.1.5`+`10.2.6` / `7`+`13`  | 4 remaining **moderate** advisories (`GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`, `GHSA-qxr8-q827-836c`, `GHSA-c6wh-w8c3-cv3g`)    | **Dev-only** cross-major (`eslint@9` / `@lhci/cli`); documented deferral without unsafe major overrides |

## 2026-12-06 — GitHub Actions consolidation (#465, #482, #487, #488, #489, #490)

| PR   | Action                             | Version / SHA                                                      | Disposition                                                                                                                                                                                                          |
| ---- | ---------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #465 | `pnpm/action-setup`                | `6.1.0` → `6.1.1` (`73e46992e05b19abd31f2f3c20e0e7370d762115`)     | **Included** across all 6 pnpm workflows (`deploy.yml` ×2, `security.yml`, `e2e.yml`, `e2e-cross-browser.yml`, `a11y.yml`, `pwa-e2e.yml`)                                                                            |
| #482 | `actions/dependency-review-action` | `5.0.0` → `5.0.1` (`bbc44d14a204704ccc493733616cd1e93a0321ec`)     | **Included** in `security.yml`; updated stale `@v4` comment to `@v5`                                                                                                                                                 |
| #487 | `github/codeql-action/autobuild`   | `4.39.1` → removed                                                 | **Removed redundant step** — `javascript-typescript` uses explicit `build-mode: none` and does not require `autobuild`, preventing future version-skew PRs                                                           |
| #489 | `github/codeql-action/init`        | `4.39.1` → `4.39.5` (`915412ff23e8b7659517e607487dbeae018f2934`)   | **Included** together with `analyze` in `security.yml` with explicit `build-mode: none` (CodeQL components must move in lockstep)                                                                                    |
| #490 | `github/codeql-action/analyze`     | `4.39.1` → `4.39.5` (`915412ff23e8b7659517e607487dbeae018f2934`)   | **Included** together with `init` in `security.yml`                                                                                                                                                                  |
| #488 | `anthropics/claude-code-action`    | `1.0.266` → `1.0.290` (`4411a9e9b0283becf4b924f7bce360fd7756c78c`) | **Included** in `claude.yml`; gated write-enabled triggers on trusted `author_association` (`OWNER`, `MEMBER`, `COLLABORATOR`) plus non-bot sender/issue-author checks so untrusted actors cannot invoke Claude Code |

## 2026-12-20 — Runtime protobufjs security bump (7.6.5 → 7.6.6)

| Package / Alert                                    | Change                     | Advisories remediated                                                                                                                                                                                        | Scope & disposition                                                                                                          |
| -------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `protobufjs` (Dependabot alerts **#99**, **#100**) | override `7.6.5` → `7.6.6` | **MEDIUM** `GHSA-vr58-973w-rrxh` (`CVE-2026-137194`, unbounded recursion in `Any.fromObject`, `<=7.6.5`), **LOW** `GHSA-85hq-9rm8-3w8q` (`CVE-2026-137193`, malformed protobuf boundary decoding, `<=7.6.5`) | **Production runtime** (transitive via `@google/genai` `^7.5.4`). Same 7.x patch line; regenerated `THIRD_PARTY_NOTICES.md`. |

## 2026-12-20 — Dependabot & GitHub Actions consolidation (#510, rule 012)

Consolidated the 4 open GitHub Actions PRs and 9 safe/pre-verified npm PRs on `main` (`f916143`), regenerated `THIRD_PARTY_NOTICES.md` (`pnpm run notices:generate`) so runtime bumps satisfy `check:licenses`, and replaced deprecated `codecov/test-results-action@v1.2.1` (Node 20 deprecation warning) with `codecov/codecov-action@v7.1.1` (`report_type: test_results`) in `deploy.yml` and `docs/codecov.md`.

| PR   | Package / Action                | Change                                                             | Scope & disposition                                                                                                                                                                         |
| ---- | ------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #502 | `actions/setup-node`            | `7.1.0` → `7.2.0` (`8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`)     | **Included** across all 6 pnpm workflows (`deploy.yml` ×2, `security.yml`, `a11y.yml`, `e2e.yml`, `e2e-cross-browser.yml`, `pwa-e2e.yml`)                                                   |
| #503 | `github/codeql-action/init`     | `4.39.5` → `4.39.7` (`536ab0cf61cdc964bbc218ac93b5274e7c297b2c`)   | **Included** in lockstep with `analyze` in `security.yml` (individual PRs fail version-skew guard)                                                                                          |
| #504 | `github/codeql-action/analyze`  | `4.39.5` → `4.39.7` (`536ab0cf61cdc964bbc218ac93b5274e7c297b2c`)   | **Included** in lockstep with `init` in `security.yml`                                                                                                                                      |
| #505 | `anthropics/claude-code-action` | `1.0.290` → `1.0.298` (`bbf0250c9672175517039bce8e01e0ec1dfc7b23`) | **Included** in `claude.yml` (write-trigger allowlist unchanged)                                                                                                                            |
| #470 | `@reduxjs/toolkit`              | `^2.13.0` → `^2.16.0` (lock `2.16.0`)                              | **Included** (runtime minor; original PR failed solely on stale `THIRD_PARTY_NOTICES.md`)                                                                                                   |
| #471 | `rollup-plugin-visualizer`      | `^7.1.1` → `^7.3.0` (lock `7.3.0`)                                 | **Included** (dev minor; opt-in `pnpm run analyze`)                                                                                                                                         |
| #472 | `fake-indexeddb`                | `^6.2.5` → `^6.2.8` (lock `6.2.9`)                                 | **Included** (dev patch; test harness)                                                                                                                                                      |
| #473 | `@playwright/test`              | `^1.63.0` → `^1.65.2` (lock `1.66.1`)                              | **Included** (dev minor; verified via hosted Chromium/cross-browser/a11y/PWA E2E lanes)                                                                                                     |
| #474 | `jsdom`                         | `^30.1.3` → `^31.0.1` (lock `31.3.0`)                              | **Included** (dev major; pre-verified green on PR #474 CI and local Vitest jsdom specs)                                                                                                     |
| #475 | `tailwindcss`                   | `^4.3.3` → `^4.3.5` (with `@tailwindcss/postcss` `^4.3.5`)         | **Included** (dev patch; aligned PostCSS plugin in lockstep)                                                                                                                                |
| #476 | `@tanstack/react-virtual`       | `^3.14.24` → `^3.14.32` (lock `3.15.4`)                            | **Included** (runtime minor; original PR failed solely on stale `THIRD_PARTY_NOTICES.md`)                                                                                                   |
| #478 | `openai`                        | `^7.47.0` → `^7.69.0` (lock `7.79.0`)                              | **Included** (runtime minor; original PR failed solely on stale `THIRD_PARTY_NOTICES.md`; provider tests verified)                                                                          |
| #479 | `globals`                       | `^17.13.0` → `^17.15.0` (lock `17.15.0`)                           | **Included** (dev minor; lint globals)                                                                                                                                                      |
| #477 | `js-yaml`                       | `4.3.2` → `5.6.1`                                                  | **Included in PR #515** (merged at `0b7bea9`; old PR #477 closed as superseded) — YAML 1.2 flow-sequence fixtures, workspace skills/docs drift and both SBOM consumers passed exact-head CI |

## 2026-12-21 — Development-tool audit remediation (#519)

This entry supersedes the earlier deferral of the transitive `glob` and `minimatch` alerts. On the PR #519 branch, compatible parent updates remove the vulnerable dependency paths and bring the remaining semver copies onto patched releases. The four GitHub Dependabot alerts (#90, #94, #97, #98) were confirmed as development-only. The lockfile refresh also changes optional-peer resolution: `supports-color@7.2.0` and `has-flag@4.0.0` now appear in the installed production dependency closure through the AI SDK/auth-library graph. They are outside the four alert ranges, but this is a real production graph change; the notice and SBOM artifacts must reflect it and be validated before merge. The open-alert status must be rechecked after merge rather than inferred from the local audit.

| Package / alerts    | Change                                                 | Scope and evidence                                                                                                                                                                                                                     |
| ------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@lhci/cli`         | `^0.16.0` → `^0.18.0` (Lighthouse `13.6.0` → `13.9.0`) | Development-only Lighthouse CI. The updated graph no longer contains the old Lighthouse/Sentry `glob@13` path or the superseded `uuid@8`, `js-yaml@3`, and `brace-expansion@2` paths.                                                  |
| `typescript-eslint` | `^8.71.0` → `^8.76.0`                                  | Development-only parser/lint tooling. The compatible release uses `minimatch@11`; the resolved patched copy is `11.0.19`. `minimatch@3.1.5` remains for ESLint compatibility and is outside the affected ranges of alerts #90 and #97. |
| `semver`            | Transitive lockfile refresh                            | Resolved copies are `6.3.2` and `7.8.6`; no global semver override was added.                                                                                                                                                          |

Validation on the PR branch used Node `24.24.0` and pnpm `12.30.1`. A clean frozen install completed with lifecycle builds limited to the lockfile-approved dependencies. `pnpm audit --audit-level=low` and `pnpm audit --prod --audit-level=low` both reported no known vulnerabilities; the repository's separately documented `GHSA-fc5q-39xc-vjpf` ignore remains governed by its existing temporary exception and is not part of these four alerts. `pnpm why glob minimatch semver` confirmed the resulting paths and scopes. Typecheck, zero-warning lint, format, conflict-marker, docs-drift, audit-ignore and license checks passed. `pnpm run notices:generate` added the two production rows, and CycloneDX generation plus validation passed against the branch lockfile: 137 runtime components and 871 development components. Distributed-output validation requires a built `dist/`; the PR thread records exact-head checks and review evidence.

## 2026-12-22 — #522 merged; new `parse5` advisory on `main` (GHSA-wp8c-jm64-5g84)

**#522** (`actions/upload-pages-artifact` `5.0.0` → `5.0.1`, SHA `184611a949513b20f61dfa428290541c8711cfdf`): merged as `b85061fbe9ee6845f3389951668f382d70aa988f`. The only upstream runtime difference is the nested `actions/upload-artifact` pin `v7.0.0` → `v7.0.1`. The resulting-main Pages upload and deploy steps succeeded.

The same resulting-main run of `security.yml` failed `pnpm audit (high+)`: the audit feed reported **high** `parse5 >=7.0.0 <8.1.1` on the development-only path `@types/jsdom > parse5`. This is unrelated to #522.

| Package  | Change                 | Scope and evidence                                                                                                                                                                                                                                                                    |
| -------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parse5` | lock `8.0.1` → `8.1.1` | Type-definition dependency only (`@types/jsdom@30.0.0` accepts `^8.0.0`; `jsdom` already resolved `8.1.1`). Lockfile refresh only: no override, no new audit ignore, no manifest change. The orphaned `entities@8.0.0` entry is removed. No runtime or distributed component changes. |

## 2026-12-22 — First Snyk baseline (`b0e1bcc`)

`snyk test --all-projects --dev --severity-threshold=high` (CLI 1.1310.0) read 852 packages, the
number in `pnpm-lock.yaml`. `pnpm audit` and OSV-Scanner reported nothing on the same lockfile.
The `undici` advisories are published in the `nodejs/undici` repository, but the ones checked are
missing from the global GitHub Advisory Database. The `fflate` CVE is there only as unreviewed.

| Package | Lock   | Fixed in | Path                                                           | Disposition                                                                                |
| ------- | ------ | -------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| undici  | 7.30.1 | 7.30.4   | Peer of `openai`; jsdom and test tooling                       | **Fixed:** override 7.30.5. Confirmed by the advisories in `nodejs/undici`                 |
| fflate  | 0.8.3  | 0.8.4    | `jspdf` (PDF export)                                           | **Fixed:** override 0.8.4 (CVE-2026-142183)                                                |
| open    | 8.4.2  | 11.0.0   | `@lhci/cli`, development only                                  | **Ignored until 2027-03-22** in `.snyk`: only `lhci open` calls it, which is not used here |
| uri-js  | 4.4.1  | none     | `ajv` in ESLint, `ajv-formats-draft2019` in the SBOM validator | **Ignored until 2027-03-22** in `.snyk`: no fixed release; the input is not external       |

Findings below high are not part of this signal.

## 2026-12-23 — #521, #523, #526 consolidated in #566; #524 and #525 landed

| PR   | Package                  | Change              | Disposition                                                                                                                                      |
| ---- | ------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| #521 | `eslint-config-prettier` | `10.1.8` → `10.2.0` | **Adopted in #566.** Development only                                                                                                            |
| #523 | `vite`                   | `8.3.7` → `8.4.4`   | **Adopted in #566.** #523 changed only `package.json`; the override in `pnpm-workspace.yaml` (#481) kept 8.3.7 installed. The override moves too |
| #526 | `prettier`               | `3.9.9` → `3.10.3`  | **Adopted in #566.** Development only, no file needs reformatting                                                                                |
| #524 | `@google/genai`          | → `3.12.0` (major)  | **Superseded by #562** (`7a539220a157b56faf52e549648c6a1570fd20b6`): own PR with transport tests; the API version is fixed to `v1beta`           |
| #525 | `marked`                 | `18.1.3` → `18.4.2` | **Merged** as `58b1e14eda1fcdf3abf9e673a5005b457bfb36ad` with a regenerated notices file; 50 report, citation and Markdown tests passed          |

Vite 8.4 warns that `vite.config.ts` uses `__dirname` and an import without a file extension, which
its planned native config loader does not support. It has no effect today.

## 2026-12-30 — #596, #597, #598, #599, #608 consolidated; #600 landed

| PR   | Package                     | Change                    | Disposition                                                                                                                                  |
| ---- | --------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| #596 | `@testing-library/jest-dom` | `7.0.1` → `8.0.0` (major) | **Adopted.** The only breaking change drops Vitest below 5; the project uses 5.0.3                                                           |
| #597 | `vite`                      | `8.4.4` → `8.4.6`         | **Adopted.** #597 changed only `package.json`; the override in `pnpm-workspace.yaml` kept 8.4.4 installed. The override moves too            |
| #598 | `react-redux`               | `9.3.1` → `9.3.3`         | **Adopted** with its row in the notices file. The package no longer needs `use-sync-external-store`; Recharts still does                     |
| #599 | `lint-staged`               | `17.6.0` → `17.7.1`       | **Adopted.** Development only                                                                                                                |
| #608 | `codecov/codecov-action`    | `7.1.1` → `7.2.0`         | **Adopted**, pinned to the commit of the tag                                                                                                 |
| #600 | `dompurify`                 | `3.5.1` → `3.5.2`         | **Merged** as `f3d68bcb92359f85f182c8913270f6ce65181dab` with its row in the notices file; the license test reads the installed versions now |

`minimatch` 11 is pinned to 11.0.25 for GHSA-p9q2-3w37-w9wr (medium, development only, via
typescript-eslint).
