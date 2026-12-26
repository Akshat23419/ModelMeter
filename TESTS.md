# Tests

59 tests (Vitest), run in CI on every push to `main` alongside lint
and type-check. The suite is weighted toward the cost engine,
because a wrong savings number is the one failure this product
cannot afford.

## Cost engine (`src/lib/cost-engine.test.ts`)

- Prices input and output tokens at list rates; zero-volume lines
  cost zero and invent no downgrade.
- Quality floors: frontier is kept when the user insists;
  "cheapest that works" drops one tier, floored at 1.
- Recommendations meet the quality bar; no savings are invented when
  the user is already on the cheapest responsible model.
- Both provider options are presented with the difference; the
  stay-put option is omitted when the overall pick is already
  same-provider, or when no same-provider model is responsible and
  cheaper.
- Out-of-range shares are rejected, never silently clamped; unknown
  models, NaN and negative volumes are rejected.
- **No double-counting:** savings never exceed the current bill, and
  lever savings sum exactly to total savings.
- Lever stack in order (downgrade → routing → caching → batch →
  committed capacity) with real published rates: OpenAI batch is
  the published 50% Batch API rate (re-verified 2026-12-26;
  background requests are a separate, smaller discount); routing
  assumes no easy
  share for agentic work; committed capacity is 20% of the
  remainder, kept separate from self-serve savings.
- DeepSeek is priced at the peak/off-peak blend, not pure off-peak.
- Already-efficient lines invent no self-serve savings.
- **Invariant sweep:** 720 combinations (20 models × 6 tasks × 3
  quality requirements × 2 share extremes), asserting savings
  bounds and lever-sum identity for every one.
- Alternatives are the top three models meeting the quality bar;
  a zero-volume line earns $0 from every lever, with honest
  detail text.

## LLM intake (`src/lib/intake.test.ts`)

- Valid extractions are accepted with inferred-field marking kept;
  JSON in a code fence is tolerated.
- Malformed JSON, non-catalogue models, unknown task/quality enums,
  out-of-range and non-numeric values, empty lines, missing labels
  and bogus inferred fields are all rejected; inferred fields are
  deduplicated.
- Mock extractor (`LLM_MOCK=1`) extracts stated values and marks the
  rest inferred, through the same validation path.
- Abuse protection: per-IP hourly rate limit; hard daily cap —
  reservations can never exceed $5; settling refunds the unused
  part of a reservation; worst-case call estimate stays tiny at
  tier-1 prices.

## Leads and shareable reports (`src/lib/share.test.ts`)

- Minimal leads accepted, email normalised; optional
  company/role/spend-band/intent/report-id accepted; bad emails,
  bands, intents and report ids rejected; unknown fields dropped,
  not stored.
- Report ids are unguessable, unique and URL-safe.
- Numbers are recomputed server-side; client-sent totals are
  ignored.
- **Lead data never appears in the public payload**, even if sent;
  lead keys are stripped recursively.
- Invalid workloads are rejected; storage reports its backend
  honestly when Supabase is not configured (leads in-memory,
  reports as stateless tokens); reports and leads save and read
  back separately; unknown ids return null.
- Stateless share tokens round-trip after the in-memory store is
  wiped (the serverless different-instance case), carry no lead
  data, and tampered/malformed/oversized tokens are rejected.

## Running

```bash
npm test              # full suite
npm run lint && npm run typecheck && npm run build
```


## Intake provider retry (`src/lib/intake-llm.test.ts`, 8 tests)

Mocked-fetch tests: first-attempt request shape (low reasoning effort, JSON mode, 30s timeout), retry with both stripped on a Gemini-style 400, retry on timeout and on empty content, giving up after exactly two attempts with secret-free status logging, and three $5/day cap reservation/settlement cases (both attempts reserved up front, first-attempt success refunds the retry reservation, retry success charges failed-attempt worst case plus actual usage).
