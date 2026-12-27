import { clientIp, leadRateLimiter } from "@/lib/abuse-protection";
import { sendReportEmail } from "@/lib/email";
import { LeadValidationError, validateLead } from "@/lib/leads";
import { getReport, saveLead } from "@/lib/storage";

/**
 * POST /api/leads — capture a lead after results, then email the
 * report summary + share link when Resend is configured. Leads are
 * write-only from the public API: there is deliberately no GET.
 * The response is honest about what happened (stored where, email
 * sent or not) so the UI never over-promises.
 */

function errorResponse(status: number, code: string, message: string, headers?: Record<string, string>) {
  return Response.json({ error: { code, message } }, { status, headers });
}

export async function POST(request: Request) {
  const retryAfter = leadRateLimiter.check(clientIp(request));
  if (retryAfter !== null) {
    return errorResponse(429, "rate_limited", "Too many submissions from your connection this hour. Try again later.", {
      "Retry-After": String(retryAfter),
    });
  }
  if (Number(request.headers.get("content-length") ?? 0) > 65_536) {
    return errorResponse(413, "too_large", "Request body is too large.");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "bad_request", "Request body must be JSON.");
  }

  let lead;
  try {
    lead = validateLead(body);
  } catch (e) {
    if (e instanceof LeadValidationError) {
      return errorResponse(400, "invalid_lead", e.issues.join("; "));
    }
    return errorResponse(400, "invalid_lead", "Check the form and try again.");
  }

  try {
    const { backend } = await saveLead(lead);
    const report = lead.reportId ? await getReport(lead.reportId) : null;
    const reportUrl = lead.reportId
      ? new URL(`/r/${lead.reportId}`, request.url).toString()
      : null;
    const email = await sendReportEmail({ to: lead.email, reportUrl, report });
    return Response.json(
      {
        ok: true,
        storage: backend,
        emailSent: email.sent,
        emailNote: email.sent
          ? "Report sent to your email."
          : email.reason === "not_configured"
            ? "Saved — email delivery is not configured on this deployment yet."
            : "Saved — the email could not be sent right now.",
        reportPath: lead.reportId ? `/r/${lead.reportId}` : null,
      },
      { status: 201 },
    );
  } catch {
    return errorResponse(502, "storage_unavailable", "Could not save right now. Try again in a moment.");
  }
}
