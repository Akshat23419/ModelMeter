import { formatUsd } from "./format";
import type { PublicReport } from "./reports";

/**
 * Transactional email (Day 5, brief feature 5) via the Resend API
 * with plain fetch — no SDK dependency. Configured by
 * RESEND_API_KEY + RESEND_FROM (a sender on a domain verified in
 * Resend). Without a key this is a graceful no-op: the lead is
 * still saved, the API response says email was not sent, and the
 * UI tells the user honestly instead of pretending.
 */

export interface EmailResult {
  sent: boolean;
  /** Machine-readable reason when not sent: not_configured | provider_error. */
  reason?: "not_configured" | "provider_error";
}

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendReportEmail(opts: {
  to: string;
  reportUrl: string | null;
  report: PublicReport | null;
}): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false, reason: "not_configured" };
  const from =
    process.env.RESEND_FROM ?? "ModelMeter <onboarding@resend.dev>";

  const summary = opts.report
    ? [
        `Current spend: ${formatUsd(opts.report.summary.currentMonthlyCostUsd)}/mo`,
        `Optimised spend: ${formatUsd(opts.report.summary.optimisedMonthlyCostUsd)}/mo`,
        `With Meterline committed capacity: ${formatUsd(opts.report.summary.withCommittedMonthlyCostUsd)}/mo`,
        `Total savings: ${formatUsd(opts.report.summary.monthlySavingsUsd)}/mo (${formatUsd(opts.report.summary.annualSavingsUsd)}/yr)`,
      ]
    : [];
  const text = [
    "Your ModelMeter report",
    "",
    ...summary,
    ...(opts.reportUrl ? ["", `Full breakdown: ${opts.reportUrl}`] : []),
    "",
    "Figures use published list prices and the deterministic lever order",
    "(downgrade, routing, caching, batch, committed capacity) shown in the app.",
    "",
    "— ModelMeter by Meterline",
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [opts.to],
        subject: opts.report
          ? `Your ModelMeter report — ${formatUsd(opts.report.summary.monthlySavingsUsd)}/mo in savings`
          : "Your ModelMeter report",
        text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { sent: false, reason: "provider_error" };
    return { sent: true };
  } catch {
    return { sent: false, reason: "provider_error" };
  }
}
