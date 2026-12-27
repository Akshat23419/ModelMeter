# Model tiers

Every model in the catalogue carries a quality tier — **3 (frontier),
2 (mid), 1 (small)** — and a recommendation is only ever made to a
model whose tier meets the task's quality floor. Tiers are a
deliberately coarse, conservative proxy: they exist to stop the tool
recommending a small model for work it cannot do, not to rank models
within a tier. Within a tier, the cheapest responsible model wins on
price, and the results page shows the top three so the user can
judge.

## Task quality floors (approved 2026-12-21)

| Task | Minimum tier | Reasoning |
|---|---|---|
| Classification | 1 | Short, bounded outputs; small models are built for this |
| Summarisation | 1 | Comprehension-bound, low reasoning depth |
| Chat | 2 | Open-ended quality is user-visible |
| Code | 2 | Errors are expensive; mid-tier is the responsible floor |
| RAG | 2 | Grounding failures are silent and costly |
| Agentic | 3 | Multi-step tool use compounds errors; frontier only |

Two user overrides sit on top: **"must stay frontier"** forces tier 3
whatever the task, and **"cheapest that works"** drops the floor one
tier (never below 1) for users who have validated quality themselves.

## Tier assignments

The catalogue holds 20 models across 6 providers. Assignments
follow each provider's own lineup positioning
(flagship / mid / small) as published on their pricing pages —
sources and prices in PRICING_SOURCES.md, checked 2026-12-21 and
re-verified 2026-12-26. Where
a provider's lineup has no model at a tier, none is invented:
DeepSeek's API has two models, so it has no tier-3 entry, and
Mistral's current lineup tops out at tier 2 in this catalogue.

| Provider | Tier 3 | Tier 2 | Tier 1 |
|---|---|---|---|
| OpenAI | GPT-6.3 Astra, GPT-6.2 Sol | GPT-6.1 Terra | GPT-6 Luna |
| Anthropic | Claude Fable 5.2, Claude Opus 5.5 | Claude Sonnet 5.5 | Claude Haiku 5.5 |
| Google | Gemini 4 Carbon | Gemini 4 Hydrogen, Gemini 3.8 Flash | Gemini 3.5 Flash-Lite |
| Mistral | — | Mistral Large 4 | Mistral Small 4, Ministral 3 (3B) |
| DeepSeek | — | DeepSeek V4 Pro | DeepSeek V4.1 Flash |
| Together (open-weight) | Kimi K3 (Together) | Kimi K3.1 Pro (Together) | GLM-5.3-Flash (Together) |

## Sources by tier group

Placements follow each provider's own published lineup positioning
(flagship / mid / small) on its official pricing/docs pages — the
same pages prices were checked against on 2026-12-21 and
re-verified on 2026-12-26 (full detail in PRICING_SOURCES.md). No
third-party benchmark is claimed as the basis for a tier; where a
provider positions a model as its flagship, mid-tier or smallest
offering, the tier follows that positioning, conservatively.

- **Tier 3 (frontier):** OpenAI GPT-6.3 Astra / GPT-6.2 Sol —
  https://developers.openai.com/api/docs/pricing ; Anthropic Claude
  Fable 5.2 / Claude Opus 5.5 —
  https://platform.claude.com/docs/en/about-claude/pricing ; Google
  Gemini 4 Carbon — https://ai.google.dev/gemini-api/docs/pricing ;
  Together Kimi K3 — https://www.together.ai/pricing
- **Tier 2 (mid):** OpenAI GPT-6.1 Terra —
  https://developers.openai.com/api/docs/pricing ; Anthropic Claude
  Sonnet 5.5 — https://platform.claude.com/docs/en/about-claude/pricing ;
  Google Gemini 4 Hydrogen / Gemini 3.8 Flash —
  https://ai.google.dev/gemini-api/docs/pricing ; Mistral Large 4 —
  https://docs.mistral.ai/inference/pricing ; DeepSeek V4 Pro —
  https://api-docs.deepseek.com/quick_start/pricing/ ; Together
  Kimi K3.1 Pro — https://www.together.ai/pricing
- **Tier 1 (small):** OpenAI GPT-6 Luna —
  https://developers.openai.com/api/docs/pricing ; Anthropic Claude
  Haiku 5.5 — https://platform.claude.com/docs/en/about-claude/pricing ;
  Google Gemini 3.5 Flash-Lite —
  https://ai.google.dev/gemini-api/docs/pricing ; Mistral Small 4 /
  Ministral 3 (3B) — https://docs.mistral.ai/inference/pricing ;
  DeepSeek V4.1 Flash —
  https://api-docs.deepseek.com/quick_start/pricing/ ; Together
  GLM-5.3-Flash — https://www.together.ai/pricing

## Judgment notes (borderline placements)

- **Mistral Large 4 at tier 2, not tier 3:** it is Mistral's
  flagship, but priced and positioned well below the other
  providers' frontier models; calling it frontier would let agentic
  workloads "downgrade" to it on a label rather than evidence, so
  Mistral has no tier-3 entry here.
- **DeepSeek V4 Pro at tier 2, with no DeepSeek tier 3:** DeepSeek's
  API lineup is two models (V4 Pro and V4.1 Flash); inventing a
  frontier tier for a two-model lineup would overstate what the
  provider itself positions, so V4 Pro is mid and agentic floors
  exclude DeepSeek entirely.
- **Gemini 3.8 Flash at tier 2:** Flash models are Google's
  speed/price line, but this one is priced and positioned above
  Flash-Lite and below the Gemini 4 flagships; tier 1 would
  understate it for chat/code/RAG, tier 3 would overstate it for
  agentic work.
- **Kimi K3 (Together) at tier 3:** the open-weight slot needed a
  frontier option and K3 is the top of Together's current
  serverless lineup by positioning and price ($3/$15); this is the
  placement I am least certain of, which is why results always show
  alternatives and tell users to validate on their own evals.

## Honesty notes

- A tier is not a benchmark claim. Two tier-2 models are not
  interchangeable for every workload, which is why results show
  alternatives and why the copy tells users to validate on their own
  evals before switching.
- The floors err on the expensive side. If anything, ModelMeter
  understates achievable savings rather than recommending a
  downgrade that breaks a product.
- Routing (sending the easy share of requests to a tier-1 model)
  assumes 70% of chat/classification traffic is easy, 40% for
  summarisation/RAG/code, and 0% for agentic or must-stay-frontier
  lines. These shares are assumptions, stated in the UI, not
  measurements.
