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
- Exception: OpenRouter's [list](https://openrouter.ai/api/v1/models) is public. It is also loaded without a key while OpenRouter is selected, and only that version may be stored ([ADR 0010](adr/0010-openrouter-free-model-primacy.md)).
- The live list of OpenRouter decides price, JSON output, temperature and thinking levels of its models. The default stays one fixed free model with JSON output; `openrouter/free` answers with a random model and is only used if the user picks it.
- `modelLists.ts` sorts out models by name, because the OpenAI list does not say what a model can do. The OpenAI `-pro` models are left out: they answer only on the Responses API.
- The catalog stays the source for defaults and successors, and `src/lib/providerPricing.ts` for prices.

## Verification cadence

`pnpm run check:docs-drift` warns in CI when the last check is older than 60 days. It does not fail.

Re-check vendor retirement notices and model families when bumping provider SDKs or cutting a release. Update `MODEL_CATALOG_VERIFIED_AT` and the successor list with a short note in `CHANGELOG.md`.

## Owner live-call checklist (manual verification)

Real provider calls require live credentials and are **not tested** in CI until the maintainer runs them:

| Provider   | Call to verify                                                                                            | Status     |
| ---------- | --------------------------------------------------------------------------------------------------------- | ---------- |
| Gemini     | Settings → Test connection (`gemini-3.5-flash-lite`), load model list, run 1 research + 1 chat turn       | Not tested |
| OpenAI     | Settings → Test connection (`gpt-6-luna`), load model list, run 1 research with `gpt-6.2-sol` + 1 chat    | Not tested |
| Anthropic  | Settings → Test connection (`claude-haiku-5-5`), load model list, run 1 research with `claude-sonnet-5-6` | Not tested |
| OpenRouter | Sign in with OpenRouter (PKCE), Test connection & limits, pick free JSON model, run 1 research + export   | Not tested |
| Ollama     | Loopback health probe, `/api/show` context budget detection, run 1 local research                         | Not tested |

## Out of scope

- Automatic default bumps to newest flagship models without adapter/cost review.
