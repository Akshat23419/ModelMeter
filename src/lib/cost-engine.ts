import { MODELS, getModel } from "./pricing";
import type {
  LineCostBreakdown,
  ModelPricing,
  QualityRequirement,
  QualityTier,
  TaskType,
  WorkloadLine,
  WorkloadReport,
} from "./types";

/**
 * Deterministic cost engine. No LLM anywhere near this file — the brief
 * is explicit that recommendations must be defensible arithmetic.
 *
 * Day 1 scope: current cost + model-downgrade lever.
 * Day 3 adds caching, batch, routing and committed-capacity levers.
 * Lever order (to avoid double-counting) will be:
 *   1. downgrade  — pick the model first; every later lever prices
 *                   against the *recommended* model, not the old one.
 *   2. caching    — repeated prefix at the recommended model's cache rate.
 *   3. batch      — batchable share at the batch discount, on the
 *                   post-caching remainder.
 *   4. routing    — easy share to a small model.
 *   5. committed  — Meterline's flat 20% off whatever is left.
 * Each lever only ever discounts cost that previous levers have not
 * already removed, so savings can never exceed the current bill.
 */

/**
 * Minimum quality tier a task needs before a downgrade is responsible,
 * assuming the user said "good enough is fine". "Must stay frontier"
 * overrides this to tier 3; "cheapest that works" drops it by one tier
 * (floor 1). Justification per task goes in MODEL_TIERS.md.
 * Reviewed and approved as-is by Akshat on 2026-12-21.
 */
const TASK_MIN_TIER: Record<TaskType, QualityTier> = {
  chat: 2,
  "classification-extraction": 1,
  summarisation: 1,
  "code-generation": 2,
  "rag-qa": 2,
  agentic: 3,
};

export function requiredTier(
  taskType: TaskType,
  requirement: QualityRequirement,
): QualityTier {
  if (requirement === "must-stay-frontier") return 3;
  const base = TASK_MIN_TIER[taskType];
  if (requirement === "cheapest-that-works") {
    return Math.max(1, base - 1) as QualityTier;
  }
  return base;
}

/** Monthly list-price cost of one workload line on one model. */
export function monthlyCostUsd(
  line: Pick<
    WorkloadLine,
    "requestsPerMonth" | "avgInputTokens" | "avgOutputTokens"
  >,
  model: ModelPricing,
): number {
  const inputTokens = line.requestsPerMonth * line.avgInputTokens;
  const outputTokens = line.requestsPerMonth * line.avgOutputTokens;
  return (
    (inputTokens / 1_000_000) * model.inputPerMTok +
    (outputTokens / 1_000_000) * model.outputPerMTok
  );
}

