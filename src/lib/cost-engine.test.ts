import { describe, expect, it } from "vitest";
import {
  analyseLine,
  analyseWorkload,
  monthlyCostUsd,
  requiredTier,
} from "./cost-engine";
import { getModel } from "./pricing";
import type { WorkloadLine } from "./types";

const supportBot: WorkloadLine = {
  id: "support-bot",
  label: "Support bot",
  currentModelId: "openai/gpt-6.3-astra",
  requestsPerMonth: 40_000,
  avgInputTokens: 2_000,
  avgOutputTokens: 400,
  taskType: "chat",
  qualityRequirement: "good-enough",
  repeatedPrefixShare: 0.6,
  batchableShare: 0,
};

describe("monthlyCostUsd", () => {
  it("prices input and output tokens at list rates", () => {
    // 40k requests x 2,000 in = 80M input tokens @ $8/MTok = $640
    // 40k requests x   400 out = 16M output tokens @ $40/MTok = $640
    expect(
      monthlyCostUsd(supportBot, getModel("openai/gpt-6.3-astra")),
    ).toBeCloseTo(1280);
  });

  it("is zero for a zero-volume line", () => {
    const idle = { ...supportBot, requestsPerMonth: 0 };
    expect(monthlyCostUsd(idle, getModel("openai/gpt-6.3-astra"))).toBe(0);
  });
});

describe("requiredTier", () => {
  it("keeps frontier when the user insists, whatever the task", () => {
    expect(requiredTier("classification-extraction", "must-stay-frontier")).toBe(3);
  });

  it("drops one tier for cheapest-that-works, floored at 1", () => {
    expect(requiredTier("chat", "cheapest-that-works")).toBe(1);
    expect(requiredTier("classification-extraction", "cheapest-that-works")).toBe(1);
    expect(requiredTier("agentic", "cheapest-that-works")).toBe(2);
  });
});

describe("analyseLine", () => {
  it("recommends a cheaper model that still meets the quality bar", () => {
    const result = analyseLine(supportBot);
    expect(result.currentMonthlyCostUsd).toBeCloseTo(1280);
    expect(result.downgrade).toBeDefined();
    // Chat + good-enough = tier 2 minimum; the recommendation must respect it.
    expect(result.downgrade!.model.tier).toBeGreaterThanOrEqual(2);
    expect(result.downgrade!.monthlyCostUsd).toBeLessThan(1280);
    expect(result.downgrade!.monthlySavingsUsd).toBeCloseTo(
      1280 - result.downgrade!.monthlyCostUsd,
    );
  });

  it("does not invent savings when already on the cheapest responsible model", () => {
    const tagging: WorkloadLine = {
      ...supportBot,
      id: "tagging",
      currentModelId: "mistral/ministral-3-3b",
      taskType: "classification-extraction",
      qualityRequirement: "cheapest-that-works",
    };
    const result = analyseLine(tagging);
    // Ministral 3B at $0.10/$0.10 is the floor for this token mix.
    if (result.downgrade) {
      expect(result.downgrade.monthlySavingsUsd).toBeGreaterThan(0);
      expect(result.downgrade.monthlyCostUsd).toBeLessThan(
        result.currentMonthlyCostUsd,
      );
    }
  });

  it("presents both switch-provider and stay-put options with the difference", () => {
    // Akshat's decision: migration cost is real, so show both options.
    const result = analyseLine(supportBot);
    expect(result.downgrade).toBeDefined();
    // Overall pick leaves OpenAI; stay-put pick is GPT-6.1 Terra:
    // 80M in @ $1.00 + 16M out @ $5.00 = $80 + $80 = $160/month.
    expect(result.downgrade!.model.provider).not.toBe("openai");
    const stay = result.sameProviderAlternative;
    expect(stay).toBeDefined();
    expect(stay!.model.id).toBe("openai/gpt-6.1-terra");
    expect(stay!.model.provider).toBe("openai");
    expect(stay!.model.tier).toBeGreaterThanOrEqual(2);
    expect(stay!.monthlyCostUsd).toBeCloseTo(160);
    expect(stay!.monthlySavingsUsd).toBeCloseTo(1280 - 160);
    // Difference fields: staying costs more than switching, by exactly
    // the savings shortfall, and both options still beat today's bill.
    expect(stay!.extraMonthlyCostVsOverallUsd).toBeCloseTo(
      stay!.monthlyCostUsd - result.downgrade!.monthlyCostUsd,
    );
    expect(stay!.savingsShortfallVsOverallUsd).toBeCloseTo(
      result.downgrade!.monthlySavingsUsd - stay!.monthlySavingsUsd,
    );
    expect(stay!.extraMonthlyCostVsOverallUsd).toBeGreaterThan(0);
  });

  it("omits the stay-put option when the overall pick is already same-provider", () => {
    const result = analyseLine({
      ...supportBot,
      id: "mistral-tagging",
      currentModelId: "mistral/mistral-large-4",
      taskType: "classification-extraction",
      qualityRequirement: "cheapest-that-works",
    });
    expect(result.downgrade).toBeDefined();
    expect(result.downgrade!.model.provider).toBe("mistral");
    expect(result.sameProviderAlternative).toBeUndefined();
  });

  it("omits the stay-put option when no same-provider model is responsible and cheaper", () => {
    // Sonnet (tier 2) chat: Haiku is tier 1 (below the bar) and Opus
    // costs more, so Anthropic has no stay-put downgrade to offer.
    const result = analyseLine({
      ...supportBot,
      id: "sonnet-chat",
      currentModelId: "anthropic/claude-sonnet-5.5",
    });
    expect(result.downgrade).toBeDefined();
    expect(result.downgrade!.model.provider).not.toBe("anthropic");
    expect(result.sameProviderAlternative).toBeUndefined();
  });

  it("rejects out-of-range shares instead of silently clamping", () => {
    expect(() =>
      analyseLine({ ...supportBot, repeatedPrefixShare: 1.5 }),
    ).toThrow(/repeatedPrefixShare/);
  });
});

