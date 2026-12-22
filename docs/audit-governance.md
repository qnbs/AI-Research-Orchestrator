# Audit governance — CI quality gates (P1-7)

Governance notes from the 2026-08-02 full-scale audit follow-up. This document
records **decisions** and **operating procedures** for repository quality and
security gates so future PRs do not re-litigate the same trade-offs.

## Coverage and static analysis posture

| Gate                                     | Where                                  | Blocking?      | Notes                                                                                                        |
| ---------------------------------------- | -------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------ |
| Typecheck / lint / unit tests + coverage | `deploy.yml`                           | **Yes**        | `pnpm run test:coverage` — 80% lines/statements on `store`/`services`/`hooks`/`lib`                          |
| Prettier `format:check`                  | `deploy.yml`                           | **Yes**        | `pnpm run format:check` on `src/**` and root markdown/json                                                   |
| Conflict marker scan                     | `deploy.yml` + `check:fast`            | **Yes**        | `pnpm run check:conflict-markers` — blocks `<<<<<<<` / `>>>>>>>` in tracked files                            |
| Husky pre-commit                         | local `git commit`                     | **Yes**        | Standalone `lint-staged`, `typecheck`, `lint`, `format:check`, `check:conflict-markers`                      |
| Husky pre-push                           | local `git push`                       | **Yes**        | Standalone `typecheck`, `lint`, `format:check`, `check:conflict-markers` (`.last-verified-tree-v2` cache)    |
| Critical-path coverage floors            | `deploy.yml` → `check:coverage-floors` | **Yes**        | Ratchet on `providers/`, `geminiService.ts`, `apiKeyService.ts`                                              |
| CodeQL                                   | `security.yml`                         | **Yes**        | `security-extended` query set                                                                                |
| Playwright E2E (Chromium)                | `e2e.yml`                              | **Yes**        | Ten-spec suite — see `docs/e2e-ci-backlog.md`                                                                |
| Cross-browser E2E                        | `e2e-cross-browser.yml`                | **Yes**        | Firefox / WebKit / mobile Chrome; blocking since 2026-08-03 (`crossBrowserAdvisory: false`)                  |
| Axe a11y smoke                           | `a11y.yml`                             | **Yes**        | Critical/serious WCAG findings fail the job                                                                  |
| DeepSource (Docker/Shell)                | GitHub App check                       | Advisory       | JavaScript analyzer **disabled** — see `docs/deepsource-javascript-ci.md`; ESLint + deploy.yml authoritative |
| DeepSource AI Review                     | On-demand `@deepsourcebot review`      | Process gate   | Mandatory on every PR open/fix push (rules `011`/`013`); not a GitHub required-check substitute              |
| Deployment record pruning                | `deploy.yml` + `prune-deployments.yml` | **Yes** (main) | Keep latest 3 `github-pages` deployments per environment; weekly/dispatch safety net                         |
| CodeAnt / Semgrep / gitleaks             | GitHub App checks                      | Mixed          | See workflow outputs per PR                                                                                  |

**Coverage scope:** Vitest gates logic layers (`src/store`, `src/services`, `src/hooks`, `src/lib`). UI views are covered by Playwright E2E instead.

**Concurrency:** Deploy, E2E, cross-browser, a11y, and security cancel in-progress runs on `pull_request` only — never cancel an in-flight `main` validation/deploy. Details: `docs/ci-branch-governance.md`.

**Merge to `main`:** dual gate in `docs/pr-merge-gate.md` — required CI green **and** review quiescence on the same head, including the arrival wait. Green CI alone is not enough.

### Known false positives / external failures

- **DeepSource JavaScript:** analyzer **`enabled = false` in `.deepsource.toml`** (2026-11-04); dashboard should match (`docs/deepsource-dashboard-off.md`). ESLint + `deploy.yml` authoritative for TS/TSX. Do not use global `.devcontainer/**` or `src/**` DeepSource excludes (#410).
- **DeepSource AI Review:** team AI Review is on-demand — always comment `@deepsourcebot review` after PR open and every fix push; address findings in the correction loop before merge.
- **Claude Code Review:** removed 2026-08-02, restored 2026-12-22 as an advisory job (`claude-code-review.yml`, on PR open). Not a required check. On-demand `@claude` via `claude.yml`.

## `pnpm audit` governance

### Current posture

| Context                                      | Command                         | Threshold     | Blocking?                                                                   |
| -------------------------------------------- | ------------------------------- | ------------- | --------------------------------------------------------------------------- |
| CI (`security.yml` job `pnpm audit (high+)`) | `pnpm audit --audit-level=high` | high+         | **Yes** (required check). `deploy.yml` only runs `check:audit-ignore-paths` |
| Weekly schedule (`security.yml`)             | same                            | high+         | Alert only (workflow still fails)                                           |
| Maintainer local                             | `pnpm audit` (no flag)          | informational | No                                                                          |

### Snyk (advisory)

`snyk.yml` scans `pnpm-lock.yaml` weekly and on demand, on `main` only. It is a signal, not a
merge gate: a finding at high or above turns that run red and blocks nothing else.

- It scans with `--dev`. Without it Snyk reads only the runtime packages (130 of 852 on 2026-12-22).
- The run is red if Snyk reads less than 90 % of the packages in `pnpm-lock.yaml`, because an unread lockfile also yields zero findings.
- Without the `SNYK_TOKEN` secret the run reports **skipped**, which is not a clean result.
- Fix findings with an update or a bounded override. Exceptions go in `.snyk` with a reason and an expiry date.
- Dependabot owns update pull requests. Keep Snyk's automatic fix pull requests off.

### Moderate-severity advisories

Moderate findings are **tracked but not CI-blocking** because:

- Client-only PWA: no server-side attack surface for many transitive dev-tool advisories.
- High/critical issues in runtime dependencies are still gated at `--audit-level=high`.

**Procedure when moderates appear:**

1. Run `pnpm audit` locally and capture the advisory IDs.
2. If the vulnerable package is in **production** `dependencies` (not dev-only),
   open a Dependabot consolidation PR or manual bump within one sprint.
3. Record disposition in `docs/dependabot-disposition.md` (rule `012`).
4. Do **not** lower the CI threshold to `moderate` without a security review —
   it would block merges on dev-tool noise.

### Exceptions

- Emergency merge with known moderate in a **devDependency** only: document in PR
  body + `dependabot-disposition.md`; fix in follow-up PR.
- Never ignore **high** or **critical** in production paths.
- `pnpm.auditConfig.ignoreGhsas` is allowed only for an unpatched advisory whose
  **every** `pnpm why --json` chain is a documented non-production tool. As of
  **2026-11-03** (`@lhci/cli@0.16.0`), the prior LHCI-only `extract-zip` ignores
  were removed because the package left the tree; `ignoreGhsas` is empty until a
  new narrowly scoped exception is documented.
  `pnpm run check:audit-ignore-paths` walks each chain independently — an allowed
  LHCI path does not mask a sibling production path — and fails CI if any chain
  omits the documented ancestor, if a chain reaches the app as a production
  `dependency`, if the package is listed in `package.json` `dependencies`, or if
  the ignore goes stale after the package leaves the tree.

## Cross-references

- Branch protection / concurrency / artifacts: `docs/ci-branch-governance.md`
- E2E promotion: `docs/e2e-ci-backlog.md`
- DeepSource dashboard: `docs/deepsource-setup.md`
- Dependabot process: `.cursor/rules/012-dependabot-pr-gate.mdc`
- Full audit: `docs/audits/2026-08-02-full-scale-audit.md`
