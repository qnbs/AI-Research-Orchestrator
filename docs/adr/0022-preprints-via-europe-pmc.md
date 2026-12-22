# ADR 0022: Preprints via Europe PMC

## Status

Accepted — 2026-12-22

## Context

The app has no backend, so every literature source must answer a request made by the browser.
The arXiv API returns results without `Access-Control-Allow-Origin`, so the browser discards
them: the preprint option never worked in the hosted app. arXiv also covers little of clinical
medicine.

Europe PMC's REST search allows cross-origin requests, needs no key, and indexes preprints from
medRxiv, bioRxiv, Research Square, Preprints.org and other servers (`SRC:PPR`).

## Decision

- Preprints are retrieved from Europe PMC (`src/services/europePmcUtils.ts`); arXiv is no longer
  queried. `connect-src` allows `https://www.ebi.ac.uk` instead of `https://export.arxiv.org`.
- The search uses the topic's words in title or abstract, then keeps records that cover enough of
  them (`src/services/preprintQuery.ts`).
- A preprint is keyed and cited by DOI, carries `sourceClass: 'preprint-retrieved'` and names its
  server. Records without a DOI are dropped.
- The stored flag keeps the name `includeArxiv` and now means "include preprints", so saved
  settings, presets and history need no migration.
- Display and classification of saved arXiv records stay.

## Consequences

- Search terms taken from the topic go to EMBL-EBI when preprints are on.
- arXiv-only fields such as computer science or physics are no longer covered.
- A CORS-enabled proxy would be needed to query arXiv again, which would add a backend.
