import { describe, expect, it, vi } from "vitest";
import {
  DailyBudget,
  estimateCallCostUsd,
  settlementActualUsd,
} from "./abuse-protection";
import {
  callIntakeLlm,
  LLM_TIMEOUT_MS,
  LlmUnavailableError,
  MAX_LLM_ATTEMPTS,
  MAX_OUTPUT_TOKENS,
  type LlmConfig,
} from "./intake-llm";

/**
 * Day 6: live Gemini Flash intake timed out / was rejected and
 * returned ai_unavailable. These tests pin the fix: 30s per attempt,
 * reasoning_effort "low" + JSON mode first, one plain retry (both
 * params stripped) on any provider failure, status/code/type-only
 * logging, and a daily-cap reservation that covers both attempts
 * without double-counting a single-attempt success.
 */

const SECRET = "SECRET-KEY-SENTINEL";

const config: LlmConfig = {
  apiKey: SECRET,
  baseUrl: "https://provider.example/v1",
  model: "gemini-3.8-flash",
  inputUsdPerMTok: 0.1,
  outputUsdPerMTok: 0.5,
};

const DESCRIPTION = "Support chatbot, 200k requests a month.";

function okResponse(content = '{"lines":[]}'): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 100, completion_tokens: 50 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function errorResponse(status: number, body: unknown): Response {
  return new Response(
    typeof body === "string" ? body : JSON.stringify(body),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

/** Mock fetch returning the queued responses/errors in order. */
function mockFetch(queue: Array<Response | Error>) {
  const fetchFn = vi.fn<
    (url: string, init: RequestInit) => Promise<Response>
  >(async () => {
    const next = queue.shift();
    if (next === undefined) throw new Error("mock fetch queue empty");
    if (next instanceof Error) throw next;
    return next;
  });
  return fetchFn as unknown as typeof fetch & typeof fetchFn;
}

function requestBody(
  fetchFn: ReturnType<typeof mockFetch>,
  call: number,
): Record<string, unknown> {
  const init = fetchFn.mock.calls[call][1] as RequestInit;
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

function captureLogs() {
  const logs: string[] = [];
  return { logs, log: (message: string) => logs.push(message) };
}

describe("callIntakeLlm attempt shape", () => {
  it("first attempt sends reasoning_effort low + JSON mode, 30s timeout", async () => {
    const fetchFn = mockFetch([okResponse()]);
    const { logs, log } = captureLogs();

    const result = await callIntakeLlm(config, DESCRIPTION, fetchFn, log);

    expect(LLM_TIMEOUT_MS).toBe(30_000);
    expect(MAX_LLM_ATTEMPTS).toBe(2);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(result.attempts).toBe(1);
    expect(result.inputTokens).toBe(100);
    expect(result.outputTokens).toBe(50);
    expect(logs).toEqual([]);

    const body = requestBody(fetchFn, 0);
    expect(body.reasoning_effort).toBe("low");
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.temperature).toBe(0);
    expect(body.max_tokens).toBe(MAX_OUTPUT_TOKENS);
    const init = fetchFn.mock.calls[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});

describe("callIntakeLlm fallback retry", () => {
  it("retries once without both params after a Gemini-shaped 400", async () => {
    const fetchFn = mockFetch([
      errorResponse(400, {
        error: {
          code: 400,
          message: `Invalid argument, key was ${SECRET}`,
          status: "INVALID_ARGUMENT",
        },
      }),
      okResponse(),
    ]);
    const { logs, log } = captureLogs();

    const result = await callIntakeLlm(config, DESCRIPTION, fetchFn, log);

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(result.attempts).toBe(2);
    const retryBody = requestBody(fetchFn, 1);
    expect(retryBody).not.toHaveProperty("response_format");
    expect(retryBody).not.toHaveProperty("reasoning_effort");
    expect(retryBody.temperature).toBe(0);
    expect(retryBody.max_tokens).toBe(MAX_OUTPUT_TOKENS);

    // Status + code/type are logged for diagnosis; the provider
    // message (and anything secret in it) never is.
    const joined = logs.join("\n");
    expect(joined).toContain("status=400");
    expect(joined).toContain("code=400");
    expect(joined).toContain("type=INVALID_ARGUMENT");
    expect(joined).not.toContain(SECRET);
    expect(joined).not.toContain("Invalid argument");
  });

  it("retries once after a timeout", async () => {
    const timeout = new Error("The operation timed out");
    timeout.name = "TimeoutError";
    const fetchFn = mockFetch([timeout, okResponse()]);
    const { logs, log } = captureLogs();

    const result = await callIntakeLlm(config, DESCRIPTION, fetchFn, log);

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(result.attempts).toBe(2);
    expect(requestBody(fetchFn, 1)).not.toHaveProperty("response_format");
    expect(requestBody(fetchFn, 1)).not.toHaveProperty("reasoning_effort");
    expect(logs.join("\n")).toContain("kind=timeout");
    expect(logs.join("\n")).not.toContain(SECRET);
  });

  it("retries once after an empty-content response", async () => {
    const fetchFn = mockFetch([okResponse("  "), okResponse()]);
    const { logs, log } = captureLogs();

    const result = await callIntakeLlm(config, DESCRIPTION, fetchFn, log);

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(result.attempts).toBe(2);
    expect(logs.join("\n")).toContain("kind=empty_content");
  });

  it("gives up after exactly two attempts, logging both statuses", async () => {
    const fetchFn = mockFetch([
      errorResponse(400, {
        error: {
          message: `Unsupported parameter, key was ${SECRET}`,
          type: "invalid_request_error",
          code: "unsupported_parameter",
        },
      }),
      // Non-JSON error body: nothing from it may reach the logs.
      errorResponse(500, `upstream exploded near ${SECRET}`),
    ]);
    const { logs, log } = captureLogs();

    await expect(
      callIntakeLlm(config, DESCRIPTION, fetchFn, log),
    ).rejects.toBeInstanceOf(LlmUnavailableError);

    expect(fetchFn).toHaveBeenCalledTimes(2);
    const joined = logs.join("\n");
    expect(joined).toContain("status=400");
    expect(joined).toContain("code=unsupported_parameter");
    expect(joined).toContain("type=invalid_request_error");
    expect(joined).toContain("status=500");
    expect(joined).toContain("code=unknown");
    expect(joined).not.toContain(SECRET);
    expect(joined).not.toContain("Unsupported parameter");
    expect(joined).not.toContain("upstream exploded");
  });
});

describe("daily cap reservation across the retry", () => {
  const perAttemptUsd = estimateCallCostUsd({
    descriptionChars: DESCRIPTION.length,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    inputUsdPerMTok: config.inputUsdPerMTok,
    outputUsdPerMTok: config.outputUsdPerMTok,
  });
  const day = new Date("2026-12-26T10:00:00Z");

  it("reserves both attempts up front; cap still hard", () => {
    // A budget that could cover one attempt but not both must
    // refuse the reservation before any provider call is made.
    const budget = new DailyBudget(perAttemptUsd * 1.5);
    expect(budget.reserve(perAttemptUsd * MAX_LLM_ATTEMPTS, day)).toBe(
      false,
    );
    expect(budget.spent).toBe(0);
  });

  it("single-attempt success settles to actual only (no double count)", () => {
    const budget = new DailyBudget(5);
    const reservedUsd = perAttemptUsd * MAX_LLM_ATTEMPTS;
    expect(budget.reserve(reservedUsd, day)).toBe(true);
    const actualUsd = perAttemptUsd / 10;
    budget.settle(
      reservedUsd,
      settlementActualUsd({
        perAttemptReservedUsd: perAttemptUsd,
        attemptsUsed: 1,
        successfulCallActualUsd: actualUsd,
      }),
      day,
    );
    expect(budget.spent).toBeCloseTo(actualUsd);
  });

  it("retry success keeps failed attempt at worst case + actual", () => {
    const budget = new DailyBudget(5);
    const reservedUsd = perAttemptUsd * MAX_LLM_ATTEMPTS;
    expect(budget.reserve(reservedUsd, day)).toBe(true);
    const actualUsd = perAttemptUsd / 10;
    budget.settle(
      reservedUsd,
      settlementActualUsd({
        perAttemptReservedUsd: perAttemptUsd,
        attemptsUsed: 2,
        successfulCallActualUsd: actualUsd,
      }),
      day,
    );
    // A timed-out first attempt may still have been billed, so it
    // stays at its worst-case reservation; total never exceeds the
    // amount reserved before the first call.
    expect(budget.spent).toBeCloseTo(perAttemptUsd + actualUsd);
    expect(budget.spent).toBeLessThanOrEqual(reservedUsd);
  });
});
