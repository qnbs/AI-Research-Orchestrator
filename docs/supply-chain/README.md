# Supply-Chain Evidence & CycloneDX 1.5 SBOM Pipeline (WS-30 / #496)

Reproducible, offline-deterministic Software Bill of Materials (SBOM), supplementary asset register, and SHA-256 checksum pipeline for **AI Research Orchestrator**.

## Inventories & Scopes

| Artifact                                | Scope         | Contents                                                                                                                               |
| --------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `sbom-runtime.cdx.json`                 | `runtime`     | Distributed runtime npm packages (`pnpm licenses list --prod --json` + `pnpm-lock.yaml` SHA-512 integrity) + vendored Workbox modules. |
| `sbom-development.cdx.json`             | `development` | Full workspace dependency graph (`scope: "required"` for runtime vs. `scope: "excluded"` for dev/build-only tooling).                  |
| `sbom-distributed.cdx.json`             | `distributed` | Exact file inventory of built `dist/` artifacts with SHA-256 digests, byte sizes, source git SHA, and `pnpm-lock.yaml` SHA-256.        |
| `checksums-sha256.txt`                  | `checksums`   | Standard `sha256sum`-compatible manifest covering `pnpm-lock.yaml`, generated SBOMs, and every distributed file in `dist/`.            |
| `docs/supply-chain/asset-register.json` | `assets`      | Checked-in machine-readable register of every tracked file under `public/` plus non-file runtime asset policies.                       |

## Commands

```bash
# Validate the checked-in supplementary asset register against public/
pnpm run sbom:validate

# Generate all three CycloneDX 1.5 SBOMs + checksums after `pnpm run build`
pnpm run sbom:generate -- --out-dir dist-sbom --require-dist

# Fail-closed validation of asset register, all 3 SBOMs, and SHA-256 checksums
pnpm run sbom:validate -- --dir dist-sbom --require-dist

# Regenerate docs/supply-chain/asset-register.json after adding/updating public/ assets
pnpm run sbom:generate -- --update-register
```

## Security & Privacy Guarantees

- **No fabricated licenses:** Unknown SPDX values are omitted rather than guessed.
- **No host path or secret leaks:** `scripts/lib/sbomValidator.mjs` rejects any SBOM, asset register, or checksum manifest containing `/home/...`, `/Users/...`, `C:\Users\...`, `file://`, or API key patterns.
- **Fail-closed CI:** `deploy.yml` validates `asset-register.json` in `Typecheck, Lint & Tests`, generates and validates all three CycloneDX 1.5 SBOMs + `checksums-sha256.txt` against `dist/` in `Production Build`, and uploads them as the `sbom-evidence` workflow artifact.
