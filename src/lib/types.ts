/**
 * Shared types for ModelMeter.
 *
 * Everything in the cost engine is deterministic arithmetic over these
 * types. The only place an LLM will ever be used (Day 4) is turning a
 * plain-English description into `WorkloadLine[]` — never the math.
 */

export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "mistral"
  | "deepseek"
  | "together";

export type TaskType =
  | "chat"
  | "classification-extraction"
  | "summarisation"
  | "code-generation"
  | "rag-qa"
  | "agentic";

/** What the user says about quality for one workload line. */
export type QualityRequirement =
  | "must-stay-frontier"
  | "good-enough"
  | "cheapest-that-works";

/**
 * Coarse capability tier used for downgrade recommendations.
 * 3 = frontier, 2 = strong mid-tier, 1 = small/efficient.
 * Per-task justification lives in MODEL_TIERS.md (Day 6); the numbers
 * here are the machine-readable version of that document.
 */
export type QualityTier = 1 | 2 | 3;

export interface ModelPricing {
  /** Stable id used in URLs and saved reports, e.g. "openai/gpt-6.3-astra". */
  id: string;
  provider: ProviderId;
  /** Display name, e.g. "GPT-6.3 Astra". */
  name: string;
  tier: QualityTier;
  /** USD per 1M input tokens (standard, short-context where tiered). */
  inputPerMTok: number;
  /** USD per 1M output tokens. */
  outputPerMTok: number;
  /** USD per 1M cached-input tokens read from prompt cache, if offered. */
  cacheReadPerMTok?: number;
  /** USD per 1M tokens to write the prompt cache, if charged separately. */
  cacheWritePerMTok?: number;
  /**
   * Batch API discount as a fraction of standard price that is *removed*,
   * e.g. 0.5 means batch costs half. Undefined = no batch offering found.
   */
  batchDiscount?: number;
  /**
   * Multiplier applied to stored rates to get the effective rate the
   * engine prices with. Only DeepSeek needs this: stored rates are
   * off-peak, peak is 2x for 35 of 168 weekly hours, so uniform
   * traffic blends to 1 + 35/168 ≈ 1.208x. See pricing.ts.
   */
  peakBlendMultiplier?: number;
  /** Free-form caveat shown next to the model (price steps, deprecations…). */
  note?: string;
}

/** One line of a user's LLM workload, e.g. "support bot on GPT-6.3 Astra". */
export interface WorkloadLine {
  id: string;
  label: string;
  /** ModelPricing.id of the model they use today. */
  currentModelId: string;
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  /** 0–1: share of input tokens that are a repeated prefix (system prompt…). */
  repeatedPrefixShare: number;
  /** 0–1: share of requests that can wait up to 24h (batch-eligible). */
  batchableShare: number;
}

/** One responsible downgrade option for a workload line. */
export interface DowngradeOption {
  model: ModelPricing;
  monthlyCostUsd: number;
  monthlySavingsUsd: number;
  reason: string;
}

/**
 * Savings levers, in the order the engine applies them (Day 3).
 * Each lever discounts only cost earlier levers have not already
 * removed, so the five savings figures sum exactly to total savings —
 * that identity is the no-double-counting proof, and it is tested.
 */
export type LeverId =
  | "downgrade"
  | "routing"
  | "caching"
  | "batch"
  | "committed";

export interface LeverSaving {
  lever: LeverId;
  label: string;
  monthlySavingsUsd: number;
  /** One-sentence, auditable explanation of how the figure was got. */
  detail: string;
}

export interface LineCostBreakdown {
  lineId: string;
  currentModel: ModelPricing;
  currentMonthlyCostUsd: number;
  /**
   * Cheapest model meeting the quality bar across ALL providers, if
   * cheaper than current. May mean switching provider.
   */
  downgrade?: DowngradeOption;
  /**
   * Cheapest model meeting the quality bar within the user's CURRENT
   * provider (no migration), present only when it differs from the
   * overall `downgrade` pick and is cheaper than the current model.
   *
   * Akshat's product decision (2026-12-21): switching providers has a
   * real migration cost (new API keys, SDK/prompt re-validation, new
   * billing/limits), so results present BOTH options with the
   * difference — quality tier (accuracy proxy), monthly cost, and the
   * savings given up by staying — and let the user choose.
   */
  sameProviderAlternative?: DowngradeOption & {
    /** How much more per month staying costs vs. the overall pick (>= 0). */
    extraMonthlyCostVsOverallUsd: number;
    /** Savings forgone by staying vs. switching (>= 0, same magnitude). */
    savingsShortfallVsOverallUsd: number;
  };
  /** Top three models meeting the quality bar, cheapest first. */
  alternatives: Array<{
    model: ModelPricing;
    monthlyCostUsd: number;
    meetsQualityBar: boolean;
  }>;
  /**
   * Model the lever stack prices against: the cheapest-overall
   * downgrade pick, or the current model when no downgrade is
   * responsible. (Stay-put option above is the downgrade-only
   * comparison; routing/caching/batch would apply to it similarly.)
   */
  recommendedModel: ModelPricing;
  /** All five levers in application order; savings sum to the total. */
  levers: LeverSaving[];
  /**
   * Monthly cost after downgrade + routing + caching + batch — the
   * savings anyone can get without Meterline.
   */
  optimisedMonthlyCostUsd: number;
  /**
   * Optimised cost with Meterline committed capacity (flat 20% off
   * the remainder). Kept as its own figure, not folded into
   * `optimisedMonthlyCostUsd`, so self-serve savings and
   * Meterline-dependent savings stay honestly separated.
   */
  withCommittedMonthlyCostUsd: number;
}

export interface WorkloadReport {
  lines: LineCostBreakdown[];
  currentMonthlyCostUsd: number;
  /** After downgrade/routing/caching/batch, before committed capacity. */
  optimisedMonthlyCostUsd: number;
  /** Optimised cost with Meterline's flat 20% committed discount. */
  withCommittedMonthlyCostUsd: number;
  /** Per-lever totals across all lines, in application order. */
  leverTotals: LeverSaving[];
  /** Savings from the four self-serve levers (excludes committed). */
  selfServeMonthlySavingsUsd: number;
  /** Savings from Meterline committed capacity alone. */
  committedMonthlySavingsUsd: number;
  /** Total monthly savings including committed capacity. */
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
}