describe("analyseWorkload", () => {
  it("never reports savings larger than the current bill (no double-counting)", () => {
    // Placeholder for the Day 3 lever stack: once caching/batch/routing
    // land, this invariant is what proves levers are not double-counted.
    const report = analyseWorkload([
      supportBot,
      {
        ...supportBot,
        id: "nightly-tagging",
        label: "Nightly ticket tagging",
        currentModelId: "anthropic/claude-opus-5.5",
        requestsPerMonth: 200_000,
        avgInputTokens: 800,
        avgOutputTokens: 50,
        taskType: "classification-extraction",
        repeatedPrefixShare: 0.3,
        batchableShare: 1,
      },
    ]);
    expect(report.monthlySavingsUsd).toBeLessThanOrEqual(
      report.currentMonthlyCostUsd,
    );
    expect(report.optimisedMonthlyCostUsd).toBeGreaterThanOrEqual(0);
    expect(report.annualSavingsUsd).toBeCloseTo(report.monthlySavingsUsd * 12);
  });
});

describe("validateLine edge cases", () => {
  it("rejects unknown models, NaN and negative volumes", () => {
    expect(() =>
      analyseLine({ ...supportBot, currentModelId: "openai/nope" }),
    ).toThrow(/Unknown model/);
    expect(() =>
      analyseLine({ ...supportBot, requestsPerMonth: Number.NaN }),
    ).toThrow(/requestsPerMonth/);
    expect(() =>
      analyseLine({ ...supportBot, avgInputTokens: -1 }),
    ).toThrow(/avgInputTokens/);
    expect(() =>
      analyseLine({ ...supportBot, batchableShare: Number.POSITIVE_INFINITY }),
    ).toThrow(/batchableShare/);
  });

  it("zero-volume line costs nothing and invents no downgrade", () => {
    const result = analyseLine({ ...supportBot, requestsPerMonth: 0 });
    expect(result.currentMonthlyCostUsd).toBe(0);
    expect(result.downgrade).toBeUndefined();
  });

  it("alternatives are the top three meeting the quality bar", () => {
    const result = analyseLine(supportBot);
    expect(result.alternatives).toHaveLength(3);
    expect(result.alternatives.every((a) => a.meetsQualityBar)).toBe(true);
    const costs = result.alternatives.map((a) => a.monthlyCostUsd);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
  });
});
