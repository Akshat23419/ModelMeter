# Go-to-market

ModelMeter is a free tool whose job is to start qualified
conversations for Meterline. It is not sold; it earns attention by
being the fastest honest answer to "are we overpaying for LLM
inference?"

## Who it's for

Engineers and founders at companies paying real LLM API bills —
roughly $1,000+/month — who picked a model at launch and never
revisited the choice. Below that spend, savings rarely justify a
migration; the tool says so itself (the under-$50/month
"already efficient" state) and offers price-drop alerts instead of
a sales call.

## Channels, in order

1. **Shareable reports.** Every result can become a public URL with
   a dynamic preview image. A report forwarded inside a company —
   engineer to founder, founder to finance — is distribution that
   arrives pre-qualified, because the numbers in it are the
   recipient's own workload.
2. **Developer communities.** Launch posts where LLM costs are
   already discussed (Hacker News, relevant subreddits and Discords,
   X), leading with a worked example and the no-double-counting
   methodology rather than a pitch. The pricing-sources and
   tier-rationale pages are the credibility asset here.
3. **Price-change moments.** Provider price cuts and new model
   launches are when teams ask "should we switch?" — a short post
   with updated catalogue numbers, published the same week, rides
   existing attention. (Example already in the catalogue: Gemini 3.8
   Flash's introductory rate doubles on 2027-01-01.)
4. **Meterline's own funnel.** Link from Meterline's site and
   outbound to prospects who say their bill is "fine" — the report
   either proves it or starts the conversation with their own
   numbers.

## The conversion path

Results first, no email wall → optional lead form that adapts to
the answer (a Meterline call offer when potential savings exceed
$1,000/month; price-drop alerts when already efficient) → report
email with the share link (when email is configured) → sales conversation armed with the
prospect's workload, current models, and the split between
self-serve savings and Meterline-dependent savings.

## What would kill it

- A savings figure a user can falsify. Mitigation: published-price
  sources, conservative tiers, lever assumptions stated in the UI,
  and the honest already-efficient state.
- Stale pricing. Mitigation: `PRICING_CHECKED_ON` in the catalogue
  and a re-verification pass before every launch post.
- Looking like a lead-gen trap. Mitigation: full results before any
  email ask, and shared reports that structurally cannot contain
  lead data.
