# AI Research Orchestrator

<p align="center">
  <img src="public/icons/icon-512.png" alt="AI Research Orchestrator logo" width="128" height="128" />
</p>

[![Ask DeepWiki](https://img.shields.io/badge/DeepWiki-AI_Research_Orchestrator-0f766e?style=flat-square)](https://deepwiki.com/qnbs/AI-Research-Orchestrator)

![Status](https://img.shields.io/badge/Status-Local--First_PWA-success?style=flat-square)
![Version](https://img.shields.io/badge/Version-0.4.7-blue?style=flat-square)
![Tech](https://img.shields.io/badge/Stack-React_19_|_TypeScript_|_Multi--Provider-blueviolet?style=flat-square)
![License](https://img.shields.io/badge/License-Apache_2.0-blue?style=flat-square)
![Privacy](https://img.shields.io/badge/Privacy-Local_First-green?style=flat-square)

> **Client-only PWA for biomedical literature review:** PubMed and preprint retrieval, multi-provider AI (or heuristic fallback), a local knowledge base, and scientometric exploration.

**[Live Demo](https://qnbs.github.io/AI-Research-Orchestrator/)** · [SECURITY.md](./SECURITY.md) · [CONTRIBUTING.md](./CONTRIBUTING.md) · [CHANGELOG.md](./CHANGELOG.md) · [NOTICE](./NOTICE) · [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) · [AGENTS.md](./AGENTS.md) · [PR merge gate](./docs/pr-merge-gate.md)

Provider keys (optional): [Gemini](https://aistudio.google.com/) · OpenAI · Anthropic · [OpenRouter](https://openrouter.ai/) (free models) · or run **Ollama / Heuristic** with no cloud key.

---

## English Documentation

### Executive overview

**AI Research Orchestrator** is a **client-only** React Progressive Web App. It couples **PubMed** (NCBI E-utilities) and optional preprint retrieval (**Europe PMC**) with a pluggable AI layer — default live model **Google Gemini `gemini-helium`**, plus OpenAI, Anthropic, **OpenRouter**, local **Ollama**, or a deterministic **heuristic** engine.

The orchestrator runs a multi-phase pipeline: natural-language intent → Boolean/MeSH-oriented query formulation → live fetch → relevance ranking (semantic when live; lexical in heuristic mode) → streaming, cited synthesis where the runtime supports it.

**Core principles**

- **Local-first storage** — Reports, history, settings, collections, and the knowledge base live in IndexedDB (Dexie). There is **no application backend** that stores your research. In live mode the browser still sends prompts and article metadata to the **selected AI provider**, and search traffic to NCBI/Europe PMC — see [SECURITY.md](./SECURITY.md).
- **Progressive enhancement** — A configured live provider is the high-fidelity path; the heuristic layer keeps every AI-backed surface usable offline or without a cloud key (ADR [0007](docs/adr/0007-heuristic-inference-layer.md) / [0009](docs/adr/0009-non-ai-programmatic-research-engine.md)).
- **Agentic pipeline** — Conceptual agent roles (query, fetch, rank, synthesize) for the debugger UI map to phases of one stream, not separate OS processes.
- **Grounding with honest labels** — Ranked insights and exports are corpus-validated **where implemented**. Narrative synthesis is labeled **corpus-supported** / **claim-supported** or **unverified narrative draft** from claim-level lexical checks (ADR [0012](docs/adr/0012-corpus-citation-grounding.md), [0018](docs/adr/0018-synthesis-trust-terminology.md)). That is **not** a guarantee that every sentence is fully verified against primary literature.

### Offline / heuristic mode

Without a usable live-provider key, while offline, or with **Force Heuristic Mode** enabled (Settings → AI Configuration):

- Orchestrator uses local query building, PubMed fetch when online (or an explicit **Educational Demo** corpus path — never a silent substitute for failed live retrieval; ADR [0016](docs/adr/0016-synthetic-demo-quarantine.md)), lexical ranking, and structured markdown synthesis.
- TL;DR, similar articles, author/journal tools, and report chat share the same TypeScript contracts as the live path.
- The header badge reflects mode (e.g. heuristic vs live + provider).
- Cost estimator reports `$0 · Heuristic mode` when heuristic is active.
- First launch may seed dismissible educational demo Knowledge Base entries.

### Features

#### 1. Orchestrator (agentic pipeline)

- **Query formulation** — Natural language → Boolean strings oriented toward PubMed/MeSH.
- **Live retrieval** — NCBI E-utilities (and optional Europe PMC preprints), with rate limits and backoff.
- **Relevance ranking** — Scores 0–100 from titles and available abstracts (metadata-only records ranked accordingly). Live providers may use model reasoning budgets; heuristic mode uses lexical ranking.
- **Synthesis** — Streams a cited executive summary when possible. Treat unverified narrative sections as drafts pending primary-source review.
- **Cancel anytime** — Stop a running pipeline and keep whatever was collected so far. Partial results are `'partial'`, never `'done'` (ADR [0021](docs/adr/0021-partial-report-completion-state.md)): UI banner, no report chat, and exports watermark `PARTIAL REPORT — RESEARCH DID NOT FINISH`. A saved checkpoint remains resumable.

#### 2. Knowledge Base

- Deduplicating library for articles and reports (highest-fidelity metadata wins on merge).
- Faceted filtering (tags, article types, authors, venues).
- Charts for publication trends, journal distributions, and keyword frequency (**Recharts** only — ADR [0005](docs/adr/0005-chart-library-recharts.md)).

#### 3. Rapid Research Assistant

- Paste text for extractive/generative TL;DR (live or heuristic).
- Similar articles via provider search when live, or lexical/demo paths in heuristic mode.
- Optional Gemini web grounding when enabled — **provider-dependent**, not a universal guarantee.

#### 4. Scientometric hubs (authors & journals)

- Author clustering from co-authorship/affiliation signals — **assistive**, not authoritative identity resolution.
- **Estimated** H-index-style and career signals from the retrieved corpus — not official bibliometric database values.
- Journal profiles (scope, OA heuristics, themes). PubMed `free full text` is **not** identical to every definition of “open access”.

### Technical architecture

Progressive Web App (service worker, installable, GitHub Pages SPA via `404.html`) — ADR [0004](docs/adr/0004-pwa-offline-strategy.md).

| Area   | Choice                                                                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI     | React 19, TypeScript strict, Tailwind CSS v4 (“Cybernetic” glassmorphism), Framer Motion                                                                |
| State  | Redux Toolkit + RTK Query; Dexie/IndexedDB persistence                                                                                                  |
| AI     | Lazy-loaded providers (`gemini`, `openai`, `anthropic`, `openrouter`, `ollama`, `heuristic`) — ADR [0008](docs/adr/0008-multi-provider-architecture.md) |
| Charts | Recharts only                                                                                                                                           |
| Export | JSON, CSV, RIS, BibTeX, PDF (jsPDF); HTML/Markdown sanitized with DOMPurify                                                                             |
| Build  | Vite 8; CSP hash patched on build; no CDN import map (ADR [0011](docs/adr/0011-remove-cdn-import-map.md))                                               |

**Design notes:** streaming synthesis where the provider supports it; exponential backoff / circuit breakers on external calls; lazy-loaded views; WCAG-oriented UI with `⌘+K` command palette.

### Getting started

#### Quick start (live demo)

1. Open **[https://qnbs.github.io/AI-Research-Orchestrator/](https://qnbs.github.io/AI-Research-Orchestrator/)**.
2. **Settings** (gear) → **AI Configuration**.
3. Choose a provider and save a key **or** use **Local AI (Ollama)** / **Heuristic (local)** without a cloud key.
4. Start from Orchestrator or Rapid Research.

Keys are AES-GCM encrypted in IndexedDB (Web Crypto). Encryption protects keys at rest; it does **not** protect against malware or XSS in a compromised session — [SECURITY.md](./SECURITY.md), ADR [0003](docs/adr/0003-security-model-client-side-keys.md).

#### Prerequisites

- Node.js **≥22.19.0** (CI/local baseline **26.15.1 LTS**) and **pnpm 12.30.1**
- Node.js 25+ does not bundle Corepack; run `npm install --global corepack@0.37.0`, then `corepack enable`.
- A modern browser (Chrome, Edge, Firefox, Safari)
- Optional: Gemini / OpenAI / Anthropic / OpenRouter API key, or Ollama locally, or heuristic-only use

#### Local development

```bash
git clone https://github.com/qnbs/AI-Research-Orchestrator.git
cd AI-Research-Orchestrator
pnpm install --frozen-lockfile   # Node ≥22.19.0; baseline 26.15.1; pnpm 12.30.1
pnpm run dev                     # http://localhost:3000
pnpm run build                   # production bundle + CSP hash patch → dist/
```

#### Tests & CI

```bash
pnpm run typecheck      # TypeScript (strict, no emit)
pnpm run lint           # ESLint (zero-warning gate)
pnpm run test:coverage  # Vitest + logic-layer coverage floors
pnpm run test:e2e       # Playwright — prefer scoped local runs; full suite in CI
pnpm run build
```

On every **push** to `main` and every **PR** targeting `main`, GitHub Actions runs:

| Gate                                                                            | Workflow                                              |
| ------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Typecheck, lint, format, coverage, docs-drift, build, bundle budget, Lighthouse | `deploy.yml`                                          |
| Playwright E2E (Chromium, ten specs)                                            | `e2e.yml` (**blocking**)                              |
| Cross-browser E2E (Firefox, WebKit, mobile Chrome — same ten specs)             | `e2e-cross-browser.yml` (**blocking**)                |
| Axe critical/serious smoke                                                      | `a11y.yml` (**blocking**)                             |
| PWA service-worker registration (real production build + `vite preview`)        | `pwa-e2e.yml` (**blocking**)                          |
| CodeQL, Dependency Review, `pnpm audit` (high+), gitleaks                       | `security.yml`                                        |
| Codecov (coverage, Test Analytics, Bundle Analysis) — advisory                  | `deploy.yml` + [`docs/codecov.md`](./docs/codecov.md) |

GitHub Pages upload/deploy runs only on `refs/heads/main` (not on pull requests). Required checks, PR-only `cancel-in-progress`, and ruleset expectations: [`docs/ci-branch-governance.md`](./docs/ci-branch-governance.md). Dual merge gate (all required CI checks green **and** review quiescence, including the arrival wait): [`docs/pr-merge-gate.md`](./docs/pr-merge-gate.md). Contributor review loop: [`CONTRIBUTING.md`](./CONTRIBUTING.md).

#### Cursor / IDE

[`AGENTS.md`](./AGENTS.md), [`.cursor/index.mdc`](./.cursor/index.mdc), `.cursor/rules/*.mdc`, [`docs/pr-merge-gate.md`](./docs/pr-merge-gate.md), and [`CONTRIBUTING.md`](./CONTRIBUTING.md).

### Multi-provider setup

**Settings → AI Configuration → AI Provider**

| Provider          | Key format           | Notes                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Google Gemini     | `AQ.…` / `AIza…`     | Default live model `gemini-helium`; optional Google Search grounding                                                                                                                                                                                                                                                                       |
| OpenAI            | `sk-…`               | Official API or OpenAI-compatible proxies via **Base URL**                                                                                                                                                                                                                                                                                 |
| Anthropic         | `sk-ant-…`           | Claude models via the Messages API                                                                                                                                                                                                                                                                                                         |
| OpenRouter        | `sk-or-…` or sign-in | Many models with one key, starting with a free one (`z-ai/glm-5.3:free`). By default asks only for providers that do not collect prompts (users can opt in to prompt-collecting providers after explicit confirmation) and never switches to a paid model or another provider — ADR [0010](docs/adr/0010-openrouter-free-model-primacy.md) |
| Local AI (Ollama) | none                 | Default `http://localhost:11434` (or custom Base URL); prompt budgets prefer the model's real runtime context window (`/api/show`) over a parameter-count guess; PubMed/Europe PMC still use the network when online — ADR [0019](docs/adr/0019-ollama-first-class-local-ai.md)                                                            |
| Heuristic (local) | none                 | Deterministic fallback; `$0`; no provider network                                                                                                                                                                                                                                                                                          |

**OpenRouter in five steps**

1. Settings → AI Configuration → provider **OpenRouter**.
2. **Sign in with OpenRouter**, or create a key at [openrouter.ai/keys](https://openrouter.ai/keys) and save it.
3. **Choose a model.** Free models come first. Models without JSON output cannot do searches and ranking.
4. **Test connection and show limits** shows how many free requests are left today. Free models allow 20 requests per minute and 50 per day, or 1000 per day after buying 10 credits once ([limits](https://openrouter.ai/docs/api-reference/limits), checked 2026-12-24).
5. Start a research. The report and every export name the model that answered.

Architecture: [ADR 0008](docs/adr/0008-multi-provider-architecture.md).

### Configuration

Granular AI settings (provider-dependent where noted):

- **AI persona** — Neutral Scientist, Concise Expert, Detailed Analyst, or Creative Synthesizer
- **Temperature** — creativity vs. determinism
- **Thinking budget** — internal reasoning tokens where the selected model supports it (e.g. Gemini 2.5 Flash)
- **Output language** — English, German, French, Spanish (independent of UI locale)
- **Force Heuristic Mode** — stay on the deterministic engine even when a live key is present

### Privacy & security

- **Local storage** — research data in IndexedDB; no app server stores it.
- **Direct-to-API** — live mode talks to the selected AI provider, NCBI, and optionally Europe PMC.
- **Portability** — export JSON, CSV, RIS, BibTeX, or PDF anytime.

Threat model and residual risks: [SECURITY.md](./SECURITY.md).

### Deployment

Configured for **GitHub Pages**:

1. **Automatic** — merge/push to `main` runs quality gates, then Pages deploy (`deploy.yml`).
2. **Manual** — `pnpm run build` and host the `dist/` folder.

SPA deep links use a `404.html` → `index.html` fallback (CI generates this). Blocking E2E/a11y/security workflows run alongside deploy quality jobs — see [`docs/ci-branch-governance.md`](./docs/ci-branch-governance.md).

#### Self-hosting

Set `VITE_BASE_PATH` and optional `VITE_SITE_ORIGIN` before build:

| Host scenario             | `VITE_BASE_PATH`             | `VITE_SITE_ORIGIN`            | Example URL                                        |
| ------------------------- | ---------------------------- | ----------------------------- | -------------------------------------------------- |
| GitHub Pages (default CI) | `/AI-Research-Orchestrator/` | `https://qnbs.github.io`      | `https://qnbs.github.io/AI-Research-Orchestrator/` |
| Root static host          | `/`                          | `https://your-domain.example` | `https://your-domain.example/`                     |
| Subpath static host       | `/my-app/`                   | `https://your-domain.example` | `https://your-domain.example/my-app/`              |

```bash
VITE_BASE_PATH=/ VITE_SITE_ORIGIN=https://your-domain.example pnpm run build
# or GitHub Pages defaults:
VITE_BASE_PATH=/AI-Research-Orchestrator/ VITE_SITE_ORIGIN=https://qnbs.github.io pnpm run build
```

Serve `dist/` under the chosen base path; copy `dist/index.html` to `dist/404.html` for SPA recovery on hosts that need it (GitHub Actions does this automatically).

### Troubleshooting

| Symptom                     | What to try                                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blocked / no-key UX         | Settings → AI Configuration: add a provider key, use Ollama, or rely on Heuristic mode                                                                                    |
| PubMed failures             | Check network; respect NCBI rate limits; optional NCBI API key in settings                                                                                                |
| Ollama “unavailable”        | Ensure Ollama is running; check Base URL / loopback; see Settings health panel                                                                                            |
| PWA install missing         | HTTPS + valid `manifest.json`; try a Chromium-based browser                                                                                                               |
| Blank page after navigation | Follow [safe recovery](#safe-recovery) to preserve saved research.                                                                                                        |
| CI red                      | `pnpm run typecheck`, `pnpm run lint`, scoped `vitest` / Playwright; read job logs (cancelled ≠ suite failure — see [`docs/e2e-ci-backlog.md`](./docs/e2e-ci-backlog.md)) |

#### Safe recovery

Reconnect, save any open work, and hard reload the app. If the screen stays blank, close other app tabs. In browser developer tools, unregister only the service worker for the app's scope (on GitHub Pages, `/AI-Research-Orchestrator/`). Reopen the app online. If necessary, remove only Cache Storage entries you can identify as belonging to this app.

**Keep IndexedDB intact.** Clearing site data can erase local reports, the Knowledge Base, settings, and stored keys. There is no server copy. Before deliberately deleting any data, export and verify backups of the work you need. If you cannot back it up, stop before deleting it.

### License

Licensed under the **Apache License, Version 2.0** — see [`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE), and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md). Prior releases through `v0.4.7` remain available under their original MIT License grant. Software licensing covers this application only; retrieved PubMed/Europe PMC content and AI provider outputs remain governed by their respective source and provider terms.

### Further reading

- [CHANGELOG.md](./CHANGELOG.md) — what shipped
- [docs/ci-branch-governance.md](./docs/ci-branch-governance.md) — CI / ruleset
- [docs/pr-merge-gate.md](./docs/pr-merge-gate.md) — dual merge gate (CI + review quiescence)
- [docs/adr/README.md](./docs/adr/README.md) — architecture decisions
- [docs/release-policy.md](./docs/release-policy.md) — version / deploy identity

---

## Deutsche Dokumentation

> **Bilingual product exception** (rule `010`): this German section is maintained for end users alongside the English documentation above. English remains authoritative for CI, agent, and governance facts.

### Überblick

**AI Research Orchestrator** ist eine **clientseitige** Progressive Web App für biomedizinische Literaturrecherchen: **PubMed** (NCBI) und optional Preprints (**Europe PMC**), plus austauschbare KI — Standard-Live-Modell **Google Gemini `gemini-helium`**, außerdem OpenAI, Anthropic, **OpenRouter**, lokales **Ollama** oder eine deterministische **Heuristik**.

Die Pipeline: natürliche Sprache → boolesche/MeSH-orientierte Query → Live-Abruf → Relevanzranking (semantisch live; lexikalisch in der Heuristik) → gestreamte, zitierte Synthese, soweit der Runtime-Pfad das unterstützt.

**Kernprinzipien**

- **Local-First-Speicher** — Berichte, Historie, Einstellungen, Collections und Wissensdatenbank in IndexedDB. Es gibt **kein Anwendungs-Backend**, das Ihre Recherche speichert. Im Live-Modus gehen Prompts und Artikelmetadaten an den **gewählten KI-Anbieter** sowie Suchtraffic an NCBI/Europe PMC — siehe [SECURITY.md](./SECURITY.md).
- **Progressive Enhancement** — Live-Anbieter für hohe Treue; die Heuristik hält alle KI-Flächen offline/ohne Cloud-Key nutzbar (ADR [0007](docs/adr/0007-heuristic-inference-layer.md) / [0009](docs/adr/0009-non-ai-programmatic-research-engine.md)).
- **Agentische Pipeline** — Debugger-Rollen entsprechen Phasen eines Streams, nicht separaten OS-Prozessen.
- **Grounding mit ehrlichen Labels** — Korpusvalidierung **wo umgesetzt**. Narrative Synthese heißt **corpus-supported** / **claim-supported** oder **unverified narrative draft** (ADR [0012](docs/adr/0012-corpus-citation-grounding.md), [0018](docs/adr/0018-synthesis-trust-terminology.md)) — **keine** Garantie, dass jeder Satz vollständig verifiziert ist.

### Offline- / Heuristik-Modus

Ohne nutzbaren Live-Key, offline oder mit **Force Heuristic Mode** (Einstellungen → AI Configuration / KI-Konfiguration): lokale Query-Formulierung, PubMed wenn online (expliziter **Educational-Demo**-Pfad — kein stilles Ersetzen fehlgeschlagener Live-Läufe; ADR [0016](docs/adr/0016-synthetic-demo-quarantine.md)), lexikalisches Ranking, Template-Synthese, TL;DR, Autoren-/Journal-Tools und report-gebundener Chat. Details: ADR 0007.

### Funktionen

#### 1. Orchestrator

- Query-Formulierung, NCBI-/Europe-PMC-Abruf mit Rate-Limits, Ranking 0–100 aus Titel/Abstracts, gestreamte Synthese. Unverifizierte Narrative als Entwurf behandeln. Jederzeit abbrechbar — Teilergebnisse bleiben erhalten, sind aber eindeutig `'partial'` (nie `'done'`; ADR [0021](docs/adr/0021-partial-report-completion-state.md)): Banner, kein Report-Chat, Export-Wasserzeichen `PARTIAL REPORT — RESEARCH DID NOT FINISH`. Ein gespeicherter Checkpoint bleibt fortsetzbar.

#### 2. Wissensdatenbank

- Deduplizierung, Facettenfilter, Charts (nur Recharts).

#### 3. Forschungsassistent

- TL;DR, Ähnlichkeitssuche (live oder lexikalisch), optionales Gemini-Web-Grounding (**anbieterabhängig**).

#### 4. Szientometrische Hubs

- Autoren-Clustering als Hilfsmittel; **geschätzte** Impact-Signale; Journal-Profile. PubMed-`free full text` ≠ jede OA-Definition.

### Technische Architektur

PWA (Service Worker, installierbar, GitHub Pages mit `404.html`-Fallback) — ADR [0004](docs/adr/0004-pwa-offline-strategy.md).

| Bereich | Wahl                                                                                                                                            |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| UI      | React 19, TypeScript strict, Tailwind CSS v4, Framer Motion                                                                                     |
| State   | Redux Toolkit + RTK Query; Dexie/IndexedDB                                                                                                      |
| KI      | Lazy Provider (`gemini`, `openai`, `anthropic`, `openrouter`, `ollama`, `heuristic`) — ADR [0008](docs/adr/0008-multi-provider-architecture.md) |
| Charts  | nur Recharts                                                                                                                                    |
| Export  | JSON, CSV, RIS, BibTeX, PDF; DOMPurify                                                                                                          |
| Build   | Vite 8; CSP-Hash beim Build; kein CDN-Import-Map (ADR [0011](docs/adr/0011-remove-cdn-import-map.md))                                           |

### Erste Schritte

#### Schnellstart (Live-Demo)

1. **[https://qnbs.github.io/AI-Research-Orchestrator/](https://qnbs.github.io/AI-Research-Orchestrator/)** öffnen.
2. **Einstellungen** → **AI Configuration** / KI-Konfiguration.
3. Anbieter + Key **oder** Ollama / Heuristik ohne Cloud-Key.
4. Orchestrator oder Rapid Research starten.

Keys: AES-GCM in IndexedDB — schützt at rest, nicht vor Malware/XSS ([SECURITY.md](./SECURITY.md), ADR [0003](docs/adr/0003-security-model-client-side-keys.md)).

#### Voraussetzungen

- Node.js **≥22.19.0** (CI/local baseline **26.15.1 LTS**) und **pnpm 12.30.1**
- Node.js 25+ enthält Corepack nicht mehr; `npm install --global corepack@0.37.0` und danach `corepack enable` ausführen.
- Moderner Browser
- Optional: Gemini-/OpenAI-/Anthropic-/OpenRouter-Key, lokales Ollama, oder nur Heuristik

#### Lokale Entwicklung

```bash
git clone https://github.com/qnbs/AI-Research-Orchestrator.git
cd AI-Research-Orchestrator
pnpm install --frozen-lockfile   # Node ≥22.19.0; baseline 26.15.1; pnpm 12.30.1
pnpm run dev
pnpm run build
```

#### Tests & CI

```bash
pnpm run typecheck
pnpm run lint
pnpm run test:coverage
pnpm run test:e2e    # lokal eher scoped; volle Suite in CI
pnpm run build
```

Push/PR gegen `main`: `deploy.yml`, blockierendes Chromium-E2E, blockierendes Cross-Browser-E2E (Firefox/WebKit/mobile Chrome), Axe-A11y, blockierendes PWA-Service-Worker-Registrierungs-Gate (`pwa-e2e.yml`), Security. Pages-Deploy nur auf `main`. Details: [`docs/ci-branch-governance.md`](./docs/ci-branch-governance.md). Dual-Merge-Gate (CI + Review-Quieszenz): [`docs/pr-merge-gate.md`](./docs/pr-merge-gate.md).

#### Cursor / IDE

[`AGENTS.md`](./AGENTS.md), [`.cursor/index.mdc`](./.cursor/index.mdc), `.cursor/rules/*.mdc`, [`docs/pr-merge-gate.md`](./docs/pr-merge-gate.md), [`CONTRIBUTING.md`](./CONTRIBUTING.md).

### Multi-Provider

**Einstellungen → AI Configuration → AI Provider** — gleiche Tabelle wie im englischen Abschnitt (Gemini / OpenAI / Anthropic / OpenRouter / Ollama / Heuristik). Architektur: [ADR 0008](docs/adr/0008-multi-provider-architecture.md).

**OpenRouter in fünf Schritten**

1. Einstellungen → KI-Konfiguration → Anbieter **OpenRouter**.
2. **Mit OpenRouter anmelden** oder einen Schlüssel unter [openrouter.ai/keys](https://openrouter.ai/keys) anlegen und speichern.
3. **Modell auswählen.** Kostenlose Modelle stehen oben. Modelle ohne JSON-Ausgabe können keine Suchanfragen und keine Bewertung.
4. **Verbindung testen und Limits anzeigen** zeigt, wie viele kostenlose Anfragen heute noch übrig sind. Kostenlose Modelle erlauben 20 Anfragen pro Minute und 50 pro Tag, nach einmaligem Kauf von 10 Credits 1000 pro Tag ([Limits](https://openrouter.ai/docs/api-reference/limits), geprüft am 24.12.2026).
5. Recherche starten. Der Bericht und jeder Export nennen das Modell, das geantwortet hat.

### Konfiguration

- **KI-Persona** — Neutral Scientist, Concise Expert, Detailed Analyst, Creative Synthesizer
- **Temperatur**, **Thinking Budget** (wo das Modell es unterstützt, z. B. Gemini 2.5 Flash)
- **Ausgabesprache** — EN/DE/FR/ES
- **Force Heuristic Mode**

### Datenschutz & Sicherheit

Local-First, kein App-Backend für Forschungsdaten; Live-Modus = Direkt-zu-API (Anbieter + NCBI/Europe PMC); Export jederzeit. Bedrohungsmodell: [SECURITY.md](./SECURITY.md).

#### Leere Seite nach der Navigation

Stellen Sie die Internetverbindung wieder her, speichern Sie offene Arbeiten und laden Sie die App ohne Browser-Cache neu. Bleibt die Seite leer, schließen Sie die anderen App-Tabs. Melden Sie in den Entwicklertools nur den Service Worker der App ab (auf GitHub Pages für `/AI-Research-Orchestrator/`). Öffnen Sie die App wieder online. Entfernen Sie bei Bedarf nur Einträge im Cache Storage, die eindeutig zu dieser App gehören.

**Behalten Sie IndexedDB bei.** Das Löschen von Websitedaten kann lokale Berichte, Wissensdatenbank, Einstellungen und gespeicherte Schlüssel entfernen. Es gibt keine Serverkopie. Exportieren und prüfen Sie vor einer bewussten Löschung Sicherungskopien Ihrer Arbeit. Wenn keine Sicherung möglich ist, löschen Sie nichts.

### Deployment & Self-Hosting

Wie im englischen Abschnitt: GitHub Pages über `deploy.yml`; portable `dist/` mit `VITE_BASE_PATH` / `VITE_SITE_ORIGIN`. Governance: [`docs/ci-branch-governance.md`](./docs/ci-branch-governance.md).

### Fehlerbehebung

| Symptom              | Hinweis                                                           |
| -------------------- | ----------------------------------------------------------------- |
| Kein Key / blockiert | AI Configuration: Key, Ollama oder Heuristik                      |
| PubMed-Fehler        | Netz / NCBI-Limits; optionaler NCBI-Key                           |
| Ollama unavailable   | Dienst + Base URL; Health-Panel in Settings                       |
| CI rot               | Lokal typecheck/lint; Job-Logs lesen (`cancelled` ≠ Suite-Fehler) |

### Lizenz

Lizenziert unter der **Apache-Lizenz, Version 2.0** — siehe [`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE) und [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md). Frühere Releases bis `v0.4.7` bleiben unter ihrer ursprünglichen MIT-Lizenz verfügbar. Die Softwarelizenz gilt ausschließlich für diese Anwendung; abgerufene PubMed-/Europe-PMC-Inhalte sowie KI-Anbieter-Ausgaben unterliegen den jeweiligen Quell- und Anbieterbedingungen.

### Haftungsausschluss

Dieses Tool nutzt generative KI und lexikalisches Grounding. Es können Ungenauigkeiten auftreten. Prüfen Sie Ergebnisse immer anhand der verlinkten Primärquellen in den Berichten.
