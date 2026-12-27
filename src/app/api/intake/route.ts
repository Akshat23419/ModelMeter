export const maxDuration = 90;

import {
  estimateCallCostUsd,
  intakeDailyBudget,
  intakeRateLimiter,
  settlementActualUsd,
} from "@/lib/abuse-protection";
import {
  IntakeValidationError,
  MAX_DESCRIPTION_CHARS,
  parseIntakeJson,
  validateIntakeOutput,
  type ExtractedLine,
} from "@/lib/intake";
import {
  callIntakeLlm,
  llmConfigFromEnv,
  LlmUnavailableError,
  MAX_LLM_ATTEMPTS,
  MAX_OUTPUT_TOKENS,
} from "@/lib/intake-llm";
import { mockExtract } from "@/lib/intake-mock";

/**
 * POST /api/intake — plain-English workload description -> structured
 * lines for human review. The only LLM call in the product.
 *
 * Abuse protection, in order: body/input-length cap, per-IP rate
 * limit, hard daily spend reservation. Every failure mode returns a
 * structured error the UI turns into "use the manual form below" —
 * the calculator works with AI completely off.
 */

function errorResponse(
  status: number,
  code: string,
  message: string,
  headers?: Record<string, string>,
) {
  return Response.json({ error: { code, message } }, { status, headers });
}

function clientIp(request: Request): string {
  // Behind Vercel's proxy x-forwarded-for is set by the platform; the
  // first entry is the client. Direct/self-hosted runs fall back to a
  // shared bucket, which still bounds total abuse.
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 65_536) {
    return errorResponse(413, "too_large", "Request body is too large.");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "bad_request", "Request body must be JSON.");
  }
  const description =
    typeof (body as { description?: unknown })?.description === "string"
      ? (body as { description: string }).description.trim()
      : "";
  if (description.length < 10) {
    return errorResponse(
      400,
      "too_short",
      "Describe your workload in a sentence or two, or use the manual form below.",
    );
  }
  if (description.length > MAX_DESCRIPTION_CHARS) {
    return errorResponse(
      413,
      "too_long",
      `Keep the description under ${MAX_DESCRIPTION_CHARS} characters, or use the manual form below.`,
    );
  }

  const retryAfter = intakeRateLimiter.check(clientIp(request));
  if (retryAfter !== null) {
    return errorResponse(
      429,
      "rate_limited",
      "Too many AI extractions from your connection this hour. The manual form below works right away.",
      { "Retry-After": String(retryAfter) },
    );
  }

  const mockMode = process.env.LLM_MOCK === "1";
  const config = llmConfigFromEnv();
  if (!mockMode && !config) {
    return errorResponse(
      503,
      "ai_disabled",
      "AI intake is not configured on this deployment. Use the manual form below — it does everything the AI path does.",
    );
  }

  let lines: ExtractedLine[];
  try {
    if (mockMode) {
      // Simulated extraction, explicitly labelled in the response/UI.
      lines = validateIntakeOutput({ lines: mockExtract(description) });
    } else {
      const perAttemptReservedUsd = estimateCallCostUsd({
        descriptionChars: description.length,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        inputUsdPerMTok: config!.inputUsdPerMTok,
        outputUsdPerMTok: config!.outputUsdPerMTok,
      });
      // Reserve the worst case for the first attempt AND its plain
      // fallback retry before calling, so the retry can never push
      // spend past the hard $5/day cap. settle() below refunds the
      // unused part when usage is reported (including the whole
      // retry reservation when the first attempt succeeds), so
      // nothing is double-counted.
      const reservedUsd = perAttemptReservedUsd * MAX_LLM_ATTEMPTS;
      if (!intakeDailyBudget.reserve(reservedUsd)) {
        return errorResponse(
          429,
          "daily_cap",
          "Today's AI extraction budget is used up. The manual form below works right away; AI intake returns tomorrow.",
        );
      }
      const result = await callIntakeLlm(config!, description);
      if (result.inputTokens !== null && result.outputTokens !== null) {
        const actualUsd =
          (result.inputTokens / 1_000_000) * config!.inputUsdPerMTok +
          (result.outputTokens / 1_000_000) * config!.outputUsdPerMTok;
        intakeDailyBudget.settle(
          reservedUsd,
          settlementActualUsd({
            perAttemptReservedUsd,
            attemptsUsed: result.attempts,
            successfulCallActualUsd: actualUsd,
          }),
        );
      }
      lines = parseIntakeJson(result.content);
    }
  } catch (e) {
    if (e instanceof IntakeValidationError) {
      if (e.issues.some((i) => i.includes("non-empty"))) {
        return errorResponse(
          422,
          "not_a_workload",
          "That doesn't look like an LLM workload description. Describe your model, volume and task — or use the manual form below.",
        );
      }
      return errorResponse(
        502,
        "invalid_extraction",
        "The AI couldn't turn that into a workload we can trust. Try rephrasing, or use the manual form below.",
      );
    }
    if (e instanceof LlmUnavailableError) {
      return errorResponse(
        502,
        "ai_unavailable",
        "AI intake is unavailable right now. The manual form below works right away.",
      );
    }
    return errorResponse(
      502,
      "ai_unavailable",
      "AI intake failed unexpectedly. The manual form below works right away.",
    );
  }

  return Response.json({ lines, mode: mockMode ? "mock" : "llm" });
}
