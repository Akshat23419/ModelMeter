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
 * Full prompt text is mirrored in PROMPTS.md at the repo root; keep
 * the two in sync.
 */

export const MAX_OUTPUT_TOKENS = 1_200;
const TIMEOUT_MS = 15_000;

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
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  };
  return {
    apiKey,
    baseUrl: (process.env.LLM_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, ""),
    model: process.env.LLM_MODEL ?? "gpt-6-luna",
    // Defaults are GPT-6 Luna list rates from the catalogue.
    inputUsdPerMTok: num(process.env.LLM_INPUT_USD_PER_MTOK, 0.1),
    outputUsdPerMTok: num(process.env.LLM_OUTPUT_USD_PER_MTOK, 0.5),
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
- No markdown, no commentary, JSON only.`;
  return { system, user: description };
}

export interface LlmCallResult {
  content: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

export class LlmUnavailableError extends Error {}

/** Call the configured provider. Throws LlmUnavailableError on any failure. */
export async function callIntakeLlm(
  config: LlmConfig,
  description: string,
  fetchFn: typeof fetch = fetch,
): Promise<LlmCallResult> {
  const { system, user } = buildIntakePrompt(description);
  let response: Response;
  try {
    response = await fetchFn(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        max_tokens: MAX_OUTPUT_TOKENS,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // Timeout or network failure — caller falls back to manual form.
    throw new LlmUnavailableError("LLM provider unreachable or timed out");
  }
  if (!response.ok) {
    // Never surface provider error bodies (may echo request details).
    throw new LlmUnavailableError(`LLM provider returned ${response.status}`);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new LlmUnavailableError("LLM provider returned non-JSON");
  }
  const record = data as {
    choices?: Array<{ message?: { content?: unknown } }>;
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
  };
  const content = record.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.trim().length === 0) {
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
