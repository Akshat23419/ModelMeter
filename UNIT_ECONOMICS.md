# Unit economics

All figures below are **illustrative assumptions**, stated so they
can be argued with — ModelMeter has no live traffic data yet. The
cost side, by contrast, is bounded by design.

## Cost to serve

- **LLM intake:** under 1 cent per extraction at tier-1 prices,
  hard-capped at **$5/day** by reservation-before-call budgeting.
  Worst case, forever, is ~$150/month; expected cost at 1,000
  reports/month with half using plain-English intake is under
  $5/month.
- **Hosting/storage/email:** Vercel + Supabase + Resend free/low
  tiers cover launch scale; at 10,000 reports/day the bill is
  dominated by email volume, still small against one closed
  Meterline deal.
- **Marginal cost per report: effectively zero.** The engine is
  arithmetic; the only metered input is the optional intake call.

## Value of a lead (illustrative)

Assume 1,000 completed reports/month:

| Step | Assumption | Count |
|---|---|---|
| Completed reports | — | 1,000 |
| Lead form submitted | 8% of reports | 80 |
| Qualified (savings > $1,000/mo) | 25% of leads | 20 |
| Sales calls held | 50% of qualified | 10 |
| Meterline customers | 20% of calls | 2 |

If a Meterline customer is worth even $500/month in margin over a
12-month life ($6,000), two customers/month is $12,000/month of
expected value against a serving cost measured in single-digit
dollars. The tool does not need heroic conversion assumptions to
pay for itself; it needs the savings numbers to be trusted.

## Sensitivity

- The assumption that matters most is the qualified share, which is
  really a targeting question: traffic from developer communities
  skews small-spend; shared reports inside companies skew large.
  The under-$50/month alert list is the hedge — today's small
  spender is next year's qualified lead, reachable when prices move.
- Intake cost cannot blow up: the $5/day cap is enforced before
  the provider call, not reconciled after it. The failure mode at
  cap is a graceful manual-form fallback, not a bill.
