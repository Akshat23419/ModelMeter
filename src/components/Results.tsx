"use client";

import { formatUsd } from "@/lib/format";
import { PROVIDER_LABELS } from "@/lib/pricing";
import type {
  DowngradeOption,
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
              <th scope="col" className="py-2 text-right font-medium">Monthly</th>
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
                <td className="py-2 text-right text-zinc-900">
                  {formatUsd(alt.monthlyCostUsd)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
        Deterministic math over published list prices. Downgrade lever only
        today — caching, batch, routing and committed-capacity land next.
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
              sub="Cheapest responsible model per line"
              accent
            />
            <HeadlineCard
              label="Annual savings"
              value={formatUsd(report.annualSavingsUsd)}
              sub={`${formatUsd(report.monthlySavingsUsd)}/mo from downgrading alone`}
              accent
            />
          </div>

          {report.monthlySavingsUsd < 50 ? (
            <p className="mt-5 rounded-lg border border-zinc-200 bg-white p-4 text-sm text-zinc-700">
              Honest answer: your setup is already efficient — under
              $50/mo of downgrade savings. No invented numbers here.
            </p>
          ) : null}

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