function clamp01(value: number, field: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${field} must be between 0 and 1, got ${value}`);
  }
  return value;
}

const TASK_TYPES: TaskType[] = [
  "chat",
  "classification-extraction",
  "summarisation",
  "code-generation",
  "rag-qa",
  "agentic",
];
const QUALITY_REQUIREMENTS: QualityRequirement[] = [
  "must-stay-frontier",
  "good-enough",
  "cheapest-that-works",
];
// Generous sanity caps: far above any real workload, low enough that
// cost arithmetic can never overflow to Infinity in the UI.
const MAX_REQUESTS_PER_MONTH = 10_000_000_000;
const MAX_AVG_TOKENS = 10_000_000;

export function validateLine(line: WorkloadLine): void {
  getModel(line.currentModelId); // throws on unknown model
  if (!TASK_TYPES.includes(line.taskType)) {
    throw new Error(`Unknown task type: ${line.taskType}`);
  }
  if (!QUALITY_REQUIREMENTS.includes(line.qualityRequirement)) {
    throw new Error(`Unknown quality requirement: ${line.qualityRequirement}`);
  }
  for (const [field, value, max] of [
    ["requestsPerMonth", line.requestsPerMonth, MAX_REQUESTS_PER_MONTH],
    ["avgInputTokens", line.avgInputTokens, MAX_AVG_TOKENS],
    ["avgOutputTokens", line.avgOutputTokens, MAX_AVG_TOKENS],
  ] as const) {
    if (!Number.isFinite(value) || value < 0 || value > max) {
      throw new Error(
        `${field} must be a finite number between 0 and ${max}, got ${value}`,
      );
    }
  }
  clamp01(line.repeatedPrefixShare, "repeatedPrefixShare");
  clamp01(line.batchableShare, "batchableShare");
}

/**
 * Analyse one workload line: current cost + cheapest responsible
 * downgrade overall, plus (Akshat's decision, 2026-12-21) the cheapest
 * responsible option within the current provider when that differs —
 * switching providers carries migration cost, so both options are
 * presented with tier, monthly cost and the savings difference, and
 * the user chooses.
 */
export function analyseLine(line: WorkloadLine): LineCostBreakdown {
  validateLine(line);
  const currentModel = getModel(line.currentModelId);
  const currentMonthlyCostUsd = monthlyCostUsd(line, currentModel);
  const minTier = requiredTier(line.taskType, line.qualityRequirement);

  const alternatives = MODELS.map((model) => ({
    model,
    monthlyCostUsd: monthlyCostUsd(line, model),
    meetsQualityBar: model.tier >= minTier,
  })).sort((a, b) => a.monthlyCostUsd - b.monthlyCostUsd);

  const cheapestResponsible = alternatives.find(
    (a) => a.meetsQualityBar && a.model.id !== currentModel.id,
  );

  const breakdown: LineCostBreakdown = {
    lineId: line.id,
    currentModel,
    currentMonthlyCostUsd,
    alternatives: alternatives.filter((a) => a.meetsQualityBar).slice(0, 3),
  };

  if (
    cheapestResponsible &&
    cheapestResponsible.monthlyCostUsd < currentMonthlyCostUsd
  ) {
    const switchesProvider =
      cheapestResponsible.model.provider !== currentModel.provider;
    breakdown.downgrade = {
      model: cheapestResponsible.model,
      monthlyCostUsd: cheapestResponsible.monthlyCostUsd,
      monthlySavingsUsd:
        currentMonthlyCostUsd - cheapestResponsible.monthlyCostUsd,
      reason:
        `${cheapestResponsible.model.name} is tier ${cheapestResponsible.model.tier}, ` +
        `which meets the tier-${minTier} bar for ${line.taskType} ` +
        `(${line.qualityRequirement}), at a lower list price than ${currentModel.name}` +
        (switchesProvider
          ? ` — but it means switching provider from ${currentModel.provider} ` +
            `to ${cheapestResponsible.model.provider}.`
          : `.`),
    };

    // Stay-put option: cheapest responsible model from the same
    // provider, only when it is a genuinely different choice from the
    // overall pick and still saves money vs. today.
    if (switchesProvider) {
      const cheapestSameProvider = alternatives.find(
        (a) =>
          a.meetsQualityBar &&
          a.model.provider === currentModel.provider &&
          a.model.id !== currentModel.id,
      );
      if (
        cheapestSameProvider &&
        cheapestSameProvider.monthlyCostUsd < currentMonthlyCostUsd
      ) {
        const extraMonthlyCostVsOverallUsd =
          cheapestSameProvider.monthlyCostUsd -
          cheapestResponsible.monthlyCostUsd;
        breakdown.sameProviderAlternative = {
          model: cheapestSameProvider.model,
          monthlyCostUsd: cheapestSameProvider.monthlyCostUsd,
          monthlySavingsUsd:
            currentMonthlyCostUsd - cheapestSameProvider.monthlyCostUsd,
          extraMonthlyCostVsOverallUsd,
          savingsShortfallVsOverallUsd: extraMonthlyCostVsOverallUsd,
          reason:
            `Staying with ${currentModel.provider}: ${cheapestSameProvider.model.name} ` +
            `is tier ${cheapestSameProvider.model.tier} (vs. tier ` +
            `${cheapestResponsible.model.tier} for ${cheapestResponsible.model.name}), ` +
            `saving less per month but with no provider migration.`,
        };
      }
    }
  }

  return breakdown;
}

/** Analyse a whole workload (several lines) into headline numbers. */
export function analyseWorkload(lines: WorkloadLine[]): WorkloadReport {
  const analysed = lines.map(analyseLine);
  const currentMonthlyCostUsd = analysed.reduce(
    (sum, l) => sum + l.currentMonthlyCostUsd,
    0,
  );
  const monthlySavingsUsd = analysed.reduce(
    (sum, l) => sum + (l.downgrade?.monthlySavingsUsd ?? 0),
    0,
  );
  return {
    lines: analysed,
    currentMonthlyCostUsd,
    optimisedMonthlyCostUsd: currentMonthlyCostUsd - monthlySavingsUsd,
    monthlySavingsUsd,
    annualSavingsUsd: monthlySavingsUsd * 12,
  };
}
