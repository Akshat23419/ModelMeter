# Tests

59 tests (Vitest), run in CI on every push to `main` alongside lint
and type-check. The suite is weighted toward the cost engine,
because a wrong savings number is the one failure this product
cannot afford. Every test is listed by name below, grouped by file
(24 + 13 + 14 + 8 = 59). Brief minimums: at least 5 cost-engine
tests including one proving levers are not double-counted
("lever savings sum exactly to total savings (no double-counting)"),
and at least 2 LLM-output validation tests (the intake file).

## Cost engine (`src/lib/cost-engine.test.ts`, 24 tests)

- prices input and output tokens at list rates
- is zero for a zero-volume line
- keeps frontier when the user insists, whatever the task
- drops one tier for cheapest-that-works, floored at 1
- recommends a cheaper model that still meets the quality bar
- does not invent savings when already on the cheapest responsible model
- presents both switch-provider and stay-put options with the difference
- omits the stay-put option when the overall pick is already same-provider
- omits the stay-put option when no same-provider model is responsible and cheaper
- rejects out-of-range shares instead of silently clamping
- never reports savings larger than the current bill (no double-counting)
- rejects unknown models, NaN and negative volumes
- zero-volume line costs nothing and invents no downgrade
- alternatives are the top three meeting the quality bar
- applies downgrade, routing and caching in order with real rates
- batch uses the recommended model's real discount on the remainder
- OpenAI batch is the published 50% Batch API rate
- routing assumes no easy share for agentic work
- committed capacity is 20% of the remainder, kept separate
- lever savings sum exactly to total savings (no double-counting)
- DeepSeek is priced at the peak/off-peak blend, not pure off-peak
- already-efficient line invents no self-serve savings
- invariants hold for every model, task, quality and share extreme
- zero-volume line: every lever is $0 with honest detail text

## LLM intake validation and abuse protection (`src/lib/intake.test.ts`, 13 tests)

- accepts a valid extraction and keeps inferred marking
- parses JSON content, tolerating a code fence
- rejects malformed JSON
- rejects a model that is not in the catalogue
- rejects unknown task/quality enums
- rejects out-of-range and non-numeric values
- rejects empty lines, missing labels and bogus inferred fields
- deduplicates inferred fields
- extracts stated values and marks the rest inferred
- rate-limits per IP after the hourly allowance
- hard daily cap: reservations can never exceed $5
- settling refunds the unused part of a reservation
- worst-case call estimate stays tiny at Luna prices

## Leads and shareable reports (`src/lib/share.test.ts`, 14 tests)

- accepts a minimal lead and normalises the email
- accepts optional company/role/spend band/intent/report id
- rejects bad emails, bands, intents and report ids
- drops unknown fields instead of storing them
- creates unguessable, unique, URL-safe ids
- recomputes numbers server-side and ignores client-sent totals
- never puts lead data in the public payload, even if sent
- stripLeadFields removes lead keys recursively
- rejects invalid workloads
- reports the memory backend when Supabase is not configured
- saves and reads back a report; unknown ids return null
- stateless tokens round-trip with no lead data and real math
- rejects tampered or malformed stateless tokens
- saves leads separately from reports

## Intake provider retry (`src/lib/intake-llm.test.ts`, 8 tests)

- first attempt sends reasoning_effort low + JSON mode, 30s timeout
- retries once without both params after a Gemini-shaped 400
- retries once after a timeout
- retries once after an empty-content response
- gives up after exactly two attempts, logging both statuses
- reserves both attempts up front; cap still hard
- single-attempt success settles to actual only (no double count)
- retry success keeps failed attempt at worst case + actual

## Running

```bash
npm install
npm test              # full suite (59 tests)
npm run lint && npm run typecheck && npm run build
```

CI (`.github/workflows/ci.yml`) runs lint, type-check and tests on
every push to `main`.
