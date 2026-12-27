# Unit economics

All figures are stated assumptions, not measured data — ModelMeter
has no live traffic yet. The cost side is bounded by design: intake
is hard-capped at $5/day (worst case ~$150/month, expected under
$5/month at 1,000 reports), hosting/storage/email sit on free or
low tiers, and the engine itself is arithmetic.

## What a converted customer is worth

Assume a qualified customer spends $3,000/month at list prices and
signs a 12-month committed-capacity contract billed at 20% off
list: $2,400/month, $28,800/year in contracted revenue. Assume
Meterline earns a 15% gross margin on that billed amount after
capacity and routing costs: $360/month, $4,320 over the first year.
With modest expansion and renewal, call lifetime gross margin
roughly $5,000–$6,000; I use the conservative $4,320 below. If the
average contract were twice as large, every number that follows
gets twice as easy, so contract size is the assumption to argue
with first.

## CAC by GTM channel (no paid budget, time costed)

Paid spend is $0; founder/engineer time is not free, so cost it at
$50/hour. Hacker News / Reddit / Discord launch posts: ~6 hours
writing and replying for an expected 40 completed reports and
~1 eventual customer, so ~$300 CAC. Newsletter pitches and the
price-change post: ~4 hours, ~30 reports, ~0.7 customers, ~$285
CAC. Shared reports and network forwards: ~2 hours of asks, ~20
reports but higher spend per report, ~0.8 customers, ~$125 CAC.
Meterline-only quote/marketplace embeds: ~3 hours to integrate
once, then near-zero marginal time per quote, so CAC falls toward
the sales time already being spent — effectively under $50. Blended,
about 15 hours ($750) per 100 reports and roughly 2 customers
implies ~$375 CAC, recovered from margin in just over one month.

## Conversion rates needed

At $375 CAC against $4,320 first-year margin, break-even needs
only about 0.09 customers per 100 reports — the tool is cheap
enough that almost any honest funnel pays. A healthy target funnel
per 1,000 completed reports: 8% leave an email (80 leads), 25% of
leads are qualified at over $1,000/month savings (20), half book
and hold a call — a 1% report-to-call rate (10 calls) — and 20% of
calls become customers, a 0.2% report-to-paying rate (2 customers,
$8,640 first-year margin against ~$750 of time and under $150 of
serving cost). If report-to-call fell below 0.2% or call-to-paying
below 5%, the problem would be targeting or trust, not price.

## What $1M ARR in 18 months requires

At $28,800 contracted revenue per customer per year, $1M ARR needs
35 active customers ($1,008,000), or about 2 net adds per month for
18 months; allowing churn and ramp-up, plan for ~42 gross adds.
At a 0.2% report-to-paying rate that means ~21,000 completed
reports over 18 months — roughly 1,200/month, sustained, with the
qualified mix held. That is the real bar: not conversion heroics,
but a repeatable channel (shared reports plus the quote embed)
delivering a thousand qualified-leaning reports a month, or
contracts averaging $6,000/month at list, which halves the customer
count to ~18.
