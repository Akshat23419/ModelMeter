import { randomBytes } from "node:crypto";
import { deflateSync, inflateSync } from "node:zlib";
import { analyseWorkload } from "./cost-engine";
import { validateIntakeOutput } from "./intake";
import type { WorkloadLine } from "./types";

/**
 * Shareable public reports (Day 5, brief feature 6).
 *
 * A report is an unguessable id pointing at a workload + its computed
 * summary, stored server-side. The public payload is built field by
 * field from the workload and engine output ONLY — lead data (email,
 * company, role, spend band) lives in a separate record and is never
 * copied into a report, so a shared link cannot leak it. That
 * separation is structural, not a filter that could be forgotten,
 * and it is covered by tests.
 */

export interface PublicReportLine {
  label: string;
  currentModelId: string;
  currentModelName: string;
  recommendedModelName: string;
  requestsPerMonth: number;
  taskType: WorkloadLine["taskType"];
  currentMonthlyCostUsd: number;
  optimisedMonthlyCostUsd: number;
  withCommittedMonthlyCostUsd: number;
  monthlySavingsUsd: number;
}

export interface PublicReport {
  id: string;
  createdAt: string;
  /** Sanitised workload lines (no lead fields exist on this type). */
  lines: Array<Omit<WorkloadLine, "id">>;
  summary: {
    currentMonthlyCostUsd: number;
    optimisedMonthlyCostUsd: number;
    withCommittedMonthlyCostUsd: number;
    monthlySavingsUsd: number;
    annualSavingsUsd: number;
    leverTotals: Array<{ lever: string; label: string; monthlySavingsUsd: number }>;
    perLine: PublicReportLine[];
  };
}

/** 128 bits of randomness, URL-safe: links are unguessable, not sequential. */
export function createReportId(): string {
  return randomBytes(16).toString("base64url");
}

/**
 * Build the public payload from untrusted workload JSON. Reuses the
 * Day 4 schema validation (catalogue models, enums, numeric ranges,
 * max 10 lines) and recomputes every number server-side with the
 * deterministic engine — client-sent totals are never trusted.
 * Any extra fields in the payload (email, company, …) are dropped.
 */
export function buildPublicReport(
  payload: unknown,
  id: string = createReportId(),
  now: Date = new Date(),
): PublicReport {
  const extracted = validateIntakeOutput(payload);
  const lines: WorkloadLine[] = extracted.map(({ inferredFields, ...line }, i) => {
    void inferredFields;
    return { ...line, id: `line-${i}` };
  });
  // A label is user free-text shown publicly: strip anything that
  // looks like an email address so lead identity cannot leak via it.
  for (const line of lines) {
    line.label = line.label.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[removed]").trim() || "Workload";
  }
  const report = analyseWorkload(lines);
  return {
    id,
    createdAt: now.toISOString(),
    lines: lines.map(({ id: _id, ...rest }) => {
      void _id;
      return rest;
    }),
    summary: {
      currentMonthlyCostUsd: report.currentMonthlyCostUsd,
      optimisedMonthlyCostUsd: report.optimisedMonthlyCostUsd,
      withCommittedMonthlyCostUsd: report.withCommittedMonthlyCostUsd,
      monthlySavingsUsd: report.monthlySavingsUsd,
      annualSavingsUsd: report.annualSavingsUsd,
      leverTotals: report.leverTotals.map((l) => ({
        lever: l.lever,
        label: l.label,
        monthlySavingsUsd: l.monthlySavingsUsd,
      })),
      perLine: report.lines.map((l, i) => ({
        label: lines[i].label,
        currentModelId: l.currentModel.id,
        currentModelName: l.currentModel.name,
        recommendedModelName: l.recommendedModel.name,
        requestsPerMonth: lines[i].requestsPerMonth,
        taskType: lines[i].taskType,
        currentMonthlyCostUsd: l.currentMonthlyCostUsd,
        optimisedMonthlyCostUsd: l.optimisedMonthlyCostUsd,
        withCommittedMonthlyCostUsd: l.withCommittedMonthlyCostUsd,
        monthlySavingsUsd:
          l.currentMonthlyCostUsd - l.withCommittedMonthlyCostUsd,
      })),
    },
  };
}

const LEAD_FIELD_NAMES = new Set([
  "email",
  "company",
  "role",
  "spendBand",
  "spend_band",
  "intent",
]);

/**
 * Defence in depth for anything read back from storage: recursively
 * strip lead-shaped keys before a report is rendered or serialised
 * publicly, even if a future bug wrote them into the record.
 */
export function stripLeadFields<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripLeadFields) as T;
  if (typeof value === "object" && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (!LEAD_FIELD_NAMES.has(key)) out[key] = stripLeadFields(v);
    }
    return out as T;
  }
  return value;
}

/**
 * Stateless share tokens (Day 6 evening fix).
 *
 * The zero-config in-memory fallback cannot serve a share link on a
 * serverless deploy: the POST and the later GET can land on
 * different instances, so the link 404s even though creation
 * succeeded. When Supabase is not configured, the report id is
 * therefore a self-contained token instead: the validated workload
 * lines (never lead data — that type has no such fields) plus a
 * random nonce, deflated and base64url-encoded. Decoding re-runs
 * the same schema validation and recomputes every number with the
 * deterministic engine, so a hand-edited token can only ever show
 * real math for whatever workload it encodes — it cannot claim
 * savings the engine did not compute. With Supabase configured,
 * short stored ids are used as before and tokens still decode.
 */
export const REPORT_TOKEN_PREFIX = "v1_";
const MAX_TOKEN_LENGTH = 8192;
const MAX_TOKEN_PAYLOAD_BYTES = 64 * 1024;

export function encodeReportToken(report: PublicReport): string {
  const payload = JSON.stringify({
    v: 1,
    c: report.createdAt,
    n: createReportId(),
    l: report.lines,
  });
  return REPORT_TOKEN_PREFIX + deflateSync(payload).toString("base64url");
}

export function isReportToken(id: string): boolean {
  return id.startsWith(REPORT_TOKEN_PREFIX);
}

/** Decode a stateless token, or null if it is not a valid one. */
export function decodeReportToken(id: string): PublicReport | null {
  if (!isReportToken(id) || id.length > MAX_TOKEN_LENGTH) return null;
  try {
    const raw = inflateSync(
      Buffer.from(id.slice(REPORT_TOKEN_PREFIX.length), "base64url"),
      { maxOutputLength: MAX_TOKEN_PAYLOAD_BYTES },
    ).toString("utf8");
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { v, c, l } = parsed as { v?: unknown; c?: unknown; l?: unknown };
    if (v !== 1 || typeof c !== "string" || Number.isNaN(Date.parse(c))) {
      return null;
    }
    // Re-validates the lines (dropping anything lead-shaped) and
    // recomputes the summary; throws on an invalid workload.
    return buildPublicReport({ lines: l }, id, new Date(c));
  } catch {
    return null;
  }
}
