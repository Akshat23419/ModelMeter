"use client";

import { formatUsd } from "@/lib/format";
import { LeadCapture } from "./LeadCapture";
import { PROVIDER_LABELS } from "@/lib/pricing";
import type {
  DowngradeOption,
  LeverSaving,
  LineCostBreakdown,
  WorkloadLine,
  WorkloadReport,
} from "@/lib/types";

function HeadlineCard(props: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div
      className={`rounded-xl border p-5 ${
        props.accent
          ? "border-teal-700/30 bg-teal-50/60"
          : "border-zinc-200 bg-white"
      }`}
    >
      <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">
        {props.label}
      </p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900 tabular-nums">
        {props.value}
      </p>
      <p className="mt-1 text-sm text-zinc-500">{props.sub}</p>
    </div>
  );
}

function OptionCard(props: {
  title: string;
  option: DowngradeOption;
  currentMonthlyCostUsd: number;
  footnote?: string;
}) {
  const { option } = props;
  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50/60 p-4">
      <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">
        {props.title}
      </p>
      <p className="mt-1.5 font-medium text-zinc-900">
        {option.model.name}{" "}
        <span className="font-normal text-zinc-500">
          · {PROVIDER_LABELS[option.model.provider]} · tier {option.model.tier}
        </span>
      </p>
      <p className="mt-2 text-sm text-zinc-700 tabular-nums">
        {formatUsd(option.monthlyCostUsd)}/mo{" "}
        <span className="text-zinc-500">
          (saves {formatUsd(option.monthlySavingsUsd)}/mo vs{" "}
          {formatUsd(props.currentMonthlyCostUsd)})
        </span>
      </p>
      <p className="mt-2 text-sm leading-relaxed text-zinc-600">{option.reason}</p>
      {props.footnote ? (
        <p className="mt-2 text-sm font-medium text-zinc-800 tabular-nums">
          {props.footnote}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Lever contribution chart: hand-rolled SVG horizontal bars, one per
 * lever in application order. No chart library — five bars do not
 * justify the bundle weight, and SVG keeps it crisp and accessible.
 * The list beside/below it carries the same numbers as text, so the
 * chart is never the only way to read the result.
 */
function LeverChart(props: { levers: LeverSaving[] }) {
  const max = Math.max(...props.levers.map((l) => l.monthlySavingsUsd), 0);
  const barHeight = 22;
  const gap = 10;
  const labelWidth = 208;
  const valueWidth = 122;
  const chartWidth = 720;
  const barArea = chartWidth - labelWidth - valueWidth;
  const height = props.levers.length * (barHeight + gap) - gap;
  return (
    <svg
      viewBox={`0 0 ${chartWidth} ${height}`}
      className="h-auto w-full"
      role="img"
      aria-label={
        "Monthly savings by lever: " +
        props.levers
          .map((l) => `${l.label} ${formatUsd(l.monthlySavingsUsd)}`)
          .join(", ")
      }
    >
      {props.levers.map((lever, i) => {
        const y = i * (barHeight + gap);
        const width =
          max > 0 ? Math.max((lever.monthlySavingsUsd / max) * barArea, lever.monthlySavingsUsd > 0 ? 2 : 0) : 0;
        const committed = lever.lever === "committed";
        return (
          <g key={lever.lever}>
            <text
              x={labelWidth - 12}
              y={y + barHeight / 2}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-zinc-600 text-[13px]"
            >
              {lever.label}
            </text>
            <rect
              x={labelWidth}
              y={y}
              width={barArea}
              height={barHeight}
              rx={4}
              className="fill-zinc-100"
            />
            {width > 0 ? (
              <rect
                x={labelWidth}
                y={y}
                width={width}
                height={barHeight}
                rx={4}
                className={committed ? "fill-zinc-900" : "fill-teal-700"}
              />
            ) : null}
            <text
              x={labelWidth + barArea + 12}
              y={y + barHeight / 2}
              dominantBaseline="middle"
              className="fill-zinc-900 text-[13px] font-medium tabular-nums"
            >
              {formatUsd(lever.monthlySavingsUsd)}/mo
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function LeverBreakdown(props: { levers: LeverSaving[]; showDetails?: boolean }) {
  return (
    <ul className="divide-y divide-zinc-100">
      {props.levers.map((lever) => (
        <li key={lever.lever} className="py-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-medium text-zinc-900">{lever.label}</span>
            <span className="text-zinc-900 tabular-nums">
              {lever.monthlySavingsUsd > 0
                ? `−${formatUsd(lever.monthlySavingsUsd)}/mo`
                : `${formatUsd(0)}/mo`}
            </span>
          </div>
          {props.showDetails ? (
            <p className="mt-0.5 text-sm leading-relaxed text-zinc-500">
              {lever.detail}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function LineResult(props: { line: WorkloadLine; result: LineCostBreakdown }) {
  const { line, result } = props;
  return (
    <article className="rounded-xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium text-zinc-900">{line.label || "Workload"}</h3>
        <p className="text-sm text-zinc-600 tabular-nums">
          {result.currentModel.name} · tier {result.currentModel.tier} ·{" "}
          <span className="font-medium text-zinc-900">
            {formatUsd(result.currentMonthlyCostUsd)}/mo
          </span>
        </p>
      </div>

      {result.downgrade ? (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <OptionCard
            title="Cheapest overall"
            option={result.downgrade}
            currentMonthlyCostUsd={result.currentMonthlyCostUsd}
          />
          {result.sameProviderAlternative ? (
            <OptionCard
              title="Stay with your provider"
              option={result.sameProviderAlternative}
              currentMonthlyCostUsd={result.currentMonthlyCostUsd}
              footnote={`Staying costs ${formatUsd(
                result.sameProviderAlternative.extraMonthlyCostVsOverallUsd,
              )}/mo more than switching — the price of no migration.`}
            />
          ) : (
            <div className="rounded-lg border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">
              The cheapest responsible option is already with your current
              provider — no switch needed.
            </div>
          )}
        </div>
      ) : (
        <p className="mt-3 text-sm text-zinc-600">
          No cheaper model meets your quality bar for this line. You are
          already on the responsible option — we won&apos;t invent savings.
        </p>
      )}

      <div className="mt-5">
        <h4 className="text-xs font-medium tracking-wide text-zinc-500 uppercase">
          Savings levers for this line, in order
        </h4>
        <p className="mt-1 text-sm text-zinc-500">
          Priced on the cheapest-overall path above; staying with your
          provider would change the caching and batch figures.
        </p>
        <LeverBreakdown levers={result.levers} showDetails />
        <p className="mt-2 text-sm text-zinc-600 tabular-nums">
          Optimised:{" "}
          <span className="font-medium text-zinc-900">
            {formatUsd(result.optimisedMonthlyCostUsd)}/mo
          </span>{" "}
          · with Meterline committed capacity:{" "}
          <span className="font-medium text-zinc-900">
            {formatUsd(result.withCommittedMonthlyCostUsd)}/mo
          </span>
        </p>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="pb-2 text-left text-xs font-medium tracking-wide text-zinc-500 uppercase">
            Top 3 models meeting your quality bar
          </caption>
          <thead>
            <tr className="border-b border-zinc-200 text-zinc-500">
              <th scope="col" className="py-2 pr-4 font-medium">Model</th>
              <th scope="col" className="py-2 pr-4 font-medium">Provider</th>
              <th scope="col" className="py-2 pr-4 font-medium">Tier</th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">$/1M in/out</th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">Monthly</th>
              <th scope="col" className="py-2 font-medium">Trade-off</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {result.alternatives.map((alt) => (
              <tr key={alt.model.id} className="border-b border-zinc-100 last:border-0">
                <td className="py-2 pr-4 font-medium text-zinc-900">
                  {alt.model.name}
                  {alt.model.id === result.currentModel.id ? (
                    <span className="ml-2 text-xs font-normal text-zinc-500">
                      current
                    </span>
                  ) : null}
                </td>
                <td className="py-2 pr-4 text-zinc-600">
                  {PROVIDER_LABELS[alt.model.provider]}
                </td>
                <td className="py-2 pr-4 text-zinc-600">{alt.model.tier}</td>
                <td className="py-2 pr-4 text-right text-zinc-600">
                  ${alt.model.inputPerMTok} / ${alt.model.outputPerMTok}
                </td>
                <td className="py-2 pr-4 text-right text-zinc-900">
                  {formatUsd(alt.monthlyCostUsd)}
                </td>
                <td className="py-2 text-zinc-600">
                  {alt.model.id === result.currentModel.id
                    ? "Your current model — no change, no risk."
                    : alt.model.tier < result.currentModel.tier
                      ? `Tier ${alt.model.tier} vs current tier ${result.currentModel.tier} — cheaper, validate quality on your task.`
                      : alt.model.provider !== result.currentModel.provider
                        ? "Same tier, different provider — check API/region fit."
                        : "Same provider and tier — lowest-risk switch."}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {result.alternatives.some((a) => a.model.peakBlendMultiplier) ? (
          <p className="mt-2 text-xs text-zinc-500">
            DeepSeek rates shown are off-peak list; monthly figures use
            the peak/off-peak blend (~1.208x), so they will not match a
            hand calculation from the list rate alone.
          </p>
        ) : null}
      </div>
    </article>
  );
}

export function Results(props: {
  lines: WorkloadLine[];
  report: WorkloadReport | null;
  error: string | null;
}) {
  const { lines, report, error } = props;

  return (
    <section aria-labelledby="results-heading" className="mt-14">
      <h2 id="results-heading" className="text-xl font-semibold tracking-tight">
        Results
      </h2>
      <p className="mt-1 text-sm text-zinc-500">
        Deterministic math over published list prices. Levers apply in
        order — downgrade, routing, caching, batch, then Meterline
        committed capacity — each only on what the previous ones left,
        so nothing is double-counted.
      </p>

      {error ? (
        <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error} Check the workload values above — requests and token counts must be numbers of 0 or more.
        </p>
      ) : report ? (
        <>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <HeadlineCard
              label="Current spend"
              value={`${formatUsd(report.currentMonthlyCostUsd)}/mo`}
              sub="At published list prices"
            />
            <HeadlineCard
              label="Optimised spend"
              value={`${formatUsd(report.optimisedMonthlyCostUsd)}/mo`}
              sub={`${formatUsd(report.selfServeMonthlySavingsUsd)}/mo saved by downgrade, routing, caching and batch`}
              accent
            />
            <HeadlineCard
              label="Annual savings"
              value={formatUsd(report.annualSavingsUsd)}
              sub={`${formatUsd(report.monthlySavingsUsd)}/mo including Meterline committed capacity`}
              accent
            />
          </div>

          {report.currentMonthlyCostUsd > 0 &&
          report.selfServeMonthlySavingsUsd /
            report.currentMonthlyCostUsd >
            0.75 ? (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">
              Why is this saving so large? This workload runs frontier
              models on work that does not need them — including
              high-volume classification — so downgrading to the
              cheapest model that still meets the quality bar, routing
              the easy share to a small model, caching the repeated
              prefix, and batching waitable traffic stack on top of
              each other. Meterline committed capacity is shown
              separately below and is not in the optimised figure.
              Edit any line above and every number recomputes from
              published list prices.
            </p>
          ) : null}

          <div className="mt-4 rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-medium text-zinc-900">
                Where the savings come from
              </h3>
              <p className="text-sm text-zinc-600 tabular-nums">
                With Meterline committed capacity:{" "}
                <span className="font-medium text-zinc-900">
                  {formatUsd(report.withCommittedMonthlyCostUsd)}/mo
                </span>{" "}
                (flat 20% off the optimised remainder)
              </p>
            </div>
            <div className="mt-4 overflow-x-auto">
              <div className="min-w-[560px]">
                <LeverChart levers={report.leverTotals} />
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">
              Routing assumes 70% of chat and classification requests are
              easy enough for a small model, 40% for summarisation, RAG
              and code, and 0% for agentic or must-stay-frontier lines.
              Caching uses each provider&apos;s published cache-read rate
              (cache-write cost excluded as amortised over repeated
              reads); batch uses each provider&apos;s published batch
              discount. Where a provider publishes no cache or batch
              rate, that traffic earns $0 from the lever — no assumed
              discounts. DeepSeek is priced at a peak/off-peak blend
              (1.208x off-peak), not pure off-peak.
            </p>
          </div>

          {report.monthlySavingsUsd > 1000 ? (
            <div className="mt-5 rounded-xl border border-teal-700/30 bg-teal-50/60 p-5">
              <h3 className="font-medium text-zinc-900">
                You could save {formatUsd(report.monthlySavingsUsd)}/mo —{" "}
                {formatUsd(report.annualSavingsUsd)} a year.
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-zinc-700">
                {formatUsd(report.committedMonthlySavingsUsd)}/mo of that
                comes from Meterline committed capacity: the same models
                at a flat 20% below list, through one gateway. Talk to
                Meterline about locking it in — savings this size are
                worth a conversation, not just a spreadsheet.
              </p>
            </div>
          ) : report.monthlySavingsUsd < 50 ? (
            <p className="mt-5 rounded-lg border border-zinc-200 bg-white p-4 text-sm text-zinc-700">
              Honest answer: your setup is already efficient — under
              $50/mo of total savings across every lever. No invented
              numbers here. Prices move though, so it is worth
              re-checking your stack when providers reprice.
            </p>
          ) : null}

          <LeadCapture lines={lines} report={report} />

          <div className="mt-6 space-y-5">
            {report.lines.map((result) => {
              const line = lines.find((l) => l.id === result.lineId);
              return line ? (
                <LineResult key={result.lineId} line={line} result={result} />
              ) : null;
            })}
          </div>
        </>
      ) : null}
    </section>
  );
}
