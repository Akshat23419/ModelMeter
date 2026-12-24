import { describe, expect, it } from "vitest";
import {
  DailyBudget,
  estimateCallCostUsd,
  RateLimiter,
} from "./abuse-protection";
import {
  IntakeValidationError,
  parseIntakeJson,
  validateIntakeOutput,
} from "./intake";
import { mockExtract } from "./intake-mock";

const validLine = {
  label: "Support chatbot",
  currentModelId: "openai/gpt-6.3-astra",
  requestsPerMonth: 200_000,
  avgInputTokens: 2_500,
  avgOutputTokens: 400,
  taskType: "chat",
  qualityRequirement: "good-enough",
  repeatedPrefixShare: 0.6,
  batchableShare: 0,
  inferredFields: ["repeatedPrefixShare"],
};

describe("LLM intake validation", () => {
  it("accepts a valid extraction and keeps inferred marking", () => {
    const lines = validateIntakeOutput({ lines: [validLine] });
    expect(lines).toHaveLength(1);
    expect(lines[0].currentModelId).toBe("openai/gpt-6.3-astra");
    expect(lines[0].inferredFields).toEqual(["repeatedPrefixShare"]);
  });

  it("parses JSON content, tolerating a code fence", () => {
    const lines = parseIntakeJson(
      "```json\n" + JSON.stringify({ lines: [validLine] }) + "\n```",
    );
    expect(lines[0].label).toBe("Support chatbot");
  });

  it("rejects malformed JSON", () => {
    expect(() => parseIntakeJson("Sure! Here is your workload:")).toThrow(
      IntakeValidationError,
    );
    expect(() => parseIntakeJson("{not json")).toThrow(IntakeValidationError);
  });

  it("rejects a model that is not in the catalogue", () => {
    expect(() =>
      validateIntakeOutput({
        lines: [{ ...validLine, currentModelId: "openai/gpt-99-ultra" }],
      }),
    ).toThrow(/catalogue/);
  });

  it("rejects unknown task/quality enums", () => {
    expect(() =>
      validateIntakeOutput({ lines: [{ ...validLine, taskType: "poetry" }] }),
    ).toThrow(IntakeValidationError);
    expect(() =>
      validateIntakeOutput({
        lines: [{ ...validLine, qualityRequirement: "yolo" }],
      }),
    ).toThrow(IntakeValidationError);
  });

  it("rejects out-of-range and non-numeric values", () => {
    for (const patch of [
      { requestsPerMonth: -5 },
      { requestsPerMonth: "200k" },
      { avgInputTokens: Number.NaN },
      { avgOutputTokens: 999_999_999 },
      { repeatedPrefixShare: 1.4 },
      { batchableShare: -0.1 },
    ]) {
      expect(() =>
        validateIntakeOutput({ lines: [{ ...validLine, ...patch }] }),
      ).toThrow(IntakeValidationError);
    }
  });

  it("rejects empty lines, missing labels and bogus inferred fields", () => {
    expect(() => validateIntakeOutput({ lines: [] })).toThrow(
      IntakeValidationError,
    );
    expect(() => validateIntakeOutput({})).toThrow(IntakeValidationError);
    expect(() =>
      validateIntakeOutput({ lines: [{ ...validLine, label: "  " }] }),
    ).toThrow(IntakeValidationError);
    expect(() =>
      validateIntakeOutput({
        lines: [{ ...validLine, inferredFields: ["monthlyCost"] }],
      }),
    ).toThrow(IntakeValidationError);
  });

  it("deduplicates inferred fields", () => {
    const lines = validateIntakeOutput({
      lines: [
        {
          ...validLine,
          inferredFields: ["batchableShare", "batchableShare"],
        },
      ],
    });
    expect(lines[0].inferredFields).toEqual(["batchableShare"]);
  });
});

describe("mock extractor (LLM_MOCK=1)", () => {
  it("extracts stated values and marks the rest inferred", () => {
    const [line] = mockExtract(
      "Support chatbot on GPT-6.3 Astra, 200k requests per month, " +
        "2500 input tokens and 400 output tokens each.",
    );
    expect(line.currentModelId).toBe("openai/gpt-6.3-astra");
    expect(line.requestsPerMonth).toBe(200_000);
    expect(line.avgInputTokens).toBe(2_500);
    expect(line.avgOutputTokens).toBe(400);
    expect(line.taskType).toBe("chat");
    expect(line.inferredFields).toContain("repeatedPrefixShare");
    // Mock output must pass the same validation as real LLM output.
    expect(() => validateIntakeOutput({ lines: [line] })).not.toThrow();
  });
});

describe("abuse protection", () => {
  it("rate-limits per IP after the hourly allowance", () => {
    const limiter = new RateLimiter(3, 60_000);
    const t0 = 1_000_000;
    expect(limiter.check("1.2.3.4", t0)).toBeNull();
    expect(limiter.check("1.2.3.4", t0 + 1)).toBeNull();
    expect(limiter.check("1.2.3.4", t0 + 2)).toBeNull();
    expect(limiter.check("1.2.3.4", t0 + 3)).toBeGreaterThan(0);
    // A different IP is unaffected; the window eventually frees up.
    expect(limiter.check("5.6.7.8", t0 + 3)).toBeNull();
    expect(limiter.check("1.2.3.4", t0 + 60_001)).toBeNull();
  });

  it("hard daily cap: reservations can never exceed $5", () => {
    const budget = new DailyBudget(5);
    const day = new Date("2026-12-24T10:00:00Z");
    expect(budget.reserve(4.99, day)).toBe(true);
    expect(budget.reserve(0.02, day)).toBe(false);
    expect(budget.reserve(0.01, day)).toBe(true);
    expect(budget.spent).toBeCloseTo(5);
    // Next UTC day resets.
    expect(budget.reserve(1, new Date("2026-12-25T00:00:01Z"))).toBe(true);
  });

  it("settling refunds the unused part of a reservation", () => {
    const budget = new DailyBudget(5);
    const day = new Date("2026-12-24T10:00:00Z");
    expect(budget.reserve(1, day)).toBe(true);
    budget.settle(1, 0.25, day);
    expect(budget.spent).toBeCloseTo(0.25);
  });

  it("worst-case call estimate stays tiny at Luna prices", () => {
    // Max-length description, max output: well under a cent, so the
    // $5 cap allows thousands of calls but still bounds abuse.
    const cost = estimateCallCostUsd({
      descriptionChars: 2_000,
      maxOutputTokens: 1_200,
      inputUsdPerMTok: 0.1,
      outputUsdPerMTok: 0.5,
    });
    expect(cost).toBeGreaterThan(0);
    expect(cost).toBeLessThan(0.01);
    expect(Math.floor(5 / cost)).toBeGreaterThan(500);
  });
});
