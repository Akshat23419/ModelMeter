# Architecture

ModelMeter is a single Next.js (App Router) + TypeScript application
deployed on Vercel. One deployable carries the marketing/calculator
page, the server API routes, the public report pages, and the dynamic
Open Graph images — there is no separate backend to keep in sync.

## Why this stack

- **Next.js** — server routes keep the LLM API key, storage keys and
  email key off the client; `next/og` generates per-report share
  images; static rendering keeps the calculator fast on mobile.
- **TypeScript** — the pricing catalogue and quality tiers are exactly
  the kind of structured data that silently rots without types. A
  missing cache rate or a mistyped provider id is a compile error,
  not a wrong savings figure.
- **Deterministic core, AI at the edge** — the cost engine
  (`src/lib/cost-engine.ts`) is plain arithmetic with unit tests. The
  only LLM call in the product turns a plain-English workload
  description into structured lines; its output is schema-validated,
  shown to the user for review with inferred fields marked, and never
  touches the money math.
- **Zero-config degradation** — with no environment variables the app
  still runs: manual form, in-memory leads and stateless share
  tokens (labelled as such in API responses), email reported as
  unconfigured. Adding
  Supabase (Postgres via PostgREST) and Resend keys upgrades
  persistence and email without code changes.

## Data flow

```mermaid
flowchart LR
  U[User] -->|manual form or plain-English description| P[Calculator page]
  P -->|POST /api/intake| I[Intake route]
  I -->|validated extraction, inferred fields marked| P
  P -->|workload lines| E[Cost engine - deterministic]
  E --> R[Results: both provider options, lever chart]
  R -->|POST /api/leads| L[Lead capture]
  L --> S[(Supabase or in-memory leads)]
  L --> M[Resend report email]
  R -->|POST /api/reports| S
  S -->|stored id or stateless token| SR[Public /r/id report + OG image]
```

1. The user enters workload lines (model, monthly input/output
   tokens, task type, quality requirement, cacheable/batchable
   shares), or describes the workload in plain English.
2. Intake (optional) sends the description to a cheap tier-1 model
   server-side. The response is validated against the catalogue and
   enums; anything invalid is rejected and the manual form is the
   fallback. Extracted lines wait in a review state — nothing is
   calculated until the user applies them.
3. The engine prices the current workload, then applies five levers
   in order — downgrade, routing, prompt caching, batch, Meterline
   committed capacity — each discounting only the remainder left by
   earlier levers, so lever savings sum exactly to total savings.
4. Results show, per line, the cheapest responsible model overall
   *and* the cheapest responsible model within the user's current
   provider, with the cost of staying put stated explicitly.
5. Only after results does the lead form appear. With Supabase
   configured a saved report gets a 128-bit unguessable stored id;
   without it, the id is a stateless token carrying the validated
   workload lines (an in-memory id 404s on serverless deploys when
   the share-link request lands on a different instance than the
   one that created it — found live on Day 6). Either way the
   public payload is built field-by-field so email/company can
   never appear in a shared link, and numbers are recomputed
   server-side rather than trusted from the client or the token.

## LLM cost and latency bounds

- Input capped at 2,000 characters; output capped at 1,200 tokens;
  temperature 0; JSON mode with schema validation on return.
- Per-IP limit of 10 extractions/hour, and a hard **$5/day** spend
  budget: worst-case cost is reserved before each provider call and
  settled against actual usage, so reservations can never exceed
  the cap. Cap math uses the configured model's list prices from
  env; if those are unset it falls back to conservative rates
  ($0.30/$2.50 per 1M tokens, the deployed flash-lite model's), so
  the cap can over-count but never under-count. A worst-case call
  costs well under a cent, so $5 covers hundreds of extractions.
- Latency is bounded, not hoped for: each attempt has a 30-second
  timeout and there are at most two attempts — the first with JSON
  mode and `reasoning_effort: "low"`, the retry (only on timeout,
  HTTP error or empty/non-JSON content) with both parameters
  stripped in case the provider rejects them. Worst case a user
  waits about 60 seconds before the manual-form fallback; in
  practice the deployed `gemini-3.5-flash-lite` extraction was
  observed at ~1.4 seconds live on Day 6. Output is capped at
  1,200 tokens and temperature is 0, so there is no long-generation
  tail, and the $5/day reservation covers both attempts up front.
- When the cap is hit the endpoint returns 429 and the UI falls back
  to the manual form — the calculator never depends on the LLM.
- Known limitation, stated honestly: rate-limit and cap state are
  in-memory per server instance. Production would move that state
  to a shared store (e.g. Upstash/KV) and put a $5/day hard limit on
  the provider key itself as a second line of defence.

## Scaling to 10,000 reports/day

The read path is already cache-friendly: report pages are rendered
from a single row lookup and the OG image is generated per report.
At 10k reports/day the changes would be: Supabase as the only
storage backend (the abstraction already exists), shared-store rate
limiting, CDN caching of `/r/[id]` pages and OG images (reports are
immutable once created), and a queue for report emails instead of
sending inline. The engine itself is O(lines × models) arithmetic
and is not a bottleneck at any plausible scale.
