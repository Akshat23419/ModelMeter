import { randomBytes } from "node:crypto";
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
