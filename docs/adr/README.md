# Architecture Decision Records

Index of ADRs for AI-Research-Orchestrator. Each record captures one significant architectural decision, its context, and consequences. Newest decisions supersede older ones where noted.

| #                                                       | Title                                                   | Status   | Date       | Notes                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------- | -------- | ---------- | --------------------------------------------------------------------------------------------- |
| [0001](0001-state-management-strategy.md)               | State Management Strategy                               | Accepted | 2026-07-16 |                                                                                               |
| [0002](0002-agent-orchestration-pattern.md)             | Agent Orchestration Pattern                             | Accepted | 2026-07-16 |                                                                                               |
| [0003](0003-security-model-client-side-keys.md)         | Security Model — Client-Side API Keys                   | Accepted | 2026-07-16 | Key storage hardened to a non-extractable `CryptoKey` in 0.4.0                                |
| [0004](0004-pwa-offline-strategy.md)                    | PWA Offline Strategy                                    | Accepted | 2026-07-16 |                                                                                               |
| [0005](0005-chart-library-recharts.md)                  | Consolidate charting on Recharts                        | Accepted | 2026-07-16 |                                                                                               |
| [0006](0006-prompt-versioning.md)                       | Prompt versioning registry                              | Accepted | 2026-07-16 |                                                                                               |
| [0007](0007-heuristic-inference-layer.md)               | Heuristic Inference Layer (Offline / No-API-Key)        | Accepted | 2026-07-17 | Superseded in part by 0009; silent demo fallback superseded by 0016                           |
| [0008](0008-multi-provider-architecture.md)             | Multi-Provider AI Architecture                          | Accepted | 2026-07-19 | OpenRouter remains `openai` + `customBaseUrl` (§3) while 0010 is Deferred                     |
| [0009](0009-non-ai-programmatic-research-engine.md)     | Consolidated Non-AI Programmatic Research Engine        | Accepted | 2026-07-22 | Consolidates the three deterministic layers into one; silent demo fallback superseded by 0016 |
| [0010](0010-openrouter-free-model-primacy.md)           | First-Class OpenRouter Provider with Free-Model Primacy | Deferred | 2026-09-02 | Dated deferral; heuristic + Ollama stay the zero-cost paths. Not Rejected.                    |
| [0011](0011-remove-cdn-import-map.md)                   | Remove the CDN Import Map                               | Accepted | 2026-07-22 | All JS dependencies bundled by Vite; `aistudiocdn.com` dropped from CSP, guarded by a CI gate |
| [0012](0012-corpus-citation-grounding.md)               | Corpus-Bound Citation Grounding                         | Accepted | 2026-08-02 | Post-ranking PMID validation; derived `aiSummary` labelling                                   |
| [0013](0013-custom-endpoint-trust-policy.md)            | Custom Endpoint Trust Policy                            | Accepted | 2026-08-02 | Origin approval + CSP coherence; no `connect-src *`                                           |
| [0014](0014-provider-structured-output-capabilities.md) | Provider Structured Output Capabilities                 | Accepted | 2026-08-02 | Replaces single `jsonMode` boolean with explicit capability flags                             |
| [0015](0015-grounded-synthesis-schema.md)               | Grounded Synthesis Schema                               | Accepted | 2026-08-02 | Optional `groundedSynthesis.claims[]` for export/import validation                            |
| [0016](0016-synthetic-demo-quarantine.md)               | Synthetic Demo Quarantine                               | Accepted | 2026-08-02 | Explicit educational demo mode; no silent demo substitution on empty/failed retrieval         |
| [0017](0017-immutable-execution-provenance.md)          | Immutable Execution Provenance                          | Accepted | 2026-08-02 | Freeze inference mode at stream start; no completion re-resolve                               |
| [0018](0018-synthesis-trust-terminology.md)             | Synthesis Trust Terminology                             | Accepted | 2026-08-03 | Rename overclaiming `verified` wire values to claim/corpus-supported                          |
| [0019](0019-ollama-first-class-local-ai.md)             | Ollama First-Class Local AI                             | Accepted | 2026-08-03 | Health/discovery, bounded NDJSON, loopback CSP parity, Settings diagnostics                   |
| [0020](0020-typed-pipeline-events.md)                   | Typed Pipeline Events                                   | Accepted | 2026-08-03 | Stable `phaseId` stream contract; supersedes free-text agent mapping in ADR 0002              |
| [0021](0021-partial-report-completion-state.md)         | Partial Report Completion State                         | Accepted | 2026-08-29 | Cancelled/restored runs are `'partial'`, never `'done'` (export watermark + chat gate)        |
| [0022](0022-preprints-via-europe-pmc.md)                | Preprints via Europe PMC                                | Accepted | 2026-12-22 | Replaces arXiv retrieval (#401)                                                               |

## Conventions

- Filenames: `NNNN-kebab-case-title.md`, numbered contiguously (no gaps).
- Status lifecycle: `Proposed → Accepted` (or `Rejected` / `Superseded` / **`Deferred`**). A `Proposed` ADR is a decision awaiting sign-off; flip it to `Accepted — <date>` once approved. `Deferred — <date>` records an explicit, dated decision _not_ to implement yet, with a trigger to revisit — it is not an indefinite Proposed.
- When a decision replaces an earlier one, mark the older ADR's relevant scope as superseded in the Notes column above and reference the superseding ADR in-file.
