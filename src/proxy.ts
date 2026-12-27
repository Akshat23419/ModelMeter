import { NextResponse, type NextRequest } from "next/server";
import { REPORT_ID_RE } from "@/lib/leads";
import { decodeReportToken, isReportToken } from "@/lib/reports";

/**
 * Reject malformed or tampered share links with a real 404 before the
 * report page streams its shell (which would otherwise flush a 200
 * soft-404). Stateless v1_ tokens decode purely, so they can be fully
 * validated here; stored ids are format-checked and resolved by the
 * page itself.
 */
export function proxy(request: NextRequest) {
  const id = request.nextUrl.pathname.slice("/r/".length);
  const supabaseConfigured = Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  const valid =
    REPORT_ID_RE.test(id) &&
    (isReportToken(id)
      ? decodeReportToken(id) !== null
      : supabaseConfigured);
  if (!valid) {
    return new NextResponse("Report not found", { status: 404 });
  }
  return NextResponse.next();
}

export const config = { matcher: "/r/:id" };
