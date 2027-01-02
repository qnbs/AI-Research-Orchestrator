# AI Research Orchestrator — Agent Guide

Guidance for AI coding agents (Cursor, Copilot, Claude Code, Antigravity/Gemini CLI, Codex) working in this repository. Assumes no prior project knowledge. Follow it together with the required reading listed below.

## Project Overview

**AI Research Orchestrator** (`ai-research-orchestrator`, latest tagged release `v0.4.7` MIT; unreleased `main` development licensed under Apache-2.0, private package) is a **client-only React 19 PWA** for agentic biomedical literature research. It couples **PubMed (NCBI E-utilities)** and **Europe PMC preprint** retrieval with a **pluggable AI provider layer** (Google Gemini, OpenAI, Anthropic, OpenRouter, local Ollama, or the deterministic heuristic fallback) to autonomously run literature reviews: query formulation → live fetch → relevance ranking (live-provider scoring or heuristic BM25+ lexical ranks on a relative 0–100 display scale) → streaming, cited synthesis.

- **Local-first / zero app backend**: all user data (reports, history, settings, knowledge base, collections) lives in the browser's IndexedDB via Dexie 4. There is **no application server** that stores research — in live mode the browser still sends prompts and article metadata to the selected AI provider and calls PubMed/Europe PMC (see `SECURITY.md` / README).
- **Direct-to-API**: the browser talks directly to the selected AI provider, `eutils.ncbi.nlm.nih.gov`, and `www.ebi.ac.uk` (Europe PMC, see CSP in `index.html`).
- **Grounding**: ranked insights and exports are corpus-validated where implemented; narrative synthesis is labeled **corpus-supported / claim-supported** vs. unverified narrative draft (ADR 0012, 0015, **0018**). Cancelled or restored runs are `'partial'`, never `'done'` (ADR **0021**). Source identifiers: PMID, PMC, DOI, arXiv.
- **Live demo / deployment**: GitHub Pages at `https://qnbs.github.io/AI-Research-Orchestrator/` (base path `/AI-Research-Orchestrator/`).

Main features: Orchestrator pipeline, Knowledge Base (dedup, faceted filtering, charts), Rapid Research Assistant (TL;DR, similar articles, report chat), scientometric Author/Journal hubs, Collections, Agent Debugger (visual traces), Dashboard, History, and export to JSON/CSV/RIS/BibTeX/PDF.

## Required Reading (in order)

1. **`.github/copilot-instructions.md`** — current stack, folder structure, state management, testing, safety rules.
2. **`.cursor/index.mdc`** — always-on project manifest.
3. **`.cursor/rules/*.mdc`** — contextual rules (Security, APIs, Architecture, UI, QA — numbering scheme in `000-cursor-rules.mdc`).
4. **`docs/adr/`** — architecture decisions; see `docs/adr/README.md` for the full, current index (0001 state management … **0021** partial-report completion state).
5. **`docs/ci-branch-governance.md`** + **`docs/pr-merge-gate.md`** + **`docs/agent-execution-playbook.md`** + **`docs/project-facts.json`** — required CI checks, dual merge gate (CI + review quiescence including arrival wait), agent execution loop, concurrency, ruleset expectations, drift-gated facts.
6. **`docs/PRODUCT.md`** + **`docs/DESIGN.md`**: one page each on whom the app is for, what it must never do, and how it should feel. Check visible changes with the `verify` skill (`.claude/skills/verify/SKILL.md`).

## Technology Stack

