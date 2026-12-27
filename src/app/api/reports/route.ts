import { clientIp, reportRateLimiter } from "@/lib/abuse-protection";
import { IntakeValidationError } from "@/lib/intake";
import { buildPublicReport } from "@/lib/reports";
import { saveReport } from "@/lib/storage";

/**
 * POST /api/reports — create a shareable public report from workload
 * lines. Numbers are recomputed server-side; only the stripped
 * public payload is stored (never lead data). Returns the
 * unguessable id + path; the client builds the absolute URL.
 */

function errorResponse(status: number, code: string, message: string, headers?: Record<string, string>) {
  return Response.json({ error: { code, message } }, { status, headers });
}

export async function POST(request: Request) {
  const retryAfter = reportRateLimiter.check(clientIp(request));
  if (retryAfter !== null) {
    return errorResponse(429, "rate_limited", "Too many share links from your connection this hour. Try again later.", {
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
  try {
    const report = buildPublicReport(body);
    const { backend, id } = await saveReport(report);
    return Response.json(
      { id, path: `/r/${id}`, storage: backend },
      { status: 201 },
    );
  } catch (e) {
    if (e instanceof IntakeValidationError) {
      return errorResponse(400, "invalid_workload", "That workload could not be validated. Check the lines and try again.");
    }
    return errorResponse(502, "storage_unavailable", "Could not save the report right now. Try again in a moment.");
  }
}
