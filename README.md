# ModelMeter

**ModelMeter by Meterline** — a free web app that shows a team what
their LLM workload costs today and what they could save by downgrading
models, using prompt caching, batch pricing, and routing easy requests
to small models.
**Who it's for:** engineers and founders paying LLM API bills who picked
a model at launch and never revisited the choice.

I'm Akshat Sharma, building this over six days (21–27 Dec 2026) as a
take-home project. I chose the name **ModelMeter** over alternatives
such as BillTrim and TokenTally: it keeps the Meterline brand connection
("Meter" echoes the parent company that sells committed-use capacity)
while naming the job the tool does — metering model spend. It also
reads clearly in a tweet, a Hacker News title, and a share preview.

**Live URL:** _to be added on deploy (Day 5)_ · **Demo video:** _Day 6_

## Status

Day 3 of a 6-day build (deadline 27 Dec 2026). Shipped so far:
Next.js + TypeScript scaffold, verified pricing catalogue for six
providers, deterministic cost engine with all five savings levers
(downgrade, routing, prompt caching, batch, Meterline committed
capacity — applied in that order, each only on the remainder, so
nothing double-counts), tests, CI, multi-line workload form with
reload persistence, and results showing both provider options per
line plus a lever contribution chart. The plain-English intake, lead
capture and shareable reports land over the next three days — see
BUILD_LOG.md.

## Quick start

```bash
npm install
npm run dev                      # http://localhost:3000
npm test                         # Vitest unit tests for the cost engine
npm run lint && npm run typecheck
npm run build
```

Deploy: import the repo into Vercel (framework preset Next.js, root
directory `.`), set the environment variables below, deploy. No
secrets are needed for the Day 3 build.

## Environment variables

None required yet. Planned (Day 4–5), server-side only, never in the
client bundle:

| Variable | Purpose |
|---|---|
| `LLM_API_KEY` | Plain-English workload intake (server route only) |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Lead + report storage |
| `RESEND_API_KEY` | Transactional email with the report link |

## How it works

- `src/lib/pricing.ts` — published list prices per 1M tokens for
  OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and open-weight
  models hosted on Together AI. Every figure traces to
  PRICING_SOURCES.md.
- `src/lib/cost-engine.ts` — deterministic arithmetic only. An LLM is
  used in exactly one place (turning a plain-English workload
  description into structured lines, Day 4); cost calculation and
  recommendations are plain code so they can be audited and tested.
- `src/lib/types.ts` — workload lines, task types, quality tiers.
- `src/components/` — workload form, results, and the calculator that
  wires them to the engine with browser persistence.

## My decisions

(Five trade-offs with reasoning land here on Day 6, per the brief.
Early ones: Next.js for server routes + dynamic OG images in one
deployable; TypeScript because pricing/tier data is exactly the kind
of shape that silently rots without types; Together AI for the
open-weight slot, using its current serverless lineup (Kimi K3,
Kimi K3.1 Pro, GLM-5.3-Flash).)

Product calls I made on 2026-12-21 after reviewing the cost-engine
walkthrough, and have reviewed daily since:

- **Name: ModelMeter** (by Meterline), chosen over BillTrim,
  TokenTally and similar — it keeps the Meterline brand connection
  while naming the job: metering model spend.
- **Quality tiers approved as-is:** classification/summarisation may
  downgrade to tier 1, chat/code/RAG need tier 2, agentic needs
  tier 3; "must stay frontier" forces tier 3 and "cheapest that
  works" drops one tier (floor 1).
- **Show both provider options, let the user choose:** results
  present (a) the cheapest responsible model overall, which may mean
  switching provider, and (b) the cheapest responsible model within
  the user's current provider, with the difference shown — quality
  tier (accuracy proxy), monthly cost, and the savings given up by
  staying. Switching providers has a real migration cost (new API
  keys, SDK and prompt re-validation, new billing and rate limits),
  so recommending only the cross-provider winner would overstate
  achievable savings for teams that cannot or will not migrate.
  Implemented in the engine as `downgrade` +
  `sameProviderAlternative` (with explicit extra-cost / savings-
  shortfall fields); the results UI presents both from Day 2.
  Full architecture write-up lands in ARCHITECTURE.md on Day 6.

- **Lever order and assumptions (Day 3):** downgrade → routing →
  caching → batch → committed capacity last, each discounting only
  what earlier levers left, so lever savings sum exactly to total
  savings. Routing assumes 70% of chat/classification requests are
  easy enough for a tier-1 model, 40% for summarisation/RAG/code,
  0% for agentic or must-stay-frontier lines. Caching uses published
  cache-read rates (write cost excluded as amortised); batch uses
  published batch discounts (OpenAI 40% background rate, not an
  assumed 50%); where a provider publishes no cache/batch rate that
  traffic earns $0 from the lever. DeepSeek is priced at a
  peak/off-peak blend (~1.208x off-peak). Meterline's flat 20%
  committed discount is shown as its own line, not folded into
  optimised spend, so self-serve savings stay separate from
  Meterline-dependent savings.
- **Design:** professional, restrained UI — white/near-black, one teal
  accent, tabular numbers, no gradients, stock imagery or decorative
  clutter. A cost tool asking for trust should look like it can be
  audited.
