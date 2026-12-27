# Build log

## Day 1 — 2026-12-21

**Hours worked:** ~3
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

**Hours worked:** ~2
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

## Day 3 — 2026-12-23

**Hours worked:** ~2
**Shipped today:** Remaining cost levers in the deterministic engine,
applied in order — downgrade → routing → prompt caching → batch →
Meterline committed capacity — each discounting only the remainder
left by earlier levers, so the five lever savings sum exactly to
total savings (tested, including an extreme 100%-repeated-prefix /
100%-batchable line). Routing sends an assumed easy share to the
cheapest tier-1 model (70% chat/classification, 40%
summarisation/RAG/code, 0% agentic or must-stay-frontier, stated in
the UI). Caching prices the repeated prefix at each segment model's
published cache-read rate and batch at its published batch discount
(OpenAI 40% background rate, not an assumed 50%); traffic on models
with no published cache rate (Mistral Small/Ministral) or batch
discount (DeepSeek, Together) earns $0 from that lever rather than an
assumed discount. DeepSeek is now priced at a peak/off-peak blend
(1.208x off-peak: peak is 35 of 168 weekly hours at 2x) so savings
are not overstated. Results gained a hand-rolled SVG lever
contribution chart, per-lever breakdown with assumptions, headline
optimised spend including all self-serve levers, committed capacity
as its own separate line (flat 20% off the remainder, not folded
into optimised spend), a prominent Meterline call-to-action when
savings exceed $1,000/mo, and the honest already-efficient state
under $50/mo across all levers. Eight new engine tests cover each lever with hand-computed figures.
A same-day audit then fixed the DeepSeek blend to the exact
1 + 35/168 (was truncated to 1.208), corrected lever detail text
for zero-volume lines, tightened persisted-state validation, and
added an invariant sweep over every model/task/quality/share
extreme (24 tests total). Correction note (2026-12-26): the OpenAI
40% figure above was the background-request rate; re-verification
against the official pricing page superseded it with the published
50% Batch API rate, which is what the engine now uses.
**Learned:** Lever interaction is where cost tools quietly lie.
Pricing batch on the pre-caching total, or caching the traffic
routing already moved, double-counts savings a user can never
collect. Modelling traffic as two segments after routing (easy share
on the small model, rest on the recommended model) and pricing each
later lever per segment at that model's real rates keeps every
figure traceable — and makes the no-double-counting proof a simple
sum identity.
**Stuck on:** Cache-write and cache-storage costs (Anthropic writes,
Gemini storage) have no honest per-request figure without knowing
how many distinct prefixes a user has or their TTL behaviour.
Decision: exclude write/storage as amortised over repeated reads,
and state that assumption in the UI and docs instead of inventing a
number. GitHub uploads still go through laptop Chrome (integration
write access remains 403).
**Tomorrow:** Plain-English LLM intake with schema validation,
editable extracted fields, inferred-value marking, manual fallback,
rate limiting and a hard daily spend cap; LLM-output validation
tests. Customer conversations continue.

## Day 4 — 2026-12-24

**Hours worked:** ~2
**Shipped today:** Plain-English intake, the one place an LLM is used:
a text box posts to a server route (`/api/intake`) that calls an
OpenAI-compatible endpoint (env-configured; default GPT-6 Luna, the
cheapest tier-1 model in our own catalogue, because extraction is
classification-shaped, not reasoning) with JSON mode, temperature 0
and a 15s timeout. Output is schema-validated in code against the
catalogue, task/quality enums and the engine's numeric ranges;
extracted lines wait in a review state with inferred fields badged,
editable, and costs are calculated only after the user applies them.
Every failure — no API key, provider down/timeout, malformed JSON,
schema violation — falls back to the manual form with a clear
message; the tool works with AI off. Abuse protection: 2,000-char
input cap, 10 extractions/hour/IP, and a hard $5/day spend cap
reserved at worst-case cost before each provider call (env can lower
it, never raise it past $5). `LLM_MOCK=1` gives a deterministic,
clearly-labelled simulated extraction so a reviewer can run the flow
without a key. Full prompt in PROMPTS.md; 13 new tests (validation,
mock, rate limit, daily cap) — 37 total.
**Learned:** The trust problem in AI intake is not extraction quality,
it is silent guessing. Marking inferred fields and refusing to
calculate until the user applies the lines costs one extra click and
buys the whole "deterministic math" story: the LLM proposes, the
human disposes, the engine only ever sees reviewed numbers.
**Stuck on:** In-memory rate-limit/budget state is per server
instance, so across many serverless instances worst-case spend is
cap x instances. Documented honestly in code and README; production
fix is a shared store (Upstash/KV) behind the same interface, plus a
$5/day hard limit on the provider key itself as backstop. No real
key used today — deployment key decision is Day 5.
**Tomorrow:** Lead capture with real backend + transactional email,
shareable public report URL with dynamic OG image, deploy to Vercel.
Customer conversations continue.

