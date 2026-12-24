# AI provider model catalog policy

**Verified:** 2026-12-23 against [Google](https://ai.google.dev/gemini-api/docs/deprecations), [Anthropic](https://platform.claude.com/docs/en/about-claude/model-deprecations), [OpenAI](https://developers.openai.com/api/docs/deprecations) and [Ollama](https://ollama.com/library)

## Goals

- Recommended models and defaults (`gemini-helium`, `claude-sonnet-5-6`, `gpt-6.2-sol`) are active at the vendor.
- Users may enter any model name. A name that belongs to another provider falls back to the default for Gemini.
- A saved model that its vendor retires moves to the successor the vendor names, once and with a notice. Names on a custom endpoint and all other own entries stay as they are.

## Source of truth

- `src/services/providers/modelCatalog.ts` is the only place with model names: defaults, suggestions, connection test models, successors of retired models, and which models take a `temperature`.
- Thinking models get a thinking effort (`low`, for the report `medium`) instead of a `temperature`; Settings disables the temperature control for them.
- `modelCatalog.test.ts` fails if a retired name enters the defaults, suggestions or successors.

## Lists from the providers

- With a saved key, Settings loads the vendor's list ([Google](https://ai.google.dev/api/models), [Anthropic](https://platform.claude.com/docs/en/api/models/list), [OpenAI](https://developers.openai.com/api/reference/resources/models/methods/list), checked 2026-12-24) and offers its text models. The list stays in memory only.
- Without a key, or while a custom endpoint is not approved, no request is sent. Offline or after an error, the fixed suggestions stay.
- Exception from #577 on: OpenRouter's list is public. It is also loaded without a key while OpenRouter is selected, and only that version may be stored ([ADR 0010](adr/0010-openrouter-free-model-primacy.md)).
- `modelLists.ts` sorts out models by name, because the OpenAI list does not say what a model can do. The OpenAI `-pro` models are left out: they answer only on the Responses API.
- The catalog stays the source for defaults and successors, and `src/lib/providerPricing.ts` for prices.

## Verification cadence

Re-check vendor retirement notices and model families when bumping provider SDKs or cutting a release. Update `MODEL_CATALOG_VERIFIED_AT` and the successor list with a short note in `CHANGELOG.md`.

## Out of scope

- Automatic default bumps to newest flagship models without adapter/cost review.
