import { MODELS, PROVIDER_LABELS } from "./pricing";

/**
 * Server-side LLM call for plain-English intake. Imported only by the
 * /api/intake route handler — the API key never reaches the client.
 *
 * Provider choice: any OpenAI-compatible chat-completions endpoint,
 * configured by env. Default model is GPT-6 Luna, the cheapest
 * tier-1 model in our own catalogue ($0.10 in / $0.50 out per 1M):
 * extraction is a classification-shaped task, not reasoning, so a
 * small fast model with JSON mode is the right tool and keeps the
 * $5/day cap meaningful (thousands of calls). Swapping provider
 * (Together, DeepSeek, …) is an env change, not a code change —
 * set LLM_BASE_URL + LLM_MODEL + the two price vars for the cap math.
 *
 * Day 6 fix (live Gemini Flash intake returned ai_unavailable after
 * ~15-21s): thinking models can spend the whole timeout reasoning
 * over an extraction task, and some OpenAI-compatible endpoints
 * reject `response_format: json_object` or `reasoning_effort`. So
 * each attempt gets 30s, the first attempt asks for low reasoning
 * effort + JSON mode, and any provider failure is retried exactly
 * once with both params stripped. The route reserves the worst-case
 * cost of BOTH attempts against the $5/day cap before calling, so
 * the retry can never spend past the cap.
 *
 * Full prompt text is mirrored in PROMPTS.md at the repo root; keep
 * the two in sync.
 */

export const MAX_OUTPUT_TOKENS = 1_200;
export const LLM_TIMEOUT_MS = 30_000;
/** First attempt plus one plain fallback retry — never more. */
export const MAX_LLM_ATTEMPTS = 2;

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  inputUsdPerMTok: number;
  outputUsdPerMTok: number;
}

export function llmConfigFromEnv(): LlmConfig | null {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return null;
  const num = (raw: string | undefined, fallback: number) => {
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  return {
    apiKey,
    baseUrl: (process.env.LLM_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, ""),
    model: process.env.LLM_MODEL ?? "gpt-6-luna",
    // Conservative defaults (Gemini 3.5 Flash-Lite catalogue rates, the
    // deployed model) so the $5/day cap never undercounts if the price
    // env vars are unset. Set LLM_INPUT/OUTPUT_USD_PER_MTOK to the
    // configured model's real rates.
    inputUsdPerMTok: num(process.env.LLM_INPUT_USD_PER_MTOK, 0.3),
    outputUsdPerMTok: num(process.env.LLM_OUTPUT_USD_PER_MTOK, 2.5),
  };
}

export function buildIntakePrompt(description: string): {
  system: string;
  user: string;
} {
  const catalogue = MODELS.map(
    (m) => `- ${m.id} (${PROVIDER_LABELS[m.provider]} ${m.name}, tier ${m.tier})`,
  ).join("\n");
  const system = `You convert a plain-English description of an LLM workload into structured JSON for a cost calculator. You never calculate costs or recommend models.

Return ONLY a JSON object of exactly this shape:
{"lines":[{"label":string,"currentModelId":string,"requestsPerMonth":number,"avgInputTokens":number,"avgOutputTokens":number,"taskType":string,"qualityRequirement":string,"repeatedPrefixShare":number,"batchableShare":number,"inferredFields":string[]}]}

Rules:
- One line per distinct workload the user describes (max 10).
- currentModelId MUST be one of these catalogue ids, exactly:
${catalogue}
  If the user names a model not in the catalogue, pick the closest catalogue model from the same provider and mark "currentModelId" inferred. If no model is named, pick a mid-tier model and mark it inferred.
- taskType is one of: "chat", "classification-extraction", "summarisation", "code-generation", "rag-qa", "agentic".
- qualityRequirement is one of: "must-stay-frontier" (user insists on top quality), "good-enough" (default), "cheapest-that-works" (user prioritises price).
- requestsPerMonth, avgInputTokens, avgOutputTokens are numbers (convert "200k" to 200000, "1.5 million" to 1500000). Daily volumes x30, weekly x4.33.
- repeatedPrefixShare and batchableShare are fractions between 0 and 1 (share of input that is a repeated system prompt/context; share of requests that can wait up to 24 hours).
- For every field the user did not state or that you estimated, add its name to inferredFields. Fields the user stated explicitly must NOT be listed.
- Sensible defaults when unstated (all marked inferred): avgInputTokens 1000, avgOutputTokens 300, repeatedPrefixShare 0.5, batchableShare 0, qualityRequirement "good-enough".
- label is a short human name for the workload, e.g. "Support chatbot".
- If the text does not describe an LLM workload at all (no model, volume, task or usage signal), return {"lines":[]} instead of inventing one.
- No markdown, no commentary, JSON only.`;
  return { system, user: description };
}

export interface LlmCallResult {
  content: string;
  inputTokens: number | null;
  outputTokens: number | null;
  /** Provider attempts used (1, or 2 when the fallback retry ran). */
  attempts: number;
}

export class LlmUnavailableError extends Error {}

type LogFn = (message: string) => void;

/**
 * A provider error code/type is only logged when it looks like one
 * (short token of safe characters). Anything else — free text that
 * could echo request details or the key — is dropped, never logged.
 */
function safeErrorField(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === "string" && /^[A-Za-z0-9._-]{1,64}$/.test(value)) {
    return value;
  }
  return null;
}

