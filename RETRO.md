# Retro — ModelMeter

## 1. What did I build?

ModelMeter by Meterline: a free calculator that takes a team's LLM
workload — entered in a manual multi-line form or described in plain
English — prices it against a verified catalogue of 20 models from
6 providers, and shows what the same work could cost. Savings come
from five levers applied in a fixed order: model downgrade, routing
easy requests to a small model, prompt caching, batch pricing, and
Meterline's flat 20% committed-capacity discount. Each lever only
discounts what the earlier levers left behind, so the lever savings
sum exactly to the total and nothing is double-counted. Results show
both the cheapest responsible option overall and the cheapest option
staying with the current provider, with the cost of staying put
stated explicitly, because switching providers has a real migration
cost and showing only the cheapest number would overstate what many
teams can actually achieve. There is no email wall: full results
come first, then an optional lead form that adapts to the answer —
a Meterline call offer when savings exceed $1,000 a month,
price-drop alerts when the setup is already efficient — plus a
shareable public report link with a dynamic preview image. The cost
engine is deterministic arithmetic; the only LLM call in the product
turns a plain-English description into structured lines that the
user reviews before anything is calculated.

## 2. What decisions did I make, and why?

The name was mine: ModelMeter by Meterline, chosen over alternatives
like BillTrim and TokenTally because "Meter" keeps the connection to
Meterline while naming the job the tool does — metering model spend.
I approved the quality tiers as designed on Day 1: classification
and summarisation may downgrade to tier 1, chat, code and RAG need
tier 2, agentic work needs tier 3, "must stay frontier" forces
tier 3, and "cheapest that works" drops one tier but never below 1.
The point was that a downgrade should never silently trade away
capability the task needs. I also decided results must always show
both the cheapest overall option and the best same-provider option,
with the difference visible, rather than pushing everyone toward a
provider switch. On design I asked for professional and restrained —
white and near-black, one teal accent, tabular numbers, no AI
images, no gradients or decorative clutter — because a tool asking
people to trust its savings numbers should look auditable, not like
a sloppy AI-generated landing page. Two honesty decisions followed
from the same thinking: when total savings are under $50 a month the
tool says the setup is already efficient instead of inflating
numbers, and Meterline's 20% is shown as its own line, separate from
self-serve savings, so nobody mistakes a Meterline-dependent saving
for one they can get alone.

## 3. How did I use AI tools?

Honest disclosure, as the brief allows and asks for: I used AI
coding tools (Muse) throughout the six days. My role was directing
the work day by day — setting each day's scope, making the product
decisions above, reviewing each day's build myself before anything
was uploaded, ordering audits and re-checks, and checking the live
site. The AI's role was implementation: writing code and tests,
drafting documentation from the actual code, and fixing what audits
found. I did not accept output blindly, and twice that mattered. On
Day 1 the first pricing catalogue draft already contained a stale
OpenAI generation; the same-day audit caught it and the catalogue
was corrected to the current lineups with every figure traced to an
official pricing page. Later, CI failed on a `LayoutProps` type
error because generated Next.js types are not present in a clean CI
checkout; the fix was to use `ReactNode` for the root layout so
type-checking passes without generated files. The Day 3 audit of
the lever math similarly found and fixed issues before upload,
including the exact DeepSeek peak/off-peak blend. Where the AI
proposed and I disagreed, my call stood — the name, the tiers, both
provider options and the design direction are all examples. I can
explain the engine, the lever order and the abuse caps myself,
which was the standard I held the work to. The demo video
narration is also an AI voice reading my script over screen
captures of the live site.

## 4. What went wrong, and what would I do differently?

The clearest failure was plain-English intake on the live site:
after the Day 5 deployment it returned "unavailable" on test calls
even though the manual form worked and the same code passed tests
locally with a mock extractor. The lesson is that a labelled mock
proves the validation path, not the real provider path — I should
have tested against the real configured model earlier, in the
deployed environment, instead of leaving that to Day 6. Relatedly,
production configuration (Supabase storage, Resend email) was left
to the end, so for a while leads and reports lived in the in-memory
fallback; the fallback is honest and documented, but configuring
the real services on Day 5 would have removed a whole class of
submission-week risk. Customer conversations also started later
than ideal: outreach went out early, but the write-ups were still
being chased in the final days, which is exactly the long-pole
problem I should have planned around. Pricing is perishable too —
the catalogue was checked on 21 December and re-verified on
26 December, because prices move — one model's introductory rate
doubles on 1 January. [Akshat: add anything else that genuinely frustrated
you, in your own words.] Next time I would sequence the risky
external integrations first and the polish last, not the other way
round.

## 5. What would I build next?

First, real usage import: let a team paste or upload an actual
provider usage export instead of estimating requests and token
averages by hand, because the quality of the answer is capped by
the quality of those inputs. Second, price-change alerts that are
actually useful — the catalogue already knows about scheduled
changes like Gemini 3.8 Flash doubling on 1 January 2027, so
re-running a saved workload when prices move and emailing only when
the answer changes is a natural extension of the price-drop lead
form that already exists. Third, I would harden the parts that are
currently honest limitations rather than finished product: shared
rate-limit and daily-cap state instead of per-instance memory, and
Supabase as the only storage backend. After that, team accounts and
saved workloads would make sense, but only once the single-report
flow is trusted — accounts before trust would just be friction.
[Akshat: confirm this order matches what you actually believe, or
reorder it.] The through-line I would keep is the one that shaped
this build: deterministic math, published prices, conservative
tiers, and saying "you are already efficient" when that is the true
answer. A tool like this lives or dies on whether its numbers can
be checked, so every next feature should make checking easier, not
the pitch louder.
