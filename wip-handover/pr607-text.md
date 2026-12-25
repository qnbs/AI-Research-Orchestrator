# Summary

Privacy rules, a cost limit and honest cost figures for OpenRouter. Builds on #606.

- **Privacy.** Only providers that do not collect prompts, unless the user allows it after a clear warning. A second switch asks for providers without any storage. If no provider is left, the app says so and offers the choice; it does not loosen a rule by itself. An imported settings file cannot loosen them either.
- **Cost limit per run** in USD. The price is loaded before the first request. Before each step the app estimates the cost, and stops with its own message if the limit would be passed. Each request also carries [`provider.max_price`](https://openrouter.ai/docs/guides/routing/provider-selection#max-price) (USD per million tokens, checked 2026-12-24), so OpenRouter refuses a dearer endpoint; a model chosen as free is capped at 0. If no current price is known, the app says so before the first request, because then only the money already spent counts.
- **Account panel:** tests the key, and shows the credit left and today's free requests. This uses up no request to a model.
- **Who answered.** The report names the provider, the models from the responses, the privacy rule and the reported cost.
- Prices come from the live list instead of a fixed table.
- **Robust details.** A failed run still records who answered and what it cost. A limit that is being typed survives a change from another tab. Damaged origin details in an imported file no longer break a report, and an unknown provider is named by its id.

**Named side effects:** new optional fields in the stored settings (`ai.openRouter`) and reports (`answeredBy`, `costUsd`, `openRouterPrivacy`). Old data stays valid; no database migration.

- **ESLint cache by content** (`package.json`): the local lint cache now survives a branch switch. The rules and the zero-warning gate are unchanged.

Closes #578. Part of #571.

## Test plan

- 203 tests in the 18 affected files pass locally; the full suite runs in CI. The tests for the later findings failed on the old code first (19 red).
- New tests for the rules, price cap, import, estimate and limit, account answers, cost from single and streamed answers, and the origin line.
- **Not tested:** a call with a real key, and the real wording of OpenRouter's privacy error.

## Checklist

- [x] `CHANGELOG.md` updated
- [ ] Dual merge gate (`docs/pr-merge-gate.md`): all required CI checks are green on this head
- [ ] Dual merge gate: real latest-head CodeRabbit review (`APPROVED`/`COMMENTED`) **or** `011` **(b)**/**(c)** stand-in **or** documented rate-limit / no-review clause **(d)**
- [ ] `@deepsourcebot review` posted (first line exact) after open / every fix push
- [ ] Arrival wait complete — no in-scope bot still “Reviewing” on this head
- [ ] GraphQL threads resolved **and** body-only / outside-diff / human review-body findings disposed (`fixed` / `replied` / `deferred` with rationale)
- [ ] No active human `CHANGES_REQUESTED` on this head

## Theme visual QA (`NOW-P1-THEME-QA`)

- [x] N/A for tokens: one notice built from existing tokens.