| Area                 | Technology                                                                                                                                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework / Language | React 19 (Suspense, lazy views), TypeScript 6.0 **strict**                                                                                                                                                              |
| Build                | Vite 8 (+ `rollup-plugin-visualizer`, terser)                                                                                                                                                                           |
| State                | Redux Toolkit 2 + RTK Query (`apiSlice` = researchApi, `geminiApiSlice` = geminiApi)                                                                                                                                    |
| Local DB             | Dexie 4 (IndexedDB), single entry `src/services/databaseService.ts`                                                                                                                                                     |
| AI                   | `@google/genai`, `openai`, `@anthropic-ai/sdk` (lazy-loaded), Ollama `fetch`, OpenRouter through the OpenAI SDK with its own key (ADR 0010), **or** heuristic fallback. Default live model: **Gemini `gemini-helium`**. |
| Styling              | Tailwind CSS v4 (`@tailwindcss/postcss`), "Cybernetic" glassmorphism design system                                                                                                                                      |
| UI extras            | Framer Motion 13, custom ⌘+K command palette, @tanstack/react-virtual (custom icons; `lucide-react` removed as unused)                                                                                                  |
| Charts               | Recharts (ADR 0005 — Recharts-only; do not re-add Chart.js)                                                                                                                                                             |
| Export / sanitize    | jsPDF + marked, DOMPurify                                                                                                                                                                                               |
| Tests                | Vitest + Testing Library (jsdom), Playwright (**blocking** Chromium + Firefox/WebKit/mobile Chrome + axe)                                                                                                               |
| Toolchain            | Node **≥22.19.0** (CI and local baseline **26.15.1**), pnpm **12.30.1**, ESLint 9 + Prettier, husky + lint-staged                                                                                                       |

## Runtime Architecture

- **Agentic pipeline**: implemented in **`src/services/geminiService.ts`** (AsyncGenerator `generateResearchReportStream`): query generation → PubMed fetch, optional Europe PMC preprints → ranking → streaming synthesis. Live stream body lives in `liveResearchReportStream.ts`; JSON helpers in `aiJson.ts`; author/journal tools in `literatureAiTools.ts` — the façade re-exports the public API (ADR 0008). `App.tsx` `getAgentForPhase()` maps phases to **conceptual agent roles** for the trace/debug UI (QueryGenerator, PubMedFetcher, PreprintFetcher, Ranker, Synthesizer) — these are prompt/phase roles, not separate SDK processes.
- **AI provider layer**: transport adapters live in `src/services/providers/` (`gemini.ts`, `openai.ts`, `anthropic.ts`, `openrouter.ts`, `ollama.ts`, `heuristic.ts`) and are loaded lazily via `getProviderForSettings()` so SDKs do not inflate the initial bundle. `geminiService.ts` remains the feature façade and routes AI calls through the selected provider.
- **InferenceMode** `live | heuristic`: derived from API-key presence, `navigator.onLine`, and an optional Force-Heuristic toggle (`src/services/inferenceMode.ts`, `resolveActiveInferenceMode.ts`, hook `useInferenceMode`). Without a key or offline, the app **never** throws `NO_API_KEY` into an empty UI — the consolidated deterministic engine (`src/services/nonAi/`: query formulation, lexical ranking, template synthesis, extractive TL;DR, report-grounded chat, author/journal tools, demo corpus) keeps every feature usable (ADR 0007, consolidated in ADR 0009).
- **State**: Redux is the single source of truth (slices: settings, ui, knowledgeBase, collections, theme, agentDebug + RTK Query slices). Contexts only hydrate/compose: `SettingsProvider` hydrates IndexedDB → Redux once; `KnowledgeBaseContext`/`PresetContext` compose Dexie + Redux actions; `UIContext` is a barrel. **Never duplicate** the same flags in Context and Redux.
- **Resilience**: external calls use typed `AppError`/`toAppError` (`src/lib/errors.ts`), circuit breakers (`src/lib/circuitBreaker.ts` — never retry `AbortError`), exponential backoff honoring `Retry-After` (`src/lib/resilience.ts`, `pubmedUtils.ts`). See `.cursor/rules/102-resilience-external-calls.mdc`.
- **Security model**: provider API keys (Gemini `AQ.…` or `AIza…`, OpenAI `sk-…`, Anthropic `sk-ant-…`, OpenRouter `sk-or-…`) and the optional NCBI key are entered in Settings → AI Configuration and stored **AES-GCM encrypted** in IndexedDB via `apiKeyService.ts` (per-provider storage slot, legacy key migrates to Gemini slot). Keys are **not** env secrets — `.env.example` is documentation only; never put secrets in `VITE_*` (client-visible). Threat model: `SECURITY.md` + ADR 0003.
- **PWA**: service worker `public/sw.js`, `public/manifest.json`; production SPA routing via `404.html` fallback. `index.html` carries a CSP meta (a hash for the inline JSON-LD block only — no CDN import map, removed in ADR 0011; every JS dependency is bundled by Vite); `pnpm run build` runs `scripts/patch-csp-hashes.mjs` to re-hash after bundling, and `pnpm run check:no-cdn-scripts` (wired into CI) guards against a CDN `<script>` or import map reappearing.

