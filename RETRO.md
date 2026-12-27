# Retro — ModelMeter

## 1. The hardest bug you hit, and how you found it

The hardest bug was share links returning 404 on the live site on
Day 6, even though creating a report appeared to succeed and the
same flow passed locally. I suspected the report route or the id
format first, because the link looked valid and the public page
rendered correctly when a report existed. What I tried was opening
the deployed link exactly as a recipient would, rather than trusting
the creation response or local tests; that reproduced the failure
outside the process that had created the report. The cause was
storage, not routing: with Supabase unconfigured, reports lived in
an in-memory fallback inside one Vercel serverless instance, and a
later request could land on a different instance whose memory had
never seen that id. Locally there is effectively one process, so the
bug hid. What worked was removing the shared-state assumption from
the zero-config path: the fallback now creates a stateless `v1_`
token carrying the validated workload lines in the URL itself, and
the report page recomputes every number server-side on read, so any
instance can resolve it and a tampered token cannot invent savings.
Lead data is still never in the token, and with Supabase configured
reports keep short stored ids. A secondary live failure the same day
was plain-English intake timing out / reporting unavailable against
the real configured model after passing with a labelled mock; that
reinforced the same lesson — test the deployed provider and storage
paths, not only the local substitutes.

## 2. A decision you reversed during the week, and what changed your mind

I reversed the choice of intake provider. The original plan was to
use Groq for the plain-English extraction call: it fitted the
OpenAI-compatible client already written, and a small fast model is
all extraction needs. That plan died on contact with reality — the
Groq sign-in link was broken, so I could not even get a key set up
in the time available, and continuing to fight an account flow
would have spent Day 5/6 time on plumbing instead of the product.
I switched to Google AI Studio and created a Gemini key myself,
pasting it into Vercel directly so the secret never passed through
chat. That reversal then forced a second, smaller one: the first
Gemini model configured made live intake slow enough to fail, so I
moved from Flash to `gemini-3.5-flash-lite`, after which a live
extraction completed in about 1.4 seconds. What changed my mind in
both cases was evidence from the deployed system rather than
preference: a provider I cannot sign into, and a model that times
out in production, are not choices at all. The design made this
cheap to reverse — the endpoint, model and prices are environment
variables behind one OpenAI-compatible client, with a hard $5/day
cap and a manual-form fallback — so swapping providers was
configuration, not a rewrite. That portability, originally just
tidiness, turned out to be the thing that saved the feature.

## 3. How your intake prompt evolved

The prompt started as "return only JSON in this shape", with the
catalogue ids, task/quality enums, sensible defaults, and one rule
that mattered most: every value the user did not state must be
listed in `inferredFields`, so guesses are badged for review instead
of silently calculated. Testing against realistic model behaviour
then hardened everything around the prompt. First, the request now
sends JSON mode (`response_format: json_object`) with
`reasoning_effort: "low"` and temperature 0, because extraction is
classification, not reasoning — but some providers reject one or
both parameters, so a failed first attempt is retried exactly once
with both stripped, rather than failing the user. Second, parsing
tolerates a Markdown code fence around otherwise valid JSON, while
still rejecting prose: a test feeds in "Sure! Here is your
workload:" and expects rejection, because accepting chatty
non-JSON would mean guessing where the data starts. Third, schema
validation in code — not the prompt — became the real contract: a
model id outside the catalogue is rejected, unknown task/quality
enums and out-of-range numbers are rejected, and `inferredFields`
must contain only known field names, so a bogus entry such as
`["monthlyCost"]` fails validation instead of reaching the form;
duplicates are deduplicated. I am not inventing a dramatic user
input here: those are the concrete failure cases encoded in
`intake.test.ts` and `intake-llm.test.ts`. The evolution, in short,
was from trusting the prompt to treating the model as untrusted
input with a strict validator and a manual fallback.

## 4. How you used AI coding tools

I used Muse, an AI coding tool, throughout the six days, and I
directed it day by day: setting each day's scope, reviewing each
build myself before upload, ordering audits and re-checks, and
checking the live site. The decisions that define the product were
mine: the name ModelMeter by Meterline (over BillTrim and
TokenTally), the quality tiers as approved on Day 1, showing both
the cheapest overall option and the cheapest same-provider option
with the cost of staying put, and the restrained professional
design with no AI images. What I did not trust AI with was anything
that needed a source of truth: pricing figures had to trace to
official provider pages, customer conversations had to be real and
mine to write, and final calls on scope, honesty wording and
submission stayed with me. It was wrong in ways review caught. On
Day 1 the first pricing catalogue draft contained a stale OpenAI
generation; the same-day audit caught it and the catalogue was
corrected to current lineups. CI later failed on a `LayoutProps`
type error because generated Next.js types are absent in a clean CI
checkout; using `ReactNode` fixed it. On Day 6, re-verifying pricing
against official pages corrected OpenAI batch from the 40%
background-request figure to the published 50% Batch API rate.
Disclosure: the demo video narration is also an AI voice reading my
script over screen captures of the live site.

## 5. Self-rating from 1 to 10

These ratings are against the brief, not against other candidates,
and I have tried to mark the weak points as plainly as the strong
ones, because a retro that only flatters itself teaches nothing.

- **Discipline: 8/10.** I worked to the day-by-day plan, reviewed
  before uploading, and ordered re-checks, but customer
  conversations and production configuration were left later than
  they should have been.
- **Code quality: 8/10.** The engine is typed, deterministic and
  covered by 59 tests including a no-double-counting proof, though
  per-instance in-memory abuse state is a known limitation I
  documented rather than solved.
- **Design sense: 7/10.** I held a clear line — professional,
  restrained, tabular numbers, no decorative clutter — and the
  results page is screenshot-worthy, but the visual system is
  deliberately plain rather than distinctive.
- **Problem-solving: 8/10.** The Day 6 share-link 404 and intake
  failures were diagnosed from live behaviour and fixed properly
  with stateless tokens and a model switch, even if both should
  have been caught earlier by testing deployed paths.
- **Product thinking: 7/10.** Showing both provider options,
  refusing to invent savings under $50/month, and keeping email
  after results are real product calls, but the entrepreneurial
  files rest on assumptions my customer conversations still need to
  test.
