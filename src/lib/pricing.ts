import type { ModelPricing, ProviderId } from "./types";

/**
 * Published list prices, USD per 1M tokens, checked 2026-12-21 and
 * re-verified 2026-12-26 against each provider's official pricing page. Every figure traces to
 * PRICING_SOURCES.md at the repo root — if a price here changes, update
 * that file in the same commit.
 *
 * Conventions:
 * - Standard (interactive) tier; short-context rate where a provider
 *   tiers by prompt length, with the caveat in `note`.
 * - DeepSeek publishes peak/off-peak rates (peak = 2x off-peak,
 *   Mon-Fri 01:00-04:00 and 06:00-10:00 UTC = 35 of 168 weekly
 *   hours). Stored rates are off-peak; the engine prices DeepSeek at
 *   a blended 1.208x (= 1 + 35/168) assuming traffic spread evenly
 *   across the week, via `peakBlendMultiplier`. Pricing at pure
 *   off-peak would overstate savings whenever DeepSeek is the
 *   recommendation; pricing at pure peak would overstate current
 *   cost for existing DeepSeek users. The blend is the honest middle
 *   and is stated wherever DeepSeek figures appear.
 * - Gemini 3.8 Flash doubles on 2027-01-01; stored price is the rate in
 *   force during the submission week, flagged in `note`.
 */
export const PRICING_CHECKED_ON = "2026-12-26";

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google (Gemini)",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  together: "Together AI (open-weight)",
};

