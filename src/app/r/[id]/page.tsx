import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { formatUsd } from "@/lib/format";
import { REPORT_ID_RE } from "@/lib/leads";
import { getReport } from "@/lib/storage";

/**
 * Public shareable report (Day 5, brief feature 6). Renders only the
 * stripped public payload — lead email/company are stored separately
 * and never reach this page. Dynamic OG image lives in
 * opengraph-image.tsx beside this file.
 */


// Blocking route: report data is per-request, never prerendered.
// src/proxy.ts rejects malformed/tampered ids with a real 404 before
// this page streams, so bad share links never soft-404 as a 200 shell.
export const instant = false;

async function loadReport(id: string) {
  if (!REPORT_ID_RE.test(id)) return null;
  try {
    return await getReport(id);
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const report = await loadReport(id);
  if (!report) return { title: "Report not found — ModelMeter by Meterline" };
  const title = `Saving ${formatUsd(report.summary.monthlySavingsUsd)}/mo on LLM spend — ModelMeter report`;
  const description = `Current ${formatUsd(report.summary.currentMonthlyCostUsd)}/mo → optimised ${formatUsd(report.summary.optimisedMonthlyCostUsd)}/mo (${formatUsd(report.summary.withCommittedMonthlyCostUsd)}/mo with Meterline committed capacity). ${formatUsd(report.summary.annualSavingsUsd)} a year including committed capacity, from downgrade, routing, caching and batch.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website", siteName: "ModelMeter by Meterline" },
    twitter: { card: "summary_large_image", title, description },
  };
}

function Card(props: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl border p-5 ${props.accent ? "border-teal-700/30 bg-teal-50/60" : "border-zinc-200 bg-white"}`}>
      <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">{props.label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900 tabular-nums">{props.value}</p>
      <p className="mt-1 text-sm text-zinc-500">{props.sub}</p>
    </div>
  );
}

export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection(); // report data is per-request, never prerendered
  const { id } = await params;
  const report = await loadReport(id);
  if (!report) notFound();
  const s = report.summary;

  return (
    <div className="min-h-full bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
          <p className="font-semibold tracking-tight">
            ModelMeter <span className="font-normal text-zinc-500">by Meterline</span>
          </p>
          <Link href="/" className="text-sm font-medium text-teal-700 hover:text-teal-800">
            Run your own workload
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-14">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance">
          This workload could save {formatUsd(s.monthlySavingsUsd)}/mo —{" "}
          {formatUsd(s.annualSavingsUsd)} a year.
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-600">
          Deterministic math over published list prices. Levers apply in
          order — downgrade, routing, caching, batch, then Meterline
          committed capacity — each only on what the previous ones left,
          so nothing is double-counted.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <Card label="Current spend" value={`${formatUsd(s.currentMonthlyCostUsd)}/mo`} sub="At published list prices" />
          <Card label="Optimised spend" value={`${formatUsd(s.optimisedMonthlyCostUsd)}/mo`} sub="Self-serve levers only" accent />
          <Card label="With Meterline" value={`${formatUsd(s.withCommittedMonthlyCostUsd)}/mo`} sub="Flat 20% committed capacity off the remainder" accent />
        </div>

        <section aria-labelledby="levers-heading" className="mt-8 rounded-xl border border-zinc-200 bg-white p-5">
          <h2 id="levers-heading" className="font-medium text-zinc-900">Where the savings come from</h2>
          <ul className="mt-3 divide-y divide-zinc-100">
            {s.leverTotals.map((lever) => (
              <li key={lever.lever} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-sm">
                <span className="font-medium text-zinc-900">{lever.label}</span>
                <span className="text-zinc-900 tabular-nums">
                  {lever.monthlySavingsUsd > 0 ? `−${formatUsd(lever.monthlySavingsUsd)}/mo` : `${formatUsd(0)}/mo`}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="lines-heading" className="mt-8 rounded-xl border border-zinc-200 bg-white p-5">
          <h2 id="lines-heading" className="font-medium text-zinc-900">Per-line breakdown</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500">
                  <th scope="col" className="py-2 pr-4 font-medium">Workload</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Current model</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Recommended</th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">Current</th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">Optimised</th>
                  <th scope="col" className="py-2 text-right font-medium">Savings incl. Meterline</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {s.perLine.map((line, i) => (
                  <tr key={i} className="border-b border-zinc-100 last:border-0">
                    <td className="py-2 pr-4 font-medium text-zinc-900">{line.label}</td>
                    <td className="py-2 pr-4 text-zinc-600">{line.currentModelName}</td>
                    <td className="py-2 pr-4 text-zinc-600">{line.recommendedModelName}</td>
                    <td className="py-2 pr-4 text-right text-zinc-600">{formatUsd(line.currentMonthlyCostUsd)}/mo</td>
                    <td className="py-2 pr-4 text-right text-zinc-900">{formatUsd(line.optimisedMonthlyCostUsd)}/mo</td>
                    <td className="py-2 text-right font-medium text-teal-700">{formatUsd(line.monthlySavingsUsd)}/mo</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="mt-8 rounded-xl border border-teal-700/30 bg-teal-50/60 p-5">
          <h2 className="font-medium text-zinc-900">What would your workload save?</h2>
          <p className="mt-1 text-sm leading-relaxed text-zinc-700">
            Free, no login, results before any email ask. Bring your model,
            request volume and token averages — or describe it in plain English.
          </p>
          <Link href="/" className="mt-4 inline-block rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 focus:ring-2 focus:ring-teal-700/40 focus:outline-none">
            Check my LLM bill
          </Link>
        </div>

        <footer className="mt-14 border-t border-zinc-200 pt-6 pb-4 text-sm text-zinc-500">
          ModelMeter by Meterline — committed-use LLM capacity at a discount,
          routed to the cheapest model that can handle each request.
        </footer>
      </main>
    </div>
  );
}
