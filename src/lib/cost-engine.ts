import { MODELS, getModel } from "./pricing";
import type {
  LeverSaving,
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
 * Lever order (Day 3, prepared decision applied as default for Akshat
 * to change): each lever discounts only cost earlier levers have not
 * already removed, so lever savings sum exactly to total savings and
 * can never exceed the current bill. That identity is tested.
 *   1. downgrade  — pick the right model first; later levers price
 *                   against the recommended model, not the old one.
 *   2. routing    — easy share of requests to a small (tier-1) model.
 *   3. caching    — repeated prefix at each segment model's real
 *                   cache-read rate (skipped where none is published).
 *   4. batch      — batchable share at each segment model's real
 *                   batch discount, on the post-caching remainder.
 *   5. committed  — Meterline flat 20% off whatever is left, shown as
 *                   its own line, never folded into optimised spend.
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

/** Effective rate: list price times any peak-blend multiplier. */
function effectiveRate(listRate: number, model: ModelPricing): number {
  return listRate * (model.peakBlendMultiplier ?? 1);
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
    (inputTokens / 1_000_000) * effectiveRate(model.inputPerMTok, model) +
    (outputTokens / 1_000_000) * effectiveRate(model.outputPerMTok, model)
  );
}

function clamp01(value: number, field: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${field} must be between 0 and 1, got ${value}`);
  }
  return value;
}

/** Human labels for user-facing detail strings (never raw slugs). */
const TASK_LABELS: Record<TaskType, string> = {
  chat: "chat",
  "classification-extraction": "classification/extraction",
  summarisation: "summarisation",
  "code-generation": "code generation",
  "rag-qa": "RAG/Q&A",
  agentic: "agentic",
};
const QUALITY_LABELS: Record<QualityRequirement, string> = {
  "must-stay-frontier": "must stay frontier",
  "good-enough": "good enough is fine",
  "cheapest-that-works": "cheapest that works",
};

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


/** Meterline committed-capacity discount: flat 20% off list (brief). */
export const COMMITTED_DISCOUNT = 0.2;

/**
 * Assumed share of requests that are "easy" enough to route to a
 * small tier-1 model (prepared Day 3 decision, applied as default):
 * classification and chat are mostly simple, so 70%; summarisation,
 * RAG and code need the main model more often, so 40%; agentic work
 * is multi-step and quality-critical, so 0%. "Must stay frontier"
 * also forces 0% — the user explicitly refused quality trade-offs.
 * Stated in the UI next to the routing lever; deliberately not 100%,
 * which would just be a downgrade wearing a routing costume.
 */
export const ROUTING_EASY_SHARE: Record<TaskType, number> = {
  chat: 0.7,
  "classification-extraction": 0.7,
  summarisation: 0.4,
  "code-generation": 0.4,
  "rag-qa": 0.4,
  agentic: 0,
};

/** Caching saving for one traffic segment; 0 if no cache rate published. */
function segmentCachingSavingUsd(
  line: WorkloadLine,
  model: ModelPricing,
  share: number,
): number {
  if (
    model.cacheReadPerMTok === undefined ||
    model.cacheReadPerMTok >= model.inputPerMTok
  ) {
    return 0;
  }
  const repeatedTokens =
    line.requestsPerMonth * share * line.avgInputTokens * line.repeatedPrefixShare;
  return (
    (repeatedTokens / 1_000_000) *
    (effectiveRate(model.inputPerMTok, model) -
      effectiveRate(model.cacheReadPerMTok, model))
  );
}

interface LeverStack {
  levers: LeverSaving[];
  optimisedMonthlyCostUsd: number;
  withCommittedMonthlyCostUsd: number;
}

/**
 * Apply routing, caching, batch and committed levers on top of the
 * downgrade, in that order, each on the remainder left by the last.
 *
 * Traffic model after routing: two segments — the easy share on the
 * cheapest tier-1 model, the rest on the recommended model. Caching
 * and batch then price per segment at that segment model's real
 * published rates, so a segment whose provider publishes no cache
 * rate (Mistral Small/Ministral) or no batch discount (DeepSeek,
 * Together) honestly earns $0 from that lever.
 *
 * Caching assumption: the repeated prefix is read from cache at the
 * published cache-read rate. Cache-write cost is excluded as
 * amortised — a stable system prompt is written rarely and read on
 * every request, so at any real volume write cost rounds to noise.
 * Where a provider charges cache storage (Gemini Flash-Lite), that
 * is likewise not modelled; both caveats are stated in the UI/docs.
 */
function computeLeverStack(
  line: WorkloadLine,
  currentMonthlyCostUsd: number,
  downgradeSavingsUsd: number,
  recommendedModel: ModelPricing,
): LeverStack {
  const recommendedCostUsd = monthlyCostUsd(line, recommendedModel);

  // --- Routing -----------------------------------------------------
  const easyShare =
    line.qualityRequirement === "must-stay-frontier"
      ? 0
      : ROUTING_EASY_SHARE[line.taskType];
  const cheapestSmall = MODELS.filter((m) => m.tier === 1)
    .map((model) => ({ model, cost: monthlyCostUsd(line, model) }))
    .sort((a, b) => a.cost - b.cost)[0];
  const routingApplies =
    easyShare > 0 &&
    recommendedModel.tier > 1 &&
    cheapestSmall !== undefined &&
    cheapestSmall.cost < recommendedCostUsd;
  const routingSavingsUsd = routingApplies
    ? easyShare * (recommendedCostUsd - cheapestSmall.cost)
    : 0;

  const segments = routingApplies
    ? [
        { model: recommendedModel, share: 1 - easyShare },
        { model: cheapestSmall.model, share: easyShare },
      ]
    : [{ model: recommendedModel, share: 1 }];

  // --- Caching -----------------------------------------------------
  let cachingSavingsUsd = 0;
  const cacheSkipped: string[] = [];
  for (const segment of segments) {
    const { cacheReadPerMTok, inputPerMTok } = segment.model;
    if (cacheReadPerMTok === undefined || cacheReadPerMTok >= inputPerMTok) {
      if (line.repeatedPrefixShare > 0) cacheSkipped.push(segment.model.name);
      continue;
    }
    cachingSavingsUsd += segmentCachingSavingUsd(
      line,
      segment.model,
      segment.share,
    );
  }

  // --- Batch -------------------------------------------------------
  // Priced on each segment's post-caching remainder: batchable share
  // of what is left, at that model's real batch discount.
  let batchSavingsUsd = 0;
  const batchSkipped: string[] = [];
  for (const segment of segments) {
    const segmentCostUsd = segment.share * monthlyCostUsd(line, segment.model);
    const segmentCacheSavingUsd = segmentCachingSavingUsd(
      line,
      segment.model,
      segment.share,
    );
    if (segment.model.batchDiscount === undefined) {
      if (line.batchableShare > 0) batchSkipped.push(segment.model.name);
      continue;
    }
    batchSavingsUsd +=
      (segmentCostUsd - segmentCacheSavingUsd) *
      line.batchableShare *
      segment.model.batchDiscount;
  }

  const optimisedMonthlyCostUsd =
    currentMonthlyCostUsd -
    downgradeSavingsUsd -
    routingSavingsUsd -
    cachingSavingsUsd -
    batchSavingsUsd;
  const committedSavingsUsd = optimisedMonthlyCostUsd * COMMITTED_DISCOUNT;

  const pct = (share: number) => `${Math.round(share * 100)}%`;
  const levers: LeverSaving[] = [
    {
      lever: "downgrade",
      label: "Model downgrade",
      monthlySavingsUsd: downgradeSavingsUsd,
      detail:
        downgradeSavingsUsd > 0
          ? `Cheapest model meeting the quality bar (${recommendedModel.name}) instead of the current model.`
          : currentMonthlyCostUsd === 0
            ? "No volume on this line, so nothing to downgrade."
            : "Already on the cheapest model meeting the quality bar.",
    },
    {
      lever: "routing",
      label: "Routing easy requests",
      monthlySavingsUsd: routingSavingsUsd,
      detail: routingApplies
        ? `Assumes ${pct(easyShare)} of ${TASK_LABELS[line.taskType]} requests are easy and route to ${cheapestSmall.model.name} (tier 1); the rest stay on ${recommendedModel.name}.`
        : line.qualityRequirement === "must-stay-frontier"
          ? "Not applied: you required frontier quality for every request."
          : recommendedModel.tier === 1
            ? "Not applied: the recommended model is already tier 1."
            : easyShare === 0
              ? `Not applied: no easy share assumed for ${TASK_LABELS[line.taskType]}.`
              : "Not applied: no cheaper tier-1 model for this token mix.",
    },
    {
      lever: "caching",
      label: "Prompt caching",
      monthlySavingsUsd: cachingSavingsUsd,
      detail:
        line.repeatedPrefixShare === 0
          ? "No repeated prefix, so nothing to cache."
          : `Repeated prefix (${pct(line.repeatedPrefixShare)} of input) billed at the published cache-read rate instead of full input price.` +
            (cacheSkipped.length > 0
              ? ` No cache rate published for ${cacheSkipped.join(", ")}, so that traffic earns $0 here.`
              : ""),
    },
    {
      lever: "batch",
      label: "Batch pricing",
      monthlySavingsUsd: batchSavingsUsd,
      detail:
        line.batchableShare === 0
          ? "No requests can wait up to 24h, so no batch discount."
          : `${pct(line.batchableShare)} of requests at each model's published batch discount, applied to the post-caching remainder.` +
            (batchSkipped.length > 0
              ? ` No batch discount published for ${batchSkipped.join(", ")}, so that traffic earns $0 here.`
              : ""),
    },
    {
      lever: "committed",
      label: "Meterline committed capacity",
      monthlySavingsUsd: committedSavingsUsd,
      detail:
        "Flat 20% off the optimised remainder (Meterline committed-use pricing, per the brief). Shown separately: this saving needs Meterline, the four above do not.",
    },
  ];

  return {
    levers,
    optimisedMonthlyCostUsd,
    withCommittedMonthlyCostUsd: optimisedMonthlyCostUsd - committedSavingsUsd,
  };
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

  const downgradeApplies =
    cheapestResponsible !== undefined &&
    cheapestResponsible.monthlyCostUsd < currentMonthlyCostUsd;
  const recommendedModel = downgradeApplies
    ? cheapestResponsible.model
    : currentModel;
  const stack = computeLeverStack(
    line,
    currentMonthlyCostUsd,
    downgradeApplies
      ? currentMonthlyCostUsd - cheapestResponsible.monthlyCostUsd
      : 0,
    recommendedModel,
  );

  const breakdown: LineCostBreakdown = {
    lineId: line.id,
    currentModel,
    currentMonthlyCostUsd,
    alternatives: alternatives.filter((a) => a.meetsQualityBar).slice(0, 3),
    recommendedModel,
    levers: stack.levers,
    optimisedMonthlyCostUsd: stack.optimisedMonthlyCostUsd,
    withCommittedMonthlyCostUsd: stack.withCommittedMonthlyCostUsd,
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
        `which meets the tier-${minTier} bar for ${TASK_LABELS[line.taskType]} ` +
        `(${QUALITY_LABELS[line.qualityRequirement]}), at a lower list price than ${currentModel.name}` +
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
  const sum = (pick: (l: LineCostBreakdown) => number) =>
    analysed.reduce((total, l) => total + pick(l), 0);

  const currentMonthlyCostUsd = sum((l) => l.currentMonthlyCostUsd);
  const optimisedMonthlyCostUsd = sum((l) => l.optimisedMonthlyCostUsd);
  const withCommittedMonthlyCostUsd = sum(
    (l) => l.withCommittedMonthlyCostUsd,
  );

  // Per-lever totals in application order. Labels/details are taken
  // from the first line (details are per-line; totals need a label).
  const leverTotals: LeverSaving[] = (
    analysed[0]?.levers ?? []
  ).map((lever, index) => ({
    lever: lever.lever,
    label: lever.label,
    monthlySavingsUsd: sum((l) => l.levers[index].monthlySavingsUsd),
    detail: lever.detail,
  }));

  const committedMonthlySavingsUsd =
    optimisedMonthlyCostUsd - withCommittedMonthlyCostUsd;
  const monthlySavingsUsd = currentMonthlyCostUsd - withCommittedMonthlyCostUsd;
  return {
    lines: analysed,
    currentMonthlyCostUsd,
    optimisedMonthlyCostUsd,
    withCommittedMonthlyCostUsd,
    leverTotals,
    selfServeMonthlySavingsUsd:
      currentMonthlyCostUsd - optimisedMonthlyCostUsd,
    committedMonthlySavingsUsd,
    monthlySavingsUsd,
    annualSavingsUsd: monthlySavingsUsd * 12,
  };
}