export const MODELS: ModelPricing[] = [
  // ---- OpenAI -------------------------------------------------------------
  // Current GPT-6 lineup on the official pricing page (short-context
  // standard rates; long-context rates are 2x input / 1.5x output).
  // Batch API (24-hour window) rates are exactly half of standard on
  // the official pricing page, so batchDiscount is 0.5. Background
  // requests are a separate, smaller discount (30% off for 2-hour,
  // 40% off for 8-hour completion) and are not what the batch lever
  // models, since batchableShare means "can wait up to 24h".
  {
    id: "openai/gpt-6.3-astra",
    provider: "openai",
    name: "GPT-6.3 Astra",
    tier: 3,
    inputPerMTok: 8.0,
    outputPerMTok: 40.0,
    cacheReadPerMTok: 0.4,
    cacheWritePerMTok: 10.0,
    batchDiscount: 0.5,
    note: "Flagship. Long-context rate $16 / $60. Cache write is the 30-minute rate.",
  },
  {
    id: "openai/gpt-6.2-sol",
    provider: "openai",
    name: "GPT-6.2 Sol",
    tier: 3,
    inputPerMTok: 2.0,
    outputPerMTok: 10.0,
    cacheReadPerMTok: 0.1,
    cacheWritePerMTok: 2.5,
    batchDiscount: 0.5,
    note: "Long-context rate $4 / $15. Cache write is the 30-minute rate.",
  },
  {
    id: "openai/gpt-6.1-terra",
    provider: "openai",
    name: "GPT-6.1 Terra",
    tier: 2,
    inputPerMTok: 1.0,
    outputPerMTok: 5.0,
    cacheReadPerMTok: 0.05,
    cacheWritePerMTok: 1.25,
    batchDiscount: 0.5,
    note: "Mid-tier. Long-context rate $2 / $7.50.",
  },
  {
    id: "openai/gpt-6-luna",
    provider: "openai",
    name: "GPT-6 Luna",
    tier: 1,
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
    cacheReadPerMTok: 0.01,
    cacheWritePerMTok: 0.125,
    batchDiscount: 0.5,
    note: "Smallest. Long-context rate $0.20 / $0.75.",
  },

  // ---- Anthropic ----------------------------------------------------------
  {
    id: "anthropic/claude-fable-5.2",
    provider: "anthropic",
    name: "Claude Fable 5.2",
    tier: 3,
    inputPerMTok: 8.0,
    outputPerMTok: 40.0,
    cacheReadPerMTok: 0.2,
    cacheWritePerMTok: 10.0,
    batchDiscount: 0.5,
    note: "Flagship. Cache write shown is the 5-minute rate (1.25x input); 1-hour writes are 2x input.",
  },
  {
    id: "anthropic/claude-opus-5.5",
    provider: "anthropic",
    name: "Claude Opus 5.5",
    tier: 3,
    inputPerMTok: 4.0,
    outputPerMTok: 20.0,
    cacheReadPerMTok: 0.2,
    cacheWritePerMTok: 5.0,
    batchDiscount: 0.5,
    note: "Cache write shown is the 5-minute rate (1.25x input); 1-hour writes are 2x input.",
  },
  {
    id: "anthropic/claude-sonnet-5.5",
    provider: "anthropic",
    name: "Claude Sonnet 5.5",
    tier: 2,
    inputPerMTok: 2.0,
    outputPerMTok: 10.0,
    cacheReadPerMTok: 0.1,
    cacheWritePerMTok: 2.5,
    batchDiscount: 0.5,
    note: "Cache write shown is the 5-minute rate (1.25x input); 1-hour writes are 2x input.",
  },
  {
    id: "anthropic/claude-haiku-5.5",
    provider: "anthropic",
    name: "Claude Haiku 5.5",
    tier: 1,
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
    cacheReadPerMTok: 0.01,
    cacheWritePerMTok: 0.125,
    batchDiscount: 0.5,
    note: "Rate for prompts up to 100K tokens; longer prompts bill 5x ($0.50 / $2.50).",
  },

  // ---- Google (Gemini) ----------------------------------------------------
  {
    id: "google/gemini-4-carbon",
    provider: "google",
    name: "Gemini 4 Carbon",
    tier: 3,
    inputPerMTok: 4.0,
    outputPerMTok: 20.0,
    cacheReadPerMTok: 0.2,
    batchDiscount: 0.5,
    note: "Implicit caching only.",
  },
  {
    id: "google/gemini-4-hydrogen",
    provider: "google",
    name: "Gemini 4 Hydrogen",
    tier: 2,
    inputPerMTok: 1.5,
    outputPerMTok: 7.5,
    cacheReadPerMTok: 0.075,
    batchDiscount: 0.5,
    note: "Implicit caching only.",
  },
  {
    id: "google/gemini-3.8-flash",
    provider: "google",
    name: "Gemini 3.8 Flash",
    tier: 2,
    inputPerMTok: 0.75,
    outputPerMTok: 3.75,
    cacheReadPerMTok: 0.075,
    batchDiscount: 0.5,
    note: "Introductory rate: doubles to $1.50 / $7.50 on 2027-01-01. Cache storage charged per hour; not modelled.",
  },
  {
    id: "google/gemini-3.5-flash-lite",
    provider: "google",
    name: "Gemini 3.5 Flash-Lite",
    tier: 1,
    inputPerMTok: 0.3,
    outputPerMTok: 2.5,
    cacheReadPerMTok: 0.03,
    batchDiscount: 0.5,
    note: "Context caching also charges storage per hour; not modelled yet.",
  },

  // ---- Mistral ------------------------------------------------------------
  {
    id: "mistral/mistral-large-4",
    provider: "mistral",
    name: "Mistral Large 4",
    tier: 2,
    inputPerMTok: 0.7,
    outputPerMTok: 2.1,
    cacheReadPerMTok: 0.07,
    batchDiscount: 0.5,
  },
  {
    id: "mistral/mistral-small-4",
    provider: "mistral",
    name: "Mistral Small 4",
    tier: 1,
    inputPerMTok: 0.15,
    outputPerMTok: 0.6,
    batchDiscount: 0.5,
    note: "No cached-input rate listed on Mistral's pricing page.",
  },
  {
    id: "mistral/ministral-3-3b",
    provider: "mistral",
    name: "Ministral 3 (3B)",
    tier: 1,
    inputPerMTok: 0.1,
    outputPerMTok: 0.1,
    batchDiscount: 0.5,
    note: "No cached-input rate listed on Mistral's pricing page.",
  },

  // ---- DeepSeek -----------------------------------------------------------
  // DeepSeek's current API lineup is two models. Off-peak rates stored;
  // peak (Mon–Fri 01:00–04:00 and 06:00–10:00 UTC) is exactly 2x.
  {
    id: "deepseek/deepseek-v4-pro",
    provider: "deepseek",
    name: "DeepSeek V4 Pro",
    tier: 2,
    inputPerMTok: 0.66,
    outputPerMTok: 1.98,
    cacheReadPerMTok: 0.022,
    peakBlendMultiplier: 1 + 35 / 168,
    note: "Off-peak list rate; engine blends peak (2x, 35h/week) to ~1.208x. No batch API discount published.",
  },
  {
    id: "deepseek/deepseek-v4.1-flash",
    provider: "deepseek",
    name: "DeepSeek V4.1 Flash",
    tier: 1,
    inputPerMTok: 0.15,
    outputPerMTok: 0.6,
    cacheReadPerMTok: 0.003,
    peakBlendMultiplier: 1 + 35 / 168,
    note: "Off-peak list rate; engine blends peak (2x, 35h/week) to ~1.208x. No batch API discount published.",
  },

  // ---- Open-weight via Together AI ---------------------------------------
  // Together's current serverless open-weight lineup. Batch discount on
  // Together applies only to selected listed models, so no batchDiscount
  // is stored for these — claiming 50% would overstate savings.
  {
    id: "together/kimi-k3",
    provider: "together",
    name: "Kimi K3 (Together)",
    tier: 3,
    inputPerMTok: 3.0,
    outputPerMTok: 15.0,
    cacheReadPerMTok: 0.3,
    note: "Open-weight flagship. Batch discount only on selected Together models; not assumed here.",
  },
  {
    id: "together/kimi-k3.1-pro",
    provider: "together",
    name: "Kimi K3.1 Pro (Together)",
    tier: 2,
    inputPerMTok: 2.0,
    outputPerMTok: 10.0,
    cacheReadPerMTok: 0.2,
    note: "Open-weight mid-tier. Batch discount not assumed (selected models only).",
  },
  {
    id: "together/glm-5.3-flash",
    provider: "together",
    name: "GLM-5.3-Flash (Together)",
    tier: 1,
    inputPerMTok: 0.15,
    outputPerMTok: 0.5,
    cacheReadPerMTok: 0.03,
    note: "Open-weight small. Batch discount not assumed (selected models only).",
  },
];

const BY_ID = new Map(MODELS.map((m) => [m.id, m]));

export function getModel(id: string): ModelPricing {
  const model = BY_ID.get(id);
  if (!model) throw new Error(`Unknown model id: ${id}`);
  return model;
}
