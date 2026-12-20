---
name: aro-supply-chain-sbom
description: Qualify dependency and build changes or verify AI Research Orchestrator web SBOM, asset register, and checksum evidence.
---

# Web supply-chain evidence

- For inventory generation or validation, use the [supply-chain commands](../../../docs/supply-chain/README.md#commands). Bind the runtime and development inventories to the lockfile and the distributed inventory to the actual build output. Keep the evidence output outside the distribution tree.
- For a dependency advisory or exception, read [audit governance](../../../docs/audit-governance.md) and check the package's resolved paths and distribution scope. Use the [Dependabot disposition rules](../../../.cursor/rules/012-dependabot-pr-gate.mdc) when reconciling an update PR.
- When changing the SBOM validators, use the [pipeline tests](../../../src/test/sbom-pipeline.test.ts). For a rejection test, start with a passing fixture, change only the invariant under test, and check the specific diagnostic.
