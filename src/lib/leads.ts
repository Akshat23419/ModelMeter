/**
 * Lead capture contract (Day 5, brief feature 5).
 *
 * A lead is captured only AFTER results are shown: email (required),
 * company / role / monthly-spend band (optional), plus why they signed
 * up — get the report by email, talk to Meterline about high savings,
 * or price-drop alerts when already efficient. Validation is
 * server-side; the client form is a convenience, never the gate.
 * Leads are never exposed through any public endpoint.
 */

export const SPEND_BANDS = [
  "under-100",
  "100-1000",
  "1000-10000",
  "10000-plus",
  "not-sure",
] as const;
export type SpendBand = (typeof SPEND_BANDS)[number];

export const SPEND_BAND_LABELS: Record<SpendBand, string> = {
  "under-100": "Under $100/mo",
  "100-1000": "$100–$1,000/mo",
  "1000-10000": "$1,000–$10,000/mo",
  "10000-plus": "$10,000+/mo",
  "not-sure": "Not sure",
};

export const LEAD_INTENTS = ["report", "meterline-call", "price-drop"] as const;
export type LeadIntent = (typeof LEAD_INTENTS)[number];

export interface LeadInput {
  email: string;
  company?: string;
  role?: string;
  spendBand?: SpendBand;
  intent: LeadIntent;
  /** Shareable report this lead came from, if any. */
  reportId?: string;
}

export class LeadValidationError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(`Invalid lead: ${issues.join("; ")}`);
    this.name = "LeadValidationError";
    this.issues = issues;
  }
}

// Deliberately pragmatic: one @, a dot in the domain, no spaces.
// Deliverability is proven by the transactional email, not regex.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Stored ids are 22 chars; stateless share tokens (lib/reports.ts)
// are longer, hence the generous cap. Charset stays URL-safe only.
export const REPORT_ID_RE = /^[A-Za-z0-9_-]{16,8192}$/;

function optionalText(
  issues: string[],
  field: string,
  value: unknown,
  max: number,
): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    issues.push(`${field} must be text`);
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    issues.push(`${field} must be at most ${max} characters`);
    return undefined;
  }
  return trimmed || undefined;
}

/** Validate untrusted lead JSON. Unknown fields are dropped, never stored. */
export function validateLead(payload: unknown): LeadInput {
  const issues: string[] = [];
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new LeadValidationError(["body must be a JSON object"]);
  }
  const raw = payload as Record<string, unknown>;

  const email =
    typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email) || email.length > 254) {
    issues.push("email must be a valid email address");
  }

  const company = optionalText(issues, "company", raw.company, 120);
  const role = optionalText(issues, "role", raw.role, 120);

  let spendBand: SpendBand | undefined;
  if (raw.spendBand !== undefined && raw.spendBand !== null && raw.spendBand !== "") {
    if (SPEND_BANDS.includes(raw.spendBand as SpendBand)) {
      spendBand = raw.spendBand as SpendBand;
    } else {
      issues.push("spendBand is not a known band");
    }
  }

  let intent: LeadIntent = "report";
  if (raw.intent !== undefined) {
    if (LEAD_INTENTS.includes(raw.intent as LeadIntent)) {
      intent = raw.intent as LeadIntent;
    } else {
      issues.push("intent is not a known value");
    }
  }

  let reportId: string | undefined;
  if (raw.reportId !== undefined && raw.reportId !== null && raw.reportId !== "") {
    if (typeof raw.reportId === "string" && REPORT_ID_RE.test(raw.reportId)) {
      reportId = raw.reportId;
    } else {
      issues.push("reportId is malformed");
    }
  }

  if (issues.length > 0) throw new LeadValidationError(issues);
  return { email, company, role, spendBand, intent, reportId };
}