## Code Organization

```
src/
  App.tsx                # Root: lazy-loaded views, phase→agent trace mapping
  index.tsx, index.css   # Entry; Tailwind v4 + custom CSS
  types.ts, types/ui.ts  # Shared TypeScript interfaces
  components/            # Views + primitives; subfolders: icons/, ui/, settings/,
                         # knowledge-base/, authors/, journals/, agentDebugger/
  contexts/              # Settings / KnowledgeBase / Preset / UI providers (hydration & composition only)
  hooks/                 # useSettings, useUI, useTranslation, useChat, useResearchAssistant,
                         # useInferenceMode, useUrlSync, useFocusTrap, useHaptic, …
  i18n/translations.ts   # EN + DE strings (both locales required for new UI text)
  lib/                   # errors, circuitBreaker, resilience, promptRegistry, promptSanitize,
                         # parseGeminiJson, researchCheckpoint, agentEval, heuristicEval, …
  services/              # geminiService (feature façade over aiJson / liveResearchReportStream / literatureAiTools), apiKeyService, databaseService, pubmedUtils,
                         # europePmcUtils, exportService, journalService, inferenceMode,
                         # researchOrchestratorAdapter, providers/ (transport adapters),
                         # nonAi/ (deterministic offline inference engine)
  store/                 # store.ts, hooks.ts, slices/ (one slice per domain + *.test.ts)
  test/                  # setup.ts (IndexedDB + crypto mocks), e2e/ (ten blocking specs + a11y)
scripts/                 # patch-csp-hashes, check-bundle-budget, generate-pwa-icons
docs/adr/                # Architecture Decision Records — see docs/adr/README.md for the current index
```

## Build, Test & Quality Commands

```bash
pnpm install --frozen-lockfile   # install (Node ≥22.19.0; CI/local baseline 26.15.1; pnpm 12.30.1)
pnpm run dev                     # Vite dev server — port 3000, host 0.0.0.0
pnpm run build                   # production build + CSP hash patching → dist/
pnpm run preview                 # preview built app — port 4173
pnpm run typecheck               # tsc --noEmit (strict)
pnpm run lint                    # ESLint 9, zero-warning gate (--max-warnings 0)
pnpm run test:run                # Vitest, fast loop
pnpm run test:coverage           # Vitest + v8 coverage — gated (see below)
pnpm run test:e2e                # Playwright, full suite — CI only, do NOT run locally (see below)
pnpm run bundle:budget           # gzip budget gate: chunk ≤200 kB, entry ≤400 kB, charts ≤180 kB
pnpm run analyze                 # bundle visualizer (dist/stats.html)
pnpm run test:lighthouse         # build + Lighthouse CI
pnpm run format                  # Prettier write (src + root md/json)
```

- **Coverage gate** (`vitest.config.ts`): scoped to logic layers (`src/store`, `src/services`, `src/hooks`, `src/lib`) — **80% lines, 80% statements, 55% branches, 55% functions**.
- **Pre-commit / pre-push**: Husky pre-commit runs fail-closed standalone `lint-staged`, `typecheck`, `lint`, `format:check`, and `check:conflict-markers`; pre-push mirrors `typecheck`, `lint`, `format:check`, and `check:conflict-markers` (skipping redundant re-runs only when `HEAD^{tree}` matches the verified marker `.last-verified-tree-v2`). Do not use `--no-verify` except for documented hook failures.
- **Before touching the core flow** (orchestration, KB, services): run `typecheck`, `lint`, and scoped `pnpm exec vitest run <touched>.test.ts` locally; on constrained local hosts (~3.7 GB RAM), read the authoritative full `test:coverage` gate from blocking `deploy.yml` ("Typecheck, Lint & Tests") rather than running full coverage locally on every push (run `pnpm run test:coverage` locally only when iterating directly on a coverage-threshold failure or coverage table).

## CI / CD

