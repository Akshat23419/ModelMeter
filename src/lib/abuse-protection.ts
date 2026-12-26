/**
 * Abuse protection for the LLM intake endpoint (Day 4, brief feature 5).
 *
 * Three layers, all enforced server-side before any provider call:
 *  1. Max input length (MAX_DESCRIPTION_CHARS in intake.ts).
 *  2. Per-IP rate limit (this file): fixed allowance per rolling hour.
 *  3. Hard daily spend cap: every call reserves its worst-case cost
 *     against a $5/day budget BEFORE the provider is called, so a
 *     visitor can never run the key past the cap. When the cap is hit
 *     the endpoint returns 429 and the UI falls back to the manual
 *     form — the calculator keeps working with AI off.
 *
 * Honest limitation: state is in-memory, i.e. per server instance.
 * On a single-instance deploy (or one warm serverless container) the
 * cap is exact; across many instances each instance enforces its own
 * budget, so worst-case spend is cap x instances. Production fix is a
 * shared store (Upstash Redis / Vercel KV) with the same interface —
 * deliberately not a dependency for a 6-day MVP. The provider-side
 * hard limit on the API key itself is the final backstop and should
 * also be set to $5/day in the provider dashboard.
 */

export const RATE_LIMIT_PER_HOUR = 10;
export const DAILY_CAP_USD = 5;

export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private readonly limit = RATE_LIMIT_PER_HOUR,
    private readonly windowMs = 60 * 60 * 1000,
  ) {}

  /** Returns retry-after seconds when limited, else null (and records). */
  check(key: string, now = Date.now()): number | null {
    const recent = (this.hits.get(key) ?? []).filter(
      (t) => now - t < this.windowMs,
    );
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000));
    }
    recent.push(now);
    this.hits.set(key, recent);
    // Bound memory: drop keys whose window has fully expired.
    if (this.hits.size > 10_000) {
      for (const [k, v] of this.hits) {
        if (v.every((t) => now - t >= this.windowMs)) this.hits.delete(k);
      }
    }
    return null;
  }
}

export class DailyBudget {
  private day = "";
  private spentUsd = 0;
  constructor(private readonly capUsd = DAILY_CAP_USD) {}

  private rollDay(now: Date) {
    const today = now.toISOString().slice(0, 10); // UTC day
    if (today !== this.day) {
      this.day = today;
      this.spentUsd = 0;
    }
  }

  /**
   * Reserve worst-case cost before calling the provider. Returns false
   * when the reservation would exceed the cap (caller must not call).
   * Reservations are not refunded on provider failure — a timed-out
   * call may still have been billed, and the cap must stay hard.
   */
  reserve(costUsd: number, now = new Date()): boolean {
    this.rollDay(now);
    if (!(costUsd >= 0) || this.spentUsd + costUsd > this.capUsd) return false;
    this.spentUsd += costUsd;
    return true;
  }

  /** Refund the unused part of a reservation once usage is known. */
  settle(reservedUsd: number, actualUsd: number, now = new Date()) {
    this.rollDay(now);
    const refund = Math.max(0, reservedUsd - Math.max(0, actualUsd));
    this.spentUsd = Math.max(0, this.spentUsd - refund);
  }

  get spent(): number {
    return this.spentUsd;
  }
}

/**
 * Worst-case cost of one intake call, from character count. Input
 * tokens are over-estimated (3 chars/token + fixed prompt allowance)
 * and output is the hard max_tokens cap, so the reservation always
 * covers the real bill at the configured per-token prices.
 */
export function estimateCallCostUsd(opts: {
  descriptionChars: number;
  promptAllowanceTokens?: number;
  maxOutputTokens: number;
  inputUsdPerMTok: number;
  outputUsdPerMTok: number;
}): number {
  const inputTokens =
    Math.ceil(opts.descriptionChars / 3) + (opts.promptAllowanceTokens ?? 1_200);
  return (
    (inputTokens / 1_000_000) * opts.inputUsdPerMTok +
    (opts.maxOutputTokens / 1_000_000) * opts.outputUsdPerMTok
  );
}

/**
 * Actual spend to settle a reservation against, when a request may
 * have taken a fallback retry (Day 6). The route reserves the
 * worst-case cost of every attempt up front, so the cap is hard
 * before the first call. On success only the successful call is
 * settled down to its real usage; each failed attempt stays counted
 * at its full worst-case reservation, because a timed-out attempt
 * may still have been billed. With no retry this is just the real
 * usage — the unused retry reservation is refunded by settle(), so
 * a single-attempt request is never double-counted.
 */
export function settlementActualUsd(opts: {
  perAttemptReservedUsd: number;
  attemptsUsed: number;
  successfulCallActualUsd: number;
}): number {
  const nonNegative = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
  const attemptsUsed = Number.isFinite(opts.attemptsUsed)
    ? Math.max(1, Math.floor(opts.attemptsUsed))
    : 1;
  return (
    (attemptsUsed - 1) * nonNegative(opts.perAttemptReservedUsd) +
    nonNegative(opts.successfulCallActualUsd)
  );
}

/** Process-wide singletons for the route handlers. */
export const intakeRateLimiter = new RateLimiter();
/** Day 5: lead capture and share-link creation get their own buckets. */
export const leadRateLimiter = new RateLimiter(10);
export const reportRateLimiter = new RateLimiter(30);

/** Client IP behind the platform proxy (first x-forwarded-for entry). */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

function configuredCapUsd(): number {
  const raw = Number(process.env.LLM_DAILY_CAP_USD);
  // Env may lower the cap, never raise it past the brief's $5/day.
  return Number.isFinite(raw) && raw > 0
    ? Math.min(raw, DAILY_CAP_USD)
    : DAILY_CAP_USD;
}
export const intakeDailyBudget = new DailyBudget(configuredCapUsd());
