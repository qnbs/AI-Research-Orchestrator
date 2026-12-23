# Product

One page for people and agents who decide what belongs in the app. Details live in the linked documents.

## For whom

Researchers, clinicians and students who need a first, checkable overview of biomedical literature. They work alone, often without an API key, on a laptop or a phone, in English or German.

## What it does

A topic becomes searches in PubMed and, if chosen, in preprints. The results are ranked and summarized with numbered sources. Reports, library and settings stay in the browser. Everything also works without AI, in a simpler form ([ADR 0009](adr/0009-non-ai-programmatic-research-engine.md)).

## What it must never do

1. **Invent or blur sources.** Every citation points to an article the search really found, under its real identifier type.
2. **Hide how a result came about.** Searches, number of results, failures, model and mode are visible. A partial run is never called complete ([ADR 0021](adr/0021-partial-report-completion-state.md)).
3. **Pass off examples or templates as findings.** Demo data and text made without AI are labeled.
4. **Send data without the user's choice.** There is no server of our own and no tracking. Which data goes where is listed in the [threat model](../SECURITY.md#threat-model-client-side-pwa).
5. **Spend money or change provider silently.**
6. **Lose saved research.** Updates, recovery and imports keep it.
7. **Give medical advice.** The app helps to find and read literature; the judgment stays with the reader.
8. **End in a dead end.** Without key or network the app says what still works.

What the interface may claim is listed per screen in the [product truth matrix](product-truth-matrix.md).

## Not planned

Accounts, cloud sync, a server, and shared editing.
