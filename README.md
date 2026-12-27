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

**Live URL:** https://modelmeter-eta.vercel.app · **Demo video:** submitted with the application form (75s narrated walkthrough)

## Status

Day 6 of a 6-day build (deadline 27 Dec 2026), deployed live at
https://modelmeter-eta.vercel.app. Shipped so far:
Next.js + TypeScript scaffold, verified pricing catalogue for six
providers, deterministic cost engine with all five savings levers
(downgrade, routing, prompt caching, batch, Meterline committed
capacity — applied in that order, each only on the remainder, so
nothing double-counts), tests, CI, multi-line workload form with
reload persistence, results showing both provider options per line
plus a lever contribution chart, and plain-English intake: describe
your workload, AI extracts structured lines, you review/edit them
(inferred values marked) before anything is calculated, lead capture
after results (email + optional company/role/spend band, with a
Meterline call offer over $1,000/mo savings and price-drop alerts
under $50/mo), transactional report email, and shareable public
report URLs with dynamic OG images, and the Day 6 documentation set
(ARCHITECTURE.md, MODEL_TIERS.md, TESTS.md, GTM.md,
UNIT_ECONOMICS.md, METRICS.md, LANDING_COPY.md, RETRO.md) — see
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
directory `.`), set the environment variables below, deploy. With no
variables set the app still runs — manual form only, AI intake
reports itself unconfigured, leads use the in-memory fallback,
share links become stateless tokens, and email reports itself
unconfigured. For a local AI-intake demo without a
key, run `LLM_MOCK=1 npm run dev` (simulated extraction, labelled
in the UI; never enable in production).

## Environment variables

None required — the calculator works with AI off. Server-side only,
never in the client bundle (see `.env.example`):

| Variable | Purpose |
|---|---|
| `LLM_API_KEY` | Plain-English intake key (server route only). Unset = AI intake disabled, manual form only |
| `LLM_BASE_URL` | OpenAI-compatible endpoint (default `https://api.openai.com/v1`) |
| `LLM_MODEL` | Extraction model (default `gpt-6-luna`, cheapest tier-1 in our catalogue) |
| `LLM_INPUT_USD_PER_MTOK` / `LLM_OUTPUT_USD_PER_MTOK` | That model's list prices, for the daily-cap math |
| `LLM_DAILY_CAP_USD` | Optional; lowers the hard $5/day cap (values above 5 clamp to 5) |
| `LLM_MOCK` | `1` = deterministic simulated extraction for local dev/review, labelled in UI |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Lead + report storage in Postgres via PostgREST (create tables with `supabase/schema.sql`). Unset = leads in-memory (local dev/review only, lost on restart) and share links become stateless tokens that resolve on any instance; the API response names the backend used |
| `RESEND_API_KEY` / `RESEND_FROM` | Transactional email with the report summary + share link. Unset = leads still save; UI says email is not configured |
| `NEXT_PUBLIC_SITE_URL` | Public origin for absolute OG/Twitter URLs on deploy |

Abuse protection on `/api/intake`: 2,000-character input cap,
10 extractions/hour/IP, and a hard $5/day spend budget reserved at
worst-case cost before each provider call; when the cap is hit the
endpoint returns 429 and the UI falls back to the manual form.
State is in-memory per server instance (documented limitation;
production would use a shared store such as Upstash/KV, plus a
$5/day hard limit on the provider key itself).

## How it works

- `src/lib/pricing.ts` — published list prices per 1M tokens for
  OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and open-weight
  models hosted on Together AI. Every figure traces to
  PRICING_SOURCES.md.
- `src/lib/cost-engine.ts` — deterministic arithmetic only. An LLM is
  used in exactly one place (turning a plain-English workload
  description into structured lines); cost calculation and
  recommendations are plain code so they can be audited and tested.
- `src/lib/intake.ts` / `intake-llm.ts` / `abuse-protection.ts` —
  intake schema validation, the server-side provider call (full
  prompt in PROMPTS.md), and rate limit + daily spend cap.
- `src/lib/types.ts` — workload lines, task types, quality tiers.
- `src/lib/leads.ts` / `reports.ts` / `storage.ts` / `email.ts` —
  lead validation, shareable public reports (128-bit unguessable
  stored ids with Supabase, or self-contained stateless tokens
  without it — an in-memory id 404s when a serverless share-link
  request lands on a different instance; payload built field-by-field
  so email/company can never appear in a shared link, numbers
  recomputed server-side on every read), and Resend email. `src/app/r/[id]/` renders the public
  report with a dynamic OG image; lead/report endpoints are
  rate-limited per IP and leads have no public read endpoint.
- `src/components/` — workload form, results, lead capture/share,
  and the calculator that wires them to the engine with browser
  persistence.

## My decisions

Stack trade-offs: Next.js for server routes + dynamic OG images in
one deployable; TypeScript because pricing/tier data is exactly the
kind of shape that silently rots without types; Together AI for the
open-weight slot, using its current serverless lineup (Kimi K3,
Kimi K3.1 Pro, GLM-5.3-Flash); deterministic engine with the LLM
only at the intake edge; zero-config degradation (in-memory
leads, stateless share tokens, email unconfigured) so a reviewer
can run everything
without keys. Full reasoning in ARCHITECTURE.md.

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
  Full architecture write-up is in ARCHITECTURE.md.

- **Lever order and assumptions (Day 3):** downgrade → routing →
  caching → batch → committed capacity last, each discounting only
  what earlier levers left, so lever savings sum exactly to total
  savings. Routing assumes 70% of chat/classification requests are
  easy enough for a tier-1 model, 40% for summarisation/RAG/code,
  0% for agentic or must-stay-frontier lines. Caching uses published
  cache-read rates (write cost excluded as amortised); batch uses
  published batch discounts (OpenAI's Batch API is a published 50%,
  re-verified 2026-12-26); where a provider publishes no cache/batch
  rate that
  traffic earns $0 from the lever. DeepSeek is priced at a
  peak/off-peak blend (~1.208x off-peak). Meterline's flat 20%
  committed discount is shown as its own line, not folded into
  optimised spend, so self-serve savings stay separate from
  Meterline-dependent savings.
- **No email wall, honest fallbacks (Day 5):** results come first;
  the lead form appears after them and adapts to the answer (call
  offer when savings are large, price-drop alerts when already
  efficient). Every backend degrades honestly with zero config —
  in-memory leads, stateless share tokens and no email are stated
  in the API/UI, never
  silently faked — while production is one env-var set away
  (Supabase + Resend). Shared reports structurally cannot contain
  lead data.
- **AI intake proposes, human disposes (Day 4):** extracted lines
  wait in a review state with inferred fields badged; costs calculate
  only after the user applies them. Every AI failure falls back to
  the manual form. Cheapest tier-1 model for extraction, hard
  $5/day cap reserved before each call.
- **Design:** professional, restrained UI — white/near-black, one teal
  accent, tabular numbers, no gradients, stock imagery or decorative
  clutter. A cost tool asking for trust should look like it can be
  audited.
