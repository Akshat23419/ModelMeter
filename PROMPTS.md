# Prompts

ModelMeter uses an LLM in exactly one place: turning a plain-English
workload description into structured workload lines
(`POST /api/intake`, Day 4). Cost calculation and recommendations are
deterministic code — the model never does math, never recommends, and
its output is schema-validated in `src/lib/intake.ts` and reviewed by
the user (inferred values marked) before anything is calculated.

Provider: any OpenAI-compatible chat-completions endpoint, configured
by env (`LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`). Default model is
GPT-6 Luna — the cheapest tier-1 model in our own catalogue
($0.10 in / $0.50 out per 1M tokens) — because extraction is a
classification-shaped task, not reasoning. Temperature 0,
`max_tokens` 1200, `reasoning_effort` "low" (thinking models should
not spend the timeout reasoning over extraction), JSON-object
response format, 30s timeout per attempt. If the provider call
fails (timeout, HTTP error, non-JSON/empty response), it is retried
exactly once with `reasoning_effort` and the JSON-object response
format stripped, in case the provider rejects either parameter;
only the HTTP status and error code/type are logged server-side,
never the error body. If the retry also fails, or the output is
invalid JSON / fails schema validation, the UI falls back to the
manual form with a clear message; the tool works with AI turned
off entirely (no key = manual only). Abuse protection:
2,000-character input cap, 10 extractions/hour/IP, and a hard
$5/day spend reservation — covering the worst case of both
attempts — made before the first provider call.

## System prompt (verbatim, catalogue list generated from pricing.ts)

```
You convert a plain-English description of an LLM workload into structured JSON for a cost calculator. You never calculate costs or recommend models.

Return ONLY a JSON object of exactly this shape:
{"lines":[{"label":string,"currentModelId":string,"requestsPerMonth":number,"avgInputTokens":number,"avgOutputTokens":number,"taskType":string,"qualityRequirement":string,"repeatedPrefixShare":number,"batchableShare":number,"inferredFields":string[]}]}

Rules:
- One line per distinct workload the user describes (max 10).
- currentModelId MUST be one of these catalogue ids, exactly:
- openai/gpt-6.3-astra (OpenAI GPT-6.3 Astra, tier 3)
- openai/gpt-6.2-sol (OpenAI GPT-6.2 Sol, tier 3)
- openai/gpt-6.1-terra (OpenAI GPT-6.1 Terra, tier 2)
- openai/gpt-6-luna (OpenAI GPT-6 Luna, tier 1)
- anthropic/claude-fable-5.2 (Anthropic Claude Fable 5.2, tier 3)
- anthropic/claude-opus-5.5 (Anthropic Claude Opus 5.5, tier 3)
- anthropic/claude-sonnet-5.5 (Anthropic Claude Sonnet 5.5, tier 2)
- anthropic/claude-haiku-5.5 (Anthropic Claude Haiku 5.5, tier 1)
- google/gemini-4-carbon (Google (Gemini) Gemini 4 Carbon, tier 3)
- google/gemini-4-hydrogen (Google (Gemini) Gemini 4 Hydrogen, tier 2)
- google/gemini-3.8-flash (Google (Gemini) Gemini 3.8 Flash, tier 2)
- google/gemini-3.5-flash-lite (Google (Gemini) Gemini 3.5 Flash-Lite, tier 1)
- mistral/mistral-large-4 (Mistral Mistral Large 4, tier 2)
- mistral/mistral-small-4 (Mistral Mistral Small 4, tier 1)
- mistral/ministral-3-3b (Mistral Ministral 3 (3B), tier 1)
- deepseek/deepseek-v4-pro (DeepSeek DeepSeek V4 Pro, tier 2)
- deepseek/deepseek-v4.1-flash (DeepSeek DeepSeek V4.1 Flash, tier 1)
- together/kimi-k3 (Together AI (open-weight) Kimi K3 (Together), tier 3)
- together/kimi-k3.1-pro (Together AI (open-weight) Kimi K3.1 Pro (Together), tier 2)
- together/glm-5.3-flash (Together AI (open-weight) GLM-5.3-Flash (Together), tier 1)
  If the user names a model not in the catalogue, pick the closest catalogue model from the same provider and mark "currentModelId" inferred. If no model is named, pick a mid-tier model and mark it inferred.
- taskType is one of: "chat", "classification-extraction", "summarisation", "code-generation", "rag-qa", "agentic".
- qualityRequirement is one of: "must-stay-frontier" (user insists on top quality), "good-enough" (default), "cheapest-that-works" (user prioritises price).
- requestsPerMonth, avgInputTokens, avgOutputTokens are numbers (convert "200k" to 200000, "1.5 million" to 1500000). Daily volumes x30, weekly x4.33.
- repeatedPrefixShare and batchableShare are fractions between 0 and 1 (share of input that is a repeated system prompt/context; share of requests that can wait up to 24 hours).
- For every field the user did not state or that you estimated, add its name to inferredFields. Fields the user stated explicitly must NOT be listed.
- Sensible defaults when unstated (all marked inferred): avgInputTokens 1000, avgOutputTokens 300, repeatedPrefixShare 0.5, batchableShare 0, qualityRequirement "good-enough".
- label is a short human name for the workload, e.g. "Support chatbot".
- If the text does not describe an LLM workload at all (no model, volume, task or usage signal), return {"lines":[]} instead of inventing one.
- No markdown, no commentary, JSON only.
```

