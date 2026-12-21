# Supply-Chain Evidence & CycloneDX 1.5 SBOM Pipeline (WS-30 / #496)

Reproducible, offline-deterministic Software Bill of Materials (SBOM), supplementary asset register, and SHA-256 checksum pipeline for **AI Research Orchestrator**.

## Inventories & Scopes

| Artifact                                | Scope         | Contents                                                                                                                                                                          |
| --------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sbom-runtime.cdx.json`                 | `runtime`     | Distributed runtime npm dependency graph (`pnpm licenses list --prod --json`, exact-version license file digests, `pnpm-lock.yaml` integrity & edges) + vendored Workbox modules. |
| `sbom-development.cdx.json`             | `development` | Full workspace npm dependency graph (`scope: "required"` for runtime vs. `scope: "excluded"` for dev/build-only tooling) derived from `pnpm-lock.yaml` snapshots.                 |
| `sbom-distributed.cdx.json`             | `distributed` | Exact file inventory of built `dist/` artifacts (including `dist/404.html`) with SHA-256 digests, byte sizes, source git SHA, and `pnpm-lock.yaml` SHA-256.                       |
| `checksums-sha256.txt`                  | `checksums`   | Canonically sorted `sha256sum`-compatible manifest covering `pnpm-lock.yaml`, generated SBOMs, and every distributed file in `dist/`.                                             |
| `docs/supply-chain/asset-register.json` | `assets`      | Checked-in machine-readable register of every tracked file under `public/` plus non-file runtime asset policies (including Heroicons v2 MIT attribution).                         |

## Commands

```bash
# Validate the checked-in supplementary asset register against public/
pnpm run sbom:validate

# Generate all three CycloneDX 1.5 SBOMs + checksums after `pnpm run build`
pnpm run sbom:generate -- --out-dir dist-sbom --require-dist

# Fail-closed validation of asset register, all 3 SBOMs (CycloneDX 1.5 strict JSON schema + live digest/inventory cross-checks), and SHA-256 checksums
pnpm run sbom:validate -- --dir dist-sbom --require-dist

# Regenerate docs/supply-chain/asset-register.json after adding/updating public/ assets
pnpm run sbom:generate -- --update-register
```

pnpm 12 records the pinned package manager in a separate YAML document in `pnpm-lock.yaml`. The shared lockfile reader conflict-checks and merges that document with the application dependency graph. The development SBOM includes package-manager and workspace configuration dependencies; the runtime SBOM starts only from the application's production dependencies.

## Security & Privacy Guarantees

- **Official CycloneDX 1.5 schema validation:** Every generated SBOM is validated offline against the pinned OWASP CycloneDX 1.5 strict JSON Schema (`@cyclonedx/cyclonedx-library` + `ajv`) before project-specific invariant checks.
- **No fabricated licenses:** Valid SPDX expressions/IDs are emitted per CycloneDX 1.5; explicit `NOASSERTION` and `NONE` sentinels and non-SPDX strings are preserved under `license.name` without guessing. Unclassified `public/` assets emit `NOASSERTION`.
- **Exact-version license evidence:** Installed package `LICENSE` files are read via `scripts/lib/packageLicenseFiles.mjs` (shared with `THIRD_PARTY_NOTICES.md`) to attach copyright lines and `aro:licenseFileSha256` without leaking host paths.
- **No host path or secret leaks:** `scripts/lib/sbomLeakCheck.mjs` recursively walks every decoded string value (avoiding JSON backslash-escaping bypasses) and rejects `/home/...`, `/Users/...`, `/tmp/...`, `/mnt/...`, `/var/folders/...`, Windows host paths (`C:\Users\...`, etc.), `file://`, and Gemini/OpenAI/Anthropic/GitHub token patterns.
- **Fail-closed CI:** `deploy.yml` validates `asset-register.json` in `Typecheck, Lint & Tests`; in `Production Build` (after `cp dist/index.html dist/404.html`), it generates and validates all three CycloneDX 1.5 SBOMs + `checksums-sha256.txt` against live `dist/` and `pnpm-lock.yaml`, and uploads `sbom-evidence`.