- **`.github/workflows/deploy.yml`** (push + PR to `main`): `pnpm install --frozen-lockfile` → `check:audit-ignore-paths` → typecheck → lint → `test:coverage` → Codecov coverage + Test Analytics upload → build (Codecov Vite bundle plugin when `CODECOV_TOKEN` is set) → `bundle:budget` → Lighthouse CI (assertions: a11y/best-practices/SEO ≥ 0.95, performance ≥ 0.85 warn). **GitHub Pages upload/deploy only on `refs/heads/main` (non-PR).** Actions are pinned by SHA. Required `pnpm audit --audit-level=high` is the `security.yml` job only (not duplicated in this quality job). Codecov is advisory (`docs/codecov.md`).
- **`.github/workflows/security.yml`**: CodeQL, Dependency Review, `pnpm audit --audit-level=high`, gitleaks secret scan.
- **E2E / a11y**: blocking Chromium (`e2e.yml`), blocking cross-browser (`e2e-cross-browser.yml`), blocking axe smoke (`a11y.yml`).
- **Concurrency**: `cancel-in-progress` is PR-only on deploy/e2e/cross-browser/a11y/security — never cancel an in-flight `main` gate/deploy (drift-gated via `docs/project-facts.json`).
- **Governance docs**: `docs/ci-branch-governance.md` (required checks, artifacts, stabilization window), `docs/audit-governance.md` (audit/coverage posture).
- **Dependabot**: process every open Dependabot PR individually with gates green; document disposition in `docs/dependabot-disposition.md` (rule `012`). Never bulk-close.

## Conventions & Code Style

- **English-only repository content** (rule `010`, since 2026-07-16): all new/edited docs, comments, JSDoc, commit messages, CI text, Cursor rules, and default/fallback strings must be English. **Exceptions**: existing German locale values in `src/i18n/*Translations.ts` stay; new UI strings need **EN + DE keys** and must render via `t()`; the bilingual **README.md product section** stays German in parallel with English (English remains authoritative for agent/CI facts). Cursor `.mdc` rule bodies are English (migrated 2026-09-03).
- TypeScript strict — no `any` unless unavoidable; functional components + hooks only.
- **File size**: target 200–400 lines, hard max 700 (rule `200`). Split large views into `FeatureView.tsx` + `FeatureViewContext.tsx` + `useFeatureLogic.ts` (see Authors/Journals/Knowledge-Base patterns).
- New persistent data → explicit Dexie schema version bump + migration in `databaseService.ts`; defaults documented; breaking changes in `CHANGELOG.md`.
- All HTML/Markdown sanitized with DOMPurify; no `dangerouslySetInnerHTML` outside reviewed patterns; prompt fragments sanitized (`lib/promptSanitize.ts`); CSV export is formula-injection-safe.
- Accessibility: WCAG 2.2 AA — ARIA roles, keyboard navigation, focus management, `⌘+K` palette; honor jsx-a11y (no blanket eslint-disables).
- **New feature checklist**: Redux slice or RTK Query endpoint → Dexie schema (if persisted) → i18n EN+DE → Framer Motion transition → ARIA/keyboard → unit test stub.
- **PR gates (dual gate):** merge only when **required CI is green** on the latest head **and** review quiescence holds on that same SHA — including the **arrival wait** (do not merge while CodeAnt/Greptile/Copilot/CodeRabbit are still “Reviewing”). GraphQL `reviewThreads` = 0 is not enough if a bot has not finished arriving (`docs/pr-merge-gate.md`, rules `011`/`013`). Resolve **all** automated review-bot comments (CodeRabbit, CodeAnt, Copilot, DeepSource, CodeScene, Greptile, …) including nitpicks and out-of-diff items. **Always** comment `@deepsourcebot review` on open PRs and after every fix push. GitHub `mergeStateStatus: BLOCKED` from a superseded `CHANGES_REQUESTED` (dismiss-stale off) is a ruleset artifact, not a policy block (`docs/pr-merge-gate.md`). For CodeRabbit: a **Review rate limited** placeholder is not a completed review **and is not a hard merge blocker** (`011` clause **(d)**). Best-effort `@coderabbitai review`; do not wait 3 cycles / 90 minutes solely for rate-limit. Optional stand-ins are **(b)** a real, non-rate-limited Sourcery review on the same head with everything resolved, or **(c)** another in-scope bot when Sourcery cannot stand in — never waive a `CHANGES_REQUESTED` on the latest head. Every body-only finding (including human top-level review bodies) needs a `fixed` / `replied` / `deferred` disposition. Do **not** `@sourcery-ai review` while the 250k / 7-day budget is exhausted. PRs target `main`, focused changes, English description.
- Claude review is advisory (not a required check): `.github/workflows/claude-code-review.yml` reviews each opened, non-draft same-repository PR, except Dependabot's and those that change this workflow, and posts as `github-actions[bot]`; comment `@claude` (`claude.yml`) to have a later head reviewed. Neither can change the repository: both only read and comment. CodeRabbit + deploy gates stay authoritative.

