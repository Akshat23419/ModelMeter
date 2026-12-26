import { describe, expect, it } from "vitest";
import {
  analyseLine,
  analyseWorkload,
  monthlyCostUsd,
  requiredTier,
} from "./cost-engine";
import { MODELS, getModel } from "./pricing";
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
    // The invariant that proves the lever stack is not double-counted.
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

describe("lever stack (Day 3)", () => {
  const lever = (line: WorkloadLine, id: string) =>
    analyseLine(line).levers.find((l) => l.lever === id)!;

  it("applies downgrade, routing and caching in order with real rates", () => {
    // Support bot: current $1,280. Downgrade to Mistral Large 4
    // (80M in @ $0.70 + 16M out @ $2.10 = $89.60) saves $1,190.40.
    // Routing: 70% easy share to Ministral 3B ($9.60/mo for the full
    // line) saves 0.7 x ($89.60 - $9.60) = $56.00.
    // Caching: main segment keeps 30% of traffic; repeated prefix is
    // 40k x 0.3 x 2,000 x 0.6 = 14.4M tokens at ($0.70 - $0.07) = $9.07.
    // Ministral publishes no cache rate, so its segment earns $0.
    const result = analyseLine(supportBot);
    expect(lever(supportBot, "downgrade").monthlySavingsUsd).toBeCloseTo(1190.4);
    expect(lever(supportBot, "routing").monthlySavingsUsd).toBeCloseTo(56);
    expect(lever(supportBot, "caching").monthlySavingsUsd).toBeCloseTo(9.072);
    expect(lever(supportBot, "caching").detail).toMatch(/No cache rate published for Ministral/);
    expect(lever(supportBot, "batch").monthlySavingsUsd).toBe(0);
    expect(result.optimisedMonthlyCostUsd).toBeCloseTo(24.528);
  });

  it("batch uses the recommended model's real discount on the remainder", () => {
    // Nightly tagging on Opus: 160M in @ $4 + 10M out @ $20 = $840.
    // Downgrade to Ministral 3B: $16 + $1 = $17. No repeated prefix.
    // Batch: 100% batchable at Mistral's real 50% = $8.50 saved.
    const tagging: WorkloadLine = {
      ...supportBot,
      id: "tagging-batch",
      currentModelId: "anthropic/claude-opus-5.5",
      requestsPerMonth: 200_000,
      avgInputTokens: 800,
      avgOutputTokens: 50,
      taskType: "classification-extraction",
      repeatedPrefixShare: 0,
      batchableShare: 1,
    };
    expect(lever(tagging, "batch").monthlySavingsUsd).toBeCloseTo(8.5);
    expect(analyseLine(tagging).optimisedMonthlyCostUsd).toBeCloseTo(8.5);
  });

  it("OpenAI batch is the published 50% Batch API rate", () => {
    // Must-stay-frontier chat on Astra ($1,280): downgrade to GPT-6.2
    // Sol ($320), routing refused (frontier), caching 48M repeated
    // tokens x ($2.00 - $0.10) = $91.20, batch 50% of the $228.80
    // remainder at OpenAI's published 50% Batch API discount = $57.20.
    // (Background requests are 30%/40% off, but batchable means 24h.)
    const frontier: WorkloadLine = {
      ...supportBot,
      id: "frontier",
      qualityRequirement: "must-stay-frontier",
      batchableShare: 0.5,
    };
    expect(lever(frontier, "routing").monthlySavingsUsd).toBe(0);
    expect(lever(frontier, "caching").monthlySavingsUsd).toBeCloseTo(91.2);
    expect(lever(frontier, "batch").monthlySavingsUsd).toBeCloseTo(57.2);
  });

  it("routing assumes no easy share for agentic work", () => {
    const agentic: WorkloadLine = {
      ...supportBot,
      id: "agent",
      taskType: "agentic",
      qualityRequirement: "good-enough",
    };
    expect(lever(agentic, "routing").monthlySavingsUsd).toBe(0);
  });

  it("committed capacity is 20% of the remainder, kept separate", () => {
    const result = analyseLine(supportBot);
    expect(lever(supportBot, "committed").monthlySavingsUsd).toBeCloseTo(
      result.optimisedMonthlyCostUsd * 0.2,
    );
    expect(result.withCommittedMonthlyCostUsd).toBeCloseTo(
      result.optimisedMonthlyCostUsd * 0.8,
    );
    // Optimised spend must NOT already include the Meterline discount.
    expect(result.optimisedMonthlyCostUsd).toBeGreaterThan(
      result.withCommittedMonthlyCostUsd,
    );
  });

  it("lever savings sum exactly to total savings (no double-counting)", () => {
    const lines: WorkloadLine[] = [
      supportBot,
      {
        ...supportBot,
        id: "maxed",
        currentModelId: "anthropic/claude-fable-5.2",
        requestsPerMonth: 500_000,
        repeatedPrefixShare: 1,
        batchableShare: 1,
      },
      {
        ...supportBot,
        id: "efficient",
        currentModelId: "mistral/ministral-3-3b",
        taskType: "classification-extraction",
        qualityRequirement: "cheapest-that-works",
        repeatedPrefixShare: 0,
        batchableShare: 0,
      },
    ];
    for (const line of lines) {
      const result = analyseLine(line);
      const leverSum = result.levers.reduce(
        (sum, l) => sum + l.monthlySavingsUsd,
        0,
      );
      expect(leverSum).toBeCloseTo(
        result.currentMonthlyCostUsd - result.withCommittedMonthlyCostUsd,
      );
      expect(result.levers.every((l) => l.monthlySavingsUsd >= 0)).toBe(true);
      expect(result.withCommittedMonthlyCostUsd).toBeGreaterThanOrEqual(0);
    }
    const report = analyseWorkload(lines);
    const totalSum = report.leverTotals.reduce(
      (sum, l) => sum + l.monthlySavingsUsd,
      0,
    );
    expect(totalSum).toBeCloseTo(report.monthlySavingsUsd);
    expect(report.monthlySavingsUsd).toBeLessThanOrEqual(
      report.currentMonthlyCostUsd,
    );
    expect(report.selfServeMonthlySavingsUsd).toBeCloseTo(
      report.currentMonthlyCostUsd - report.optimisedMonthlyCostUsd,
    );
  });

  it("DeepSeek is priced at the peak/off-peak blend, not pure off-peak", () => {
    // 1M input tokens at $0.15 off-peak, blended x(1 + 35/168) = $0.18125.
    const cost = monthlyCostUsd(
      { requestsPerMonth: 1_000, avgInputTokens: 1_000, avgOutputTokens: 0 },
      getModel("deepseek/deepseek-v4.1-flash"),
    );
    expect(cost).toBeCloseTo(0.18125);
    expect(cost).toBeGreaterThan(0.15);
  });

  it("already-efficient line invents no self-serve savings", () => {
    const efficient: WorkloadLine = {
      ...supportBot,
      id: "efficient",
      currentModelId: "mistral/ministral-3-3b",
      taskType: "classification-extraction",
      qualityRequirement: "cheapest-that-works",
      repeatedPrefixShare: 0,
      batchableShare: 0,
    };
    const result = analyseLine(efficient);
    for (const id of ["downgrade", "routing", "caching", "batch"]) {
      expect(lever(efficient, id).monthlySavingsUsd).toBe(0);
    }
    expect(result.optimisedMonthlyCostUsd).toBeCloseTo(
      result.currentMonthlyCostUsd,
    );
  });
});

