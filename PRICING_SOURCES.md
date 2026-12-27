# Pricing sources

Every price in the engine (`src/lib/pricing.ts`), USD per 1M tokens,
standard (interactive) tier, short-context rate where a provider tiers
by prompt length. Format per model: input / output / cache read /
cache write, then the official URL and checked date. Where a
provider publishes no separate cache-write rate, that is stated
explicitly per model below — no cache-write price is assumed.

## OpenAI

- GPT-6.3 Astra: input $8.00 / output $40.00 / cache read $0.40 /
  cache write (30m) $10.00 per 1M tokens — Batch API 50% off
  (24-hour window; background requests separately 30% off for 2-hour
  / 40% off for 8-hour completion); long-context $16 / $60 —
  https://developers.openai.com/api/docs/pricing — checked 2026-12-21, re-verified 2026-12-26
- GPT-6.2 Sol: input $2.00 / output $10.00 / cache read $0.10 /
  cache write (30m) $2.50 per 1M tokens — Batch API 50% off (background 30–40% off);
  long-context $4 / $15 —
  https://developers.openai.com/api/docs/pricing — checked 2026-12-21, re-verified 2026-12-26
- GPT-6.1 Terra: input $1.00 / output $5.00 / cache read $0.05 /
  cache write (30m) $1.25 per 1M tokens — Batch API 50% off (background 30–40% off);
  long-context $2 / $7.50 —
  https://developers.openai.com/api/docs/pricing — checked 2026-12-21, re-verified 2026-12-26
- GPT-6 Luna: input $0.10 / output $0.50 / cache read $0.01 /
  cache write (30m) $0.125 per 1M tokens — Batch API 50% off (background 30–40% off);
  long-context $0.20 / $0.75 —
  https://developers.openai.com/api/docs/pricing — checked 2026-12-21, re-verified 2026-12-26

## Anthropic

- Claude Fable 5.2: input $8.00 / output $40.00 / cache read $0.20 /
  cache write (5m) $10.00 per 1M tokens — batch 50% off —
  https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-21, re-verified 2026-12-26
- Claude Opus 5.5: input $4.00 / output $20.00 / cache read $0.20 /
  cache write (5m) $5.00 per 1M tokens — batch 50% off —
  https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-21, re-verified 2026-12-26
- Claude Sonnet 5.5: input $2.00 / output $10.00 / cache read $0.10 /
  cache write (5m) $2.50 per 1M tokens — batch 50% off —
  https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-21, re-verified 2026-12-26
- Claude Haiku 5.5: input $0.10 / output $0.50 / cache read $0.01 /
  cache write (5m) $0.125 per 1M tokens (prompts up to 100K tokens;
  longer prompts bill 5x) — batch 50% off —
  https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-21, re-verified 2026-12-26

1-hour cache writes are 2x input on Anthropic models (5-minute writes
are 1.25x and are the rate stored in the engine).

## Google (Gemini)

- Gemini 4 Carbon: input $4.00 / output $20.00 / cached input $0.20
  per 1M tokens (implicit caching only; no separate cache-write rate published) — batch 50% off —
  https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-21, re-verified 2026-12-26
- Gemini 4 Hydrogen: input $1.50 / output $7.50 / cached input $0.075
  per 1M tokens (implicit only; no separate cache-write rate published) — batch 50% off —
  https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-21, re-verified 2026-12-26
- Gemini 3.8 Flash: input $0.75 / output $3.75 / cached input $0.075
  per 1M tokens — batch 50% off. Introductory rate through
  2026-12-31; doubles to $1.50 / $7.50 (cache $0.15) on 2027-01-01.
  No separate cache-write rate published. Cache storage $0.50 per 1M tokens per hour, not yet modelled —
  https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-21, re-verified 2026-12-26
- Gemini 3.5 Flash-Lite: input $0.30 / output $2.50 / cached input
  $0.03 per 1M tokens — batch 50% off. No separate cache-write rate published. Cache storage $1.00 per 1M
  tokens per hour, not yet modelled —
  https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-21, re-verified 2026-12-26

## Mistral

- Mistral Large 4: input $0.70 / output $2.10 / cached input $0.07
  per 1M tokens, no separate cache-write rate published — batch 50% off —
  https://docs.mistral.ai/inference/pricing — checked 2026-12-21, re-verified 2026-12-26
- Mistral Small 4: input $0.15 / output $0.60 per 1M tokens, no
  cached-input rate and no cache-write rate listed on the official pricing page — batch 50%
  off — https://docs.mistral.ai/inference/pricing — checked 2026-12-21, re-verified 2026-12-26
- Ministral 3 (3B): input $0.10 / output $0.10 per 1M tokens, no
  cached-input rate and no cache-write rate listed — batch 50% off —
  https://docs.mistral.ai/inference/pricing — checked 2026-12-21, re-verified 2026-12-26

## DeepSeek

DeepSeek's current API lineup is two models (so flagship/small, no
mid-tier exists to list) with peak/off-peak pricing: peak is Mon–Fri
01:00–04:00 and 06:00–10:00 UTC excluding Chinese public holidays,
exactly 2x off-peak. Off-peak rates are stored in the engine, which
prices DeepSeek at a blended 1.208x off-peak (peak is 35 of 168
weekly hours; 1 + 35/168 ≈ 1.208, assuming traffic spread evenly
across the week) so savings are neither overstated by pure off-peak
pricing nor understated by pure peak. No batch discount published.

- DeepSeek V4 Pro: input (cache miss) $0.66 / output $1.98 / cache
  hit $0.022 per 1M tokens, off-peak, no separate cache-write rate published —
  https://api-docs.deepseek.com/quick_start/pricing/ — checked 2026-12-21, re-verified 2026-12-26
- DeepSeek V4.1 Flash: input (cache miss) $0.15 / output $0.60 /
  cache hit $0.003 per 1M tokens, off-peak, no separate cache-write rate published —
  https://api-docs.deepseek.com/quick_start/pricing/ — checked 2026-12-21, re-verified 2026-12-26

## Together AI (open-weight)

- Kimi K3: input $3.00 / output $15.00 / cached input $0.30 per 1M
  tokens, no separate cache-write rate published — https://www.together.ai/pricing — checked 2026-12-21, re-verified 2026-12-26
- Kimi K3.1 Pro: input $2.00 / output $10.00 / cached input $0.20
  per 1M tokens, no separate cache-write rate published — https://www.together.ai/pricing — checked 2026-12-21, re-verified 2026-12-26
- GLM-5.3-Flash: input $0.15 / output $0.50 / cached input $0.03 per
  1M tokens, no separate cache-write rate published — https://www.together.ai/pricing — checked 2026-12-21, re-verified 2026-12-26

Together's batch discount applies only to selected listed models
(currently two audio models, per
https://docs.together.ai/docs/inference/batch/overview — re-verified
2026-12-26), so no batch discount is assumed for these three in the
engine.