## Testing Strategy

- **Unit/integration (Vitest, jsdom)**: colocated `*.test.ts(x)` next to sources (services, slices, hooks, lib, components). Setup `src/test/setup.ts` mocks IndexedDB and Web Crypto; `fake-indexeddb` available for DB tests. Tests must be **deterministic** — mock Gemini/PubMed/Europe PMC/network/crypto; never comment out or delete tests to pass CI; specs run in isolation (no shared mutable state).
- **E2E (Playwright)**: blocking Chromium job in `.github/workflows/e2e.yml` runs ten specs: `smoke.spec.ts`, `agent-flow.spec.ts`, `dialog-a11y.spec.ts`, `keyboard-focus.spec.ts`, `skip-to-content.spec.ts`, `journal-hub.spec.ts`, `provider-flow.spec.ts`, `collections.spec.ts`, `knowledge-base.spec.ts`, `orchestrator-checkpoint.spec.ts`. Separate blocking `a11y.spec.ts` in `a11y.yml`. Cross-browser matrix (`e2e-cross-browser.yml`) is also **blocking** (Firefox / WebKit / mobile Chrome, same ten specs, `fail-fast: false`, no `continue-on-error`). Config auto-starts the Vite dev server on port 3000 and uses a fake Gemini key; prefers stable `getByRole` selectors; `sleep` only with justification. One-time setup: `pnpm exec playwright install chromium`.
  - **Run the full blocking suite (`pnpm run test:e2e`) only in CI** on constrained hardware (~3.7 GB RAM) — locally scope to one spec file or `-g "<pattern>"`. Read the `.github/workflows/e2e.yml` "Playwright E2E" job log for authoritative pass/fail counts.
- Every new external call path needs happy-path + failure + abort coverage (rule `102`).

## Security Considerations

- **Never commit API keys or secrets.** User keys live only in the encrypted IndexedDB vault (`apiKeyService.ts`). Gitleaks + `pnpm audit --audit-level=high` run in CI.
- No stack traces/IDs in UI; user-facing errors via i18n; no sensitive logging in production.
- CSP baseline in `index.html`; keep `scripts/patch-csp-hashes.mjs` working when adding inline scripts.
- PubMed/Europe PMC: respect NCBI rate limits/backoff in `pubmedUtils.ts`; no scraping workarounds against NCBI ToS.

## Environment Notes (Cursor Cloud / containers)

- Single client-only service — no backend/DB/Docker needed. Keep long-running processes (dev server) in **tmux**.
- Node 25+ no longer bundles Corepack. Install it with `npm install --global corepack@0.37.0`, then run `corepack enable`; the DevContainer uses the same version. If Corepack/npm TLS to `registry.npmjs.org` fails, a standalone `pnpm-linux-x64` under `~/.local/bin` (GitHub release asset) is an alternative.
- DevContainer: `.devcontainer/` (postCreate installs Playwright Chromium; `SKIP_PLAYWRIGHT=true` to skip).
- Runtime egress needed: Gemini/OpenAI/Anthropic/OpenRouter/NCBI/Europe PMC APIs (live mode). Zero external JS or font CDNs — every dependency is bundled and typography uses native system font stacks (ADR 0011 + 2026-12-06 addendum).

## Human Documentation Map

- `README.md` — overview & setup (EN/DE) · `CONTRIBUTING.md` — workflow & PR expectations · `docs/pr-merge-gate.md` — dual merge gate (CI + review quiescence, arrival wait) · `docs/agent-execution-playbook.md` — cloud-agent execution loop (dev.to-adapted) · `CHANGELOG.md` (dated history of what actually shipped — prefer this and `git log`/open GitHub issues over a standalone self-audit doc for "what's left to do"), `SECURITY.md` (threat model) · `docs/` — ADRs, i18n reviews · `.notes/meeting_notes.md` — dated decision log for later sessions.
