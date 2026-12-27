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

## Screenshots

![ModelMeter home — workload input](public/screenshots/01-desktop-home.png)

![Results — headline spend and savings](public/screenshots/03-desktop-results.png)

![Per-line model comparison, both provider options](public/screenshots/04-desktop-comparison.png)

![Share link and lead capture after results](public/screenshots/05-desktop-share-lead.png)

![Mobile results](public/screenshots/08-mobile-results.png)

## Status

Built over six days (21–27 Dec 2026), deployed live at
https://modelmeter-eta.vercel.app. It includes a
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
report URLs with dynamic OG images, and the full documentation set
(ARCHITECTURE.md, MODEL_TIERS.md, TESTS.md, GTM.md,
UNIT_ECONOMICS.md, METRICS.md, LANDING_COPY.md, RETRO.md) — see
BUILD_LOG.md for the day-by-day record.

A note on how I built it: I rejected the first name I was offered
("Meterline Cost Check") and picked ModelMeter myself. The decision
I care most about is showing both the cheapest-overall switch and
the stay-with-your-provider option with the price difference —
teams don't switch providers for a spreadsheet number alone, and
hiding the stay-put price would make the tool feel like a sales
pitch. I approved the quality tiers per task type before the engine
was built on them, and most of this was built during my university
winter break, which is why the build log runs through the holidays.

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
| `LLM_INPUT_USD_PER_MTOK` / `LLM_OUTPUT_USD_PER_MTOK` | That model's list prices, for the daily-cap math. Unset = conservative $0.30/$2.50 defaults (the deployed `gemini-3.5-flash-lite` rates), so the cap never under-counts |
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

## Decisions

Five trade-offs I made, and why:

1. **Next.js + TypeScript in one deployable, over a separate
   frontend/backend.** Server routes keep the LLM, storage and email
   keys off the client, `next/og` generates per-report share images,
   and types stop the pricing/tier catalogue silently rotting — a
   missing cache rate is a compile error, not a wrong savings
   figure. The cost is framework lock-in, accepted for a six-day
   build. Together AI fills the open-weight slot with its current
   serverless lineup (Kimi K3, Kimi K3.1 Pro, GLM-5.3-Flash).
2. **Show both provider options, not only the cheapest.** Results
   present (a) the cheapest responsible model overall and (b) the
   cheapest responsible model within the user's current provider,
   with tier, monthly cost and the savings given up by staying.
   Switching providers has real migration cost (keys, SDK, prompt
   re-validation, billing), so recommending only the cross-provider
   winner would overstate achievable savings. The name (ModelMeter,
   over BillTrim/TokenTally), the quality tiers (classification/
   summarisation may use tier 1, chat/code/RAG need tier 2, agentic
   tier 3; "must stay frontier" forces tier 3, "cheapest that
   works" drops one tier, floor 1) and the restrained professional
   design were my calls for the same reason: trust.
3. **Conservative lever math over bigger headline savings.** Levers
   apply in order — downgrade, routing, caching, batch, Meterline
   committed capacity last — each discounting only the remainder, so
   lever savings sum exactly to total savings (tested). Routing
   assumes 70% of chat/classification requests are easy, 40% for
   summarisation/RAG/code, 0% for agentic/must-stay-frontier;
   caching/batch use published rates only (OpenAI Batch API 50%,
   re-verified 2026-12-26) and earn $0 where no rate is published;
   DeepSeek is priced at a peak/off-peak blend. Meterline's flat
   20% is its own line, separate from self-serve savings, and under
   $50/month the tool says "already efficient" instead of inventing
   numbers.
4. **AI proposes, the human disposes — and AI never does math.**
   The LLM is used only to turn a plain-English description into
   structured lines, schema-validated in code, shown for review
   with inferred fields badged; costs calculate only after the user
   applies them, and every AI failure falls back to the manual
   form. Cheapest tier-1 extraction model, hard $5/day cap reserved
   before each call. The cost engine and recommendations are
   deterministic code, so every number can be audited and tested.
5. **Zero-config degradation over requiring production services.**
   With no environment variables the app still runs — manual form,
   in-memory leads, stateless `v1_` share tokens that resolve on any
   serverless instance (an in-memory id 404s across instances,
   found live on Day 6), email reported as unconfigured — and the
   API/UI state which backend is in use rather than faking it. The
   trade-off is honest limits (leads need Supabase for real
   persistence; rate-limit state is per-instance) in exchange for a
   reviewer being able to run everything without keys, with
   production one env-var set away (Supabase + Resend). No email
   wall either way: full results come before any lead ask.
