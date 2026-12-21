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
