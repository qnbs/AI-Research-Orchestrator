# ADR 0010: First-Class OpenRouter Provider with Free-Model Primacy

## Status

Accepted — 2026-12-24

> Proposed 2026-07-21, deferred 2026-09-02, accepted by the owner with epic #571. Implementation: #575 to #581. Supersedes ADR 0008 §3 for OpenRouter only.

## Context

OpenRouter was a second-class path: users had to select the `openai` provider and type `https://openrouter.ai/api/v1` as a custom base URL. Its free models, its rate limits, its privacy routing and the model that really answered stayed invisible.

A complete literature run at zero cost, with one key and without a local model, is now an explicit product goal. The CSP already permits `https://openrouter.ai`.

### Vendor facts (checked 2026-12-24)

| Fact                                                                                                                                         | Source                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Free models (`:free`) allow 20 requests per minute and 50 per day, or 1000 per day after 10 purchased credits                                | [Limits](https://openrouter.ai/docs/api-reference/limits)                                  |
| `GET /api/v1/key` returns spend, key limit and `free_model_daily_requests`                                                                   | [Limits](https://openrouter.ai/docs/api-reference/limits)                                  |
| A negative account balance can cause `402` for free models too                                                                               | [Limits](https://openrouter.ai/docs/api-reference/limits)                                  |
| `402` credit, `403` permission, guardrail or budget, `429` rate limit, `502` provider down, `503` no provider meets the routing requirements | [Errors](https://openrouter.ai/docs/api-reference/errors)                                  |
| Errors can arrive inside a `200` response, also in the middle of a stream                                                                    | [Errors](https://openrouter.ai/docs/api-reference/errors)                                  |
| A free-model `429` has no `Retry-After`, but `X-RateLimit-Reset` in milliseconds since the epoch                                             | [Errors](https://openrouter.ai/docs/api-reference/errors)                                  |
| `provider.data_collection` defaults to `allow`; `zdr`, `require_parameters` and `max_price` restrict routing per request                     | [Provider routing](https://openrouter.ai/docs/guides/routing/provider-selection)           |
| `zdr: true` still admits "Safety Retention" endpoints unless the account is set to "ZDR only"                                                | [Zero data retention](https://openrouter.ai/docs/guides/features/zdr)                      |
| `openrouter/free` picks a free model at random                                                                                               | [Free Models Router](https://openrouter.ai/docs/guides/routing/routers/free-models-router) |
| Every response reports `usage.cost`                                                                                                          | [Usage accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting)    |
| Sign-in uses OAuth with PKCE (`S256`) and returns `state`                                                                                    | [OAuth PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth)                        |
| An `HTTP-Referer` header creates a public app entry unless visibility is `hidden`                                                            | [App attribution](https://openrouter.ai/docs/app-attribution)                              |

## Decision

1. **Own provider id.** `'openrouter'` joins `AIProviderId`, with its own encrypted key slot and the fixed address `https://openrouter.ai/api/v1`. The `openai` provider stays unchanged.
2. **Own adapter** `src/services/providers/openrouter.ts`, loaded on demand by `factory.ts`, with streaming, abort, JSON output, chat and a connection test. It sends no attribution headers, so using the app creates no public entry at OpenRouter.
3. **Never a silent switch.** The app never changes to a paid model, another model or another provider by itself.
   - A request for a free model carries `max_price` 0 for prompt and completion, so OpenRouter refuses it rather than charging for it.
   - The app sends no fallback `models` list.
   - `openrouter/free` is offered but never preselected, because it picks the model at random.
   - If a chosen model disappears, the app says so and shows alternatives.
4. **Default model:** one fixed free model that is listed live and supports JSON output. On 2026-12-24 this is `z-ai/glm-5.3:free`: 1,048,576 tokens of context, `response_format` and `structured_outputs`, and the only general free text model in the public [ZDR endpoint list](https://openrouter.ai/api/v1/endpoints/zdr). Free line-ups change, so `docs/model-catalog-policy.md` applies.
5. **Privacy by default.** Every request sends `data_collection: "deny"`. A switch adds `zdr: true`. JSON requests add `require_parameters: true`. Only the user can loosen this. If no provider is left, the app says so and offers the choice; it never retries with weaker settings.
6. **Live catalog.** The model list is loaded from `/api/v1/models`, free models first. The list is public, so it is also loaded without a key, but only while OpenRouter is selected. Only a list loaded without a key may be stored; one loaded with a key stays in memory and belongs to that key. `docs/model-catalog-policy.md` records this exception.
7. **Errors stay distinguishable:** key, credit or budget, rate limit, model gone, provider disturbed, and no provider left after the privacy filter.
8. **Limits.** The app waits as `Retry-After` asks, or until `X-RateLimit-Reset` where that is the only hint, as with free models. A limit that resets much later counts as a daily limit and is reported at once. After repeated `429` answers OpenRouter pauses for five minutes. For this, `lib/circuitBreaker.ts` learns to store the start of the pause, so that it survives a restart, and the pause can be lifted by hand.
9. **Costs.** Estimate before the start, actual `usage.cost` afterwards, an optional limit per run, and the key's limits from `/api/v1/key`.
10. **Provenance.** Reports and all exports record the provider, the model named in the response and the privacy setting. If a limit ends a run, finished parts are kept and marked as incomplete (ADR 0021). Gaps are never filled with invented content.
11. **No automatic migration.** Users of `openai` with the OpenRouter address see a hint. Nothing changes by itself.

## Consequences

- A free OpenRouter key is enough for a complete run: queries, ranking, report and chat.
- OpenRouter becomes a data recipient only for users who select it. Prompts go to OpenRouter and on to the provider it selects.
- `data_collection: "deny"` removes some free models. This is intended and shown to the user.
- OpenRouter advises against keeping keys in browser storage. This app has no backend, so ADR 0003 applies: the key is encrypted with a non-extractable key. This does not protect against script running in the app's own origin. A key with a credit limit reduces the possible damage.
- The other providers are unaffected.
- Real calls need the owner's key. Until then they count as not tested.

## Deferred work

- Rotation of several keys and fallback chains over several models or providers.