## Day 5 — 2026-12-25

**Hours worked:** ~2
**Shipped today:** Lead capture after results (email required;
company, role and monthly-spend band optional; copy adapts — over
$1,000/mo savings offers a Meterline call, under $50/mo offers
price-drop alerts instead of a sales pitch) and shareable public
reports. Storage is an abstraction: Supabase/Postgres via PostgREST
fetch when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set (schema
in supabase/schema.sql, RLS on with no public policies), otherwise
an in-memory fallback so a reviewer can run everything with zero
config — the API response names the backend used, and the fallback's
ephemerality is documented rather than hidden. Transactional email
via Resend fetch when RESEND_API_KEY is set; without it leads still
save and the UI says email is not configured. Share links are
128-bit unguessable ids (/r/[id]); the public payload is built
field-by-field from workload + engine output and numbers are
recomputed server-side, so email/company structurally cannot appear
in a shared report (tested, plus a recursive strip on read as
defence in depth). Dynamic OG image per report with the savings
numbers, Twitter/X card metadata, site-level OG image. Lead and
report endpoints rate-limited per IP; leads have no public read
endpoint. 12 new tests — 49 total.
**Learned:** The privacy property worth having is structural, not
procedural. If the public payload type has no email field and is
built field-by-field, there is no filter to forget; the recursive
strip on read is then just belt-and-braces. Same for trust in
numbers: recomputing server-side means a tampered client cannot mint
a share link claiming fake savings.
**Stuck on:** Nothing blocked, but two honest limits: in-memory
fallback does not survive restarts or span serverless instances
(production needs the Supabase env set), and no real keys were used
today — deployment decisions (LLM key + $5/day provider limit,
Supabase project, Resend key + verified domain) are still to make
before the live URL goes in the submission.
**Tomorrow:** Polish, Lighthouse, screenshots, demo video, remaining
Markdown deliverables, re-verify pricing, deploy, submit.

## Day 6 — 2026-12-26

**Hours worked:** ~3
**Shipped today:** The remaining submission documentation, verified
against the actual code before copying into the repo root:
ARCHITECTURE.md (stack justification, Mermaid data-flow diagram,
LLM cost/latency bounds, scaling to 10,000 reports/day),
MODEL_TIERS.md (20 models, 6 providers, per-task quality floors),
TESTS.md (all 59 tests across the engine, intake validation and
shareable reports), GTM.md, UNIT_ECONOMICS.md (assumptions labelled
as illustrative), METRICS.md and LANDING_COPY.md (copy as shipped).
RETRO.md written with honest AI-tool disclosure and the real cases
where review caught the AI being wrong (stale OpenAI pricing in the
Day 1 catalogue draft; the CI `LayoutProps` type failure).
CUSTOMER_CONVERSATIONS.md added as a template only — the three
real conversations are mine to fill in from my notes, nothing
invented. README updated with the live URL
(https://modelmeter-eta.vercel.app) and Day 6 status. Also today:
plain-English intake fix for the live "unavailable" failure,
Lighthouse mobile check on the deployed URL, and screenshots for
the submission. Evening: testing the deployed share link found it
404ing — with no Supabase configured the report lived in one
serverless instance's memory, so the link broke whenever the
request landed elsewhere. Fixed with stateless share tokens as
the zero-config fallback (validated workload in the URL, numbers
recomputed on read, still no lead data); Supabase, when set,
keeps short stored ids. Leads still need Supabase for real
persistence — that part is unchanged and stated in the README.
**Learned:** Documentation drifts from code the same way pricing
drifts from providers. Verifying the drafts against the repo caught
real inaccuracies — most notably the invariant sweep is 720
combinations (20 models x 6 tasks x 3 quality requirements x 2
share extremes), not the 1,440 first written down, and one
landing-copy button label did not match the shipped UI. Writing the
docs from the code, then re-checking them against it, is the same
discipline as the pricing sources.
**Stuck on:** Customer conversation write-ups still depend on my
contacts' replies, and the demo video is still to record before
submission. Pricing was re-verified today, 2026-12-26 (Gemini 3.8
Flash's introductory rate still doubles on 2027-01-01).
**Tomorrow:** Final audit (lint, type-check, tests, production
build, CI green, live links checked), fill in the customer
conversations, record the demo video, submit with buffer ahead of
the 27 Dec 11:59 PM IST deadline.
