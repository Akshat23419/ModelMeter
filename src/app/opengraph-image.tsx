import { ImageResponse } from "next/og";

/** Site-level OG image (Day 5). Per-report images live in r/[id]. */

export const alt = "ModelMeter by Meterline — what is your LLM bill really costing you?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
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
        <div style={{ display: "flex", gap: 10, fontSize: 34, fontWeight: 700, color: "#18181b" }}>
          ModelMeter <span style={{ fontWeight: 400, color: "#71717a" }}>by Meterline</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 76, fontWeight: 800, letterSpacing: -1, color: "#18181b" }}>
            What should your LLM workload actually cost?
          </div>
          <div style={{ fontSize: 32, color: "#52525b" }}>
            See what downgrading, routing, caching, batch pricing and
            committed capacity would save — in one deterministic report.
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: "#71717a" }}>
          <div>Free · No login · Published list prices</div>
          <div>ModelMeter</div>
        </div>
      </div>
    ),
    size,
  );
}
