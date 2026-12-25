import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { formatUsd } from "@/lib/format";
import { REPORT_ID_RE } from "@/lib/leads";
import { getReport } from "@/lib/storage";

/**
 * Dynamic OG image per shared report (Day 5): the savings numbers are
 * the preview, so a shared link sells itself in a feed. Same
 * restrained design language as the app — white, near-black, teal.
 */

export const alt = "ModelMeter report — LLM savings breakdown";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const report =
    REPORT_ID_RE.test(id) ? await getReport(id).catch(() => null) : null;
  const s = report?.summary;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#ffffff",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={{ display: "flex", gap: 10, fontSize: 34, fontWeight: 700, color: "#18181b" }}>
            ModelMeter <span style={{ fontWeight: 400, color: "#71717a" }}>by Meterline</span>
          </div>
          <div style={{ fontSize: 24, color: "#71717a" }}>LLM cost report</div>
        </div>

        {s ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ fontSize: 30, color: "#52525b" }}>
              This workload could save
            </div>
            <div style={{ fontSize: 110, fontWeight: 800, letterSpacing: -2, color: "#0f766e" }}>
              {`${formatUsd(s.monthlySavingsUsd)}/mo`}
            </div>
            <div style={{ fontSize: 34, color: "#27272a" }}>
              {`${formatUsd(s.currentMonthlyCostUsd)}/mo today → ${formatUsd(s.withCommittedMonthlyCostUsd)}/mo optimised · ${formatUsd(s.annualSavingsUsd)} a year`}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ fontSize: 72, fontWeight: 800, letterSpacing: -1, color: "#18181b" }}>
              What should your LLM workload actually cost?
            </div>
            <div style={{ fontSize: 32, color: "#52525b" }}>
              Downgrade, routing, caching, batch and committed capacity — priced honestly.
            </div>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: "#71717a" }}>
          <div>Deterministic math · published list prices · no login</div>
          <div>ModelMeter</div>
        </div>
      </div>
    ),
    size,
  );
}
