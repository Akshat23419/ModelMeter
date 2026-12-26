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