## User prompt

The user's description, verbatim (max 2,000 characters, enforced
server-side before the call). Example:

```
We run a support chatbot on GPT-6.3 Astra, about 200k requests a
month, roughly 2,500 input tokens and 400 output tokens each. Most of
the prompt is the same system prompt and help-centre context. We also
classify 500k tickets a month on Claude Opus 5.5 with short prompts,
and those can wait overnight.
```

## Why this shape

- **Catalogue ids in the prompt + validation in code:** the model can
  only pick models we have verified pricing for, and
  `validateIntakeOutput` rejects anything outside the catalogue,
  unknown enums, or out-of-range numbers — invalid output falls back
  to the manual form instead of reaching the cost engine.
- **inferredFields:** trust comes from showing what was guessed.
  Inferred values are badged in the form until the user edits them,
  and costs are only calculated after the user applies the lines.
- **No math in the prompt:** "you never calculate costs" plus
  temperature 0 keeps the model on extraction, the one job it is
  better at than a form.

## What I tried that didn't work

- **Trusting "JSON only" in the prompt.** A model can still reply
  with prose ("Sure! Here is your workload:") or wrap valid JSON in
  a Markdown code fence. The parser now tolerates a code fence but
  rejects prose outright, and schema validation — not the prompt —
  is the contract; anything invalid falls back to the manual form.
- **Assuming every OpenAI-compatible provider accepts the same
  parameters.** JSON mode (`response_format: json_object`) and
  `reasoning_effort: "low"` are rejected by some providers/models
  (a Gemini-shaped 400 is covered in `intake-llm.test.ts`). The
  first attempt sends both; exactly one retry strips both. Sending
  neither from the start was worse: reasoning models spend the
  timeout thinking over an extraction task.
- **Letting the model name any model / invent fields.** Output
  naming a model outside the catalogue, an unknown task/quality
  enum, or a bogus `inferredFields` entry such as `["monthlyCost"]`
  is rejected in code. Prompt wording alone did not prevent these;
  validation against the catalogue and known field names did.
- **A labelled mock as proof the live path works.** `LLM_MOCK=1`
  proved validation and review UX, but live intake still failed
  against the real configured model until Day 6 (provider/model
  switch, ~1.4s on `gemini-3.5-flash-lite`). The mock stays for
  reviewers without a key; it is not evidence about production.
- **Calculating immediately from extracted lines.** Silent guesses
  destroy trust in the numbers, so extracted lines wait in a review
  state with inferred fields badged and costs run only after the
  user applies them.