describe("lever stack audit sweep", () => {
  it("invariants hold for every model, task, quality and share extreme", () => {
    const tasks = [
      "chat",
      "classification-extraction",
      "summarisation",
      "code-generation",
      "rag-qa",
      "agentic",
    ] as const;
    const qualities = [
      "must-stay-frontier",
      "good-enough",
      "cheapest-that-works",
    ] as const;
    for (const model of MODELS) {
      for (const taskType of tasks) {
        for (const qualityRequirement of qualities) {
          for (const share of [0, 1]) {
            const result = analyseLine({
              ...supportBot,
              id: "sweep",
              currentModelId: model.id,
              taskType,
              qualityRequirement,
              repeatedPrefixShare: share,
              batchableShare: share,
            });
            const leverSum = result.levers.reduce(
              (sum, l) => sum + l.monthlySavingsUsd,
              0,
            );
            expect(leverSum).toBeCloseTo(
              result.currentMonthlyCostUsd -
                result.withCommittedMonthlyCostUsd,
              6,
            );
            expect(
              result.levers.every((l) => l.monthlySavingsUsd >= 0),
            ).toBe(true);
            expect(result.optimisedMonthlyCostUsd).toBeGreaterThanOrEqual(0);
            expect(result.withCommittedMonthlyCostUsd).toBeCloseTo(
              result.optimisedMonthlyCostUsd * 0.8,
              6,
            );
            if (qualityRequirement === "must-stay-frontier") {
              expect(
                result.levers.find((l) => l.lever === "routing")!
                  .monthlySavingsUsd,
              ).toBe(0);
            }
            if (taskType === "agentic") {
              expect(
                result.levers.find((l) => l.lever === "routing")!
                  .monthlySavingsUsd,
              ).toBe(0);
            }
          }
        }
      }
    }
  });

  it("zero-volume line: every lever is $0 with honest detail text", () => {
    const result = analyseLine({ ...supportBot, requestsPerMonth: 0 });
    expect(result.levers.every((l) => l.monthlySavingsUsd === 0)).toBe(true);
    expect(result.optimisedMonthlyCostUsd).toBe(0);
    const routing = result.levers.find((l) => l.lever === "routing")!;
    // Chat does have an easy share; the detail must not claim otherwise.
    expect(routing.detail).not.toMatch(/no easy share/);
    const downgrade = result.levers.find((l) => l.lever === "downgrade")!;
    expect(downgrade.detail).toMatch(/No volume/);
  });
});
