# Build log

## Day 1 — 2026-12-21

**Hours worked:** ~3 (estimate — adjust to actual)
**Shipped today:** Next.js + TypeScript + Tailwind scaffold; pricing
catalogue for six providers (OpenAI, Anthropic, Gemini, Mistral,
DeepSeek, open-weight models on Together) verified against official
pricing pages with PRICING_SOURCES.md; deterministic cost-engine core
(current monthly cost + cheapest responsible model downgrade by
quality tier); tests; GitHub Actions CI (lint, type-check, tests);
placeholder landing page listing the catalogue. After reviewing the
engine walkthrough I made three product calls: named the tool
**ModelMeter** (by Meterline — keeps the brand link, names the job),
approved the quality tiers as-is, and decided results must show both
the cheapest model overall and the cheapest within the user's current
provider, with tier/cost/savings difference, because switching
providers has migration cost. Engine returns both options
(`downgrade` + `sameProviderAlternative`) with tests. A same-day
compliance audit then corrected the catalogue to the current lineups
(GPT-6 series, Claude Fable 5.2, current Together open-weight models)
and tightened validation and the top-3 alternatives.
**Learned:** Pricing data is a perishable good and lineups move fast —
the first catalogue draft already had a stale OpenAI generation.
Every figure now traces to an official URL with a checked date, and
batch/cache terms differ enough per provider (background-request
discounts, selected-model batch, peak/off-peak) that assuming a flat
50% everywhere would overstate savings.
**Stuck on:** Vitest install hit a peer-dependency conflict with the
current Next/eslint set; resolved with --legacy-peer-deps, noted in
README and CI so it does not bite later. GitHub repo creation via the
connected integration returned 403, so the repo must be created
manually before the first push.
**Tomorrow:** Workload input form (multiple lines, persists across
reloads) and results page skeleton with per-line breakdown. Also
start outreach for the three customer conversations.

## Day 2 — 2026-12-22

**Hours worked:** ~2 (estimate — adjust to actual)
**Shipped today:** Workload input form with multiple lines (add/remove,
provider-grouped model select from the verified catalogue, requests/
month, average input/output tokens, task type, quality requirement,
repeated-prefix and batchable shares) with form state persisted to
localStorage so it survives reloads; results section with headline
current vs optimised monthly spend and annual savings, per-line
breakdown (current model/cost → cheapest overall option and
same-provider stay-put option with tier, monthly cost, savings and the
extra cost of staying, each with a one-sentence reason), top-3 model
comparison table per line, and an honest already-efficient note when
downgrade savings are under $50/mo. Professional light UI (white/
near-black, one teal accent, tabular numbers, no images/gradients) per
my design call after reviewing a local-only demo. Results update live
from the deterministic engine; invalid input shows an error instead of
invented numbers.
**Learned:** Hydration-safe persistence needs care in Next.js —
localStorage is client-only, so reading it in an effect caused a
setState-in-effect lint failure and a render cascade. Reading it as an
external store (useSyncExternalStore with server defaults) gives SSR
defaults, persisted lines on the client, and no mismatch.
**Stuck on:** A clean `npm install` on my laptop failed with the Day 1
peer-dependency conflict (Vitest 5 needs @types/node ^22, the project
pinned ^20; eslint 10 also clashed with eslint-config-next). Fixed
properly instead of keeping the --legacy-peer-deps workaround: aligned
@types/node to ^22 and eslint to ^9, so plain `npm install` and
`npm ci` now resolve cleanly in README and CI. GitHub integration
still cannot write to the repo (403), so uploads go through my laptop
Chrome.
**Tomorrow:** Remaining cost levers — prompt caching, batch, routing,
flat 20% committed-capacity — applied in order with no double-counting,
lever contribution chart, and engine tests for each lever. Customer
conversation outreach continues.
