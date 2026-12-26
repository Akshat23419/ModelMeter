# Metrics

One north-star metric, a small funnel beneath it, and guardrails
that protect the trust the funnel depends on.

## North star

**Qualified reports per month** — completed reports showing more
than $1,000/month of potential savings. This is the number that
predicts Meterline conversations; raw traffic does not.

## Funnel

| Stage | Metric | Why it matters |
|---|---|---|
| Arrive | Sessions, by channel | Which launch/community actually sends spenders |
| Start | Workload lines entered (manual vs plain-English) | Intake adoption; form friction |
| Complete | Reports generated / sessions | The core product working |
| Share | Share links created; views per shared report | Internal forwarding = pre-qualified distribution |
| Convert | Lead rate; qualified share of leads | Funnel quality, not just volume |
| Close | Calls held; customers; savings realised | The point of the exercise |

## Guardrails

- **Already-efficient rate** (reports under $50/month savings): if
  this collapses toward zero, the engine is probably overstating
  savings — investigate before celebrating.
- **Intake failure rate** and cap-hit frequency: the manual fallback
  must stay a fallback, not the main path.
- **Pricing staleness:** days since `PRICING_CHECKED_ON`; alert
  before a known price change (e.g. Gemini 3.8 Flash, 2027-01-01).
- **Report privacy:** zero lead fields in public payloads — covered
  by tests, monitored as an invariant, not a metric to optimise.

## What not to optimise

Time-on-page and raw lead volume. A user who gets an honest
"you're already efficient" in ninety seconds and leaves is a
success: they will trust the tool, and Meterline, when their bill
grows.