/**
 * Extract only the error code/type from a provider error body, for
 * server-side logs. Handles the OpenAI shape
 * ({error:{code,type,message}}) and the Gemini OpenAI-compatible
 * shape ({error:{code,status,message}}). The message is never read
 * into a log line: it can echo request details.
 */
async function providerErrorFields(
  response: Response,
): Promise<{ code: string | null; type: string | null }> {
  try {
    const data = (await response.json()) as {
      error?: { code?: unknown; type?: unknown; status?: unknown };
      code?: unknown;
      type?: unknown;
      status?: unknown;
    };
    const error = data?.error ?? data;
    return {
      code: safeErrorField(error?.code),
      type: safeErrorField(error?.type ?? error?.status),
    };
  } catch {
    return { code: null, type: null };
  }
}

async function attemptIntakeLlm(opts: {
  config: LlmConfig;
  system: string;
  user: string;
  fetchFn: typeof fetch;
  attempt: number;
  /** First attempt sends reasoning_effort + JSON mode; retry sends neither. */
  plain: boolean;
  log: LogFn;
}): Promise<Omit<LlmCallResult, "attempts">> {
  const { config, attempt, log } = opts;
  let response: Response;
  try {
    response = await opts.fetchFn(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        max_tokens: MAX_OUTPUT_TOKENS,
        // Extraction needs no deep reasoning; low effort keeps
        // thinking models (e.g. Gemini Flash) inside the timeout.
        // Both params are stripped on the fallback retry in case
        // the provider rejects either one.
        ...(opts.plain
          ? {}
          : {
              reasoning_effort: "low",
              response_format: { type: "json_object" },
            }),
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      }),
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    });
  } catch (e) {
    // Timeout or network failure. Log the kind only — never the
    // error object, which can carry request details.
    const kind =
      e instanceof Error && e.name === "TimeoutError"
        ? "timeout"
        : "network_error";
    log(
      `[intake-llm] attempt ${attempt}/${MAX_LLM_ATTEMPTS} failed kind=${kind}`,
    );
    throw new LlmUnavailableError("LLM provider unreachable or timed out");
  }
  if (!response.ok) {
    // Log status + error code/type server-side so a rejection is
    // diagnosable from platform logs; never log the body/message.
    const { code, type } = await providerErrorFields(response);
    log(
      `[intake-llm] attempt ${attempt}/${MAX_LLM_ATTEMPTS} failed ` +
        `status=${response.status} code=${code ?? "unknown"} ` +
        `type=${type ?? "unknown"}`,
    );
    throw new LlmUnavailableError(`LLM provider returned ${response.status}`);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    log(
      `[intake-llm] attempt ${attempt}/${MAX_LLM_ATTEMPTS} failed ` +
        `kind=non_json_response status=${response.status}`,
    );
    throw new LlmUnavailableError("LLM provider returned non-JSON");
  }
  const record = data as {
    choices?: Array<{ message?: { content?: unknown } }>;
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
  };
  const content = record.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.trim().length === 0) {
    log(
      `[intake-llm] attempt ${attempt}/${MAX_LLM_ATTEMPTS} failed ` +
        `kind=empty_content status=${response.status}`,
    );
    throw new LlmUnavailableError("LLM provider returned no content");
  }
  const usageNum = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) ? v : null;
  return {
    content,
    inputTokens: usageNum(record.usage?.prompt_tokens),
    outputTokens: usageNum(record.usage?.completion_tokens),
  };
}

/**
 * Call the configured provider. Attempt 1 sends reasoning_effort
 * "low" + JSON mode; on any provider failure (timeout, HTTP error,
 * non-JSON/empty response) attempt 2 retries once with both params
 * stripped. Throws LlmUnavailableError when both attempts fail —
 * the caller falls back to the manual form.
 */
export async function callIntakeLlm(
  config: LlmConfig,
  description: string,
  fetchFn: typeof fetch = fetch,
  log: LogFn = (message) => console.error(message),
): Promise<LlmCallResult> {
  const { system, user } = buildIntakePrompt(description);
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_LLM_ATTEMPTS; attempt++) {
    try {
      const result = await attemptIntakeLlm({
        config,
        system,
        user,
        fetchFn,
        attempt,
        plain: attempt > 1,
        log,
      });
      return { ...result, attempts: attempt };
    } catch (e) {
      lastError = e;
      if (attempt < MAX_LLM_ATTEMPTS) {
        log(
          "[intake-llm] retrying once without response_format " +
            "and reasoning_effort",
        );
      }
    }
  }
  throw lastError instanceof LlmUnavailableError
    ? lastError
    : new LlmUnavailableError("LLM provider unavailable");
}
