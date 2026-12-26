"use client";

import { useMemo, useState } from "react";
import { formatUsd } from "@/lib/format";
import {
  SPEND_BANDS,
  SPEND_BAND_LABELS,
  type LeadIntent,
} from "@/lib/leads";
import type { WorkloadLine, WorkloadReport } from "@/lib/types";

/**
 * Lead capture + share (Day 5, brief features 5+6). Shown only after
 * results — no email wall before value. Copy adapts to the result:
 * high savings (> $1,000/mo) offers a Meterline call, already
 * efficient (< $50/mo) offers price-drop alerts, everyone can get
 * the report by email and copy a public share link. The share link
 * contains no lead data (see lib/reports.ts).
 */

type Status =
  | { kind: "idle" }
  | { kind: "busy"; action: "share" | "lead" }
  | { kind: "done"; message: string }
  | { kind: "error"; message: string };

export function LeadCapture(props: {
  lines: WorkloadLine[];
  report: WorkloadReport;
}) {
  const { lines, report } = props;
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [spendBand, setSpendBand] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [share, setShare] = useState<{ key: string; url: string } | null>(null);

  const linesKey = useMemo(() => JSON.stringify(lines), [lines]);
  const shareUrl = share && share.key === linesKey ? share.url : null;

  const intent: LeadIntent =
    report.monthlySavingsUsd > 1000
      ? "meterline-call"
      : report.monthlySavingsUsd < 50
        ? "price-drop"
        : "report";

  const heading =
    intent === "meterline-call"
      ? "Get this report by email — and talk to Meterline"
      : intent === "price-drop"
        ? "Get price-drop alerts for your stack"
        : "Get this report by email";
  const blurb =
    intent === "meterline-call"
      ? `Savings of ${formatUsd(report.monthlySavingsUsd)}/mo are worth a conversation. Leave your email and Meterline will send this report and offer a short call on locking in committed capacity.`
      : intent === "price-drop"
        ? "Your setup is already efficient, so no sales pitch. Leave your email and we will tell you when provider pricing moves enough to change that answer."
        : "We will email the full breakdown and a shareable link you can send to your team. No account, no spam.";

  async function ensureShareUrl(): Promise<string> {
    if (shareUrl) return shareUrl;
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines }),
    });
    const data = (await res.json().catch(() => null)) as
      | { path?: string; error?: { message?: string } }
      | null;
    if (!res.ok || !data?.path) {
      throw new Error(data?.error?.message ?? "Could not create a share link.");
    }
    const url = new URL(data.path, window.location.origin).toString();
    setShare({ key: linesKey, url });
    return url;
  }

  async function handleShare() {
    setStatus({ kind: "busy", action: "share" });
    try {
      const url = await ensureShareUrl();
      await navigator.clipboard.writeText(url);
      setStatus({ kind: "done", message: "Share link copied — it shows the numbers only, never your email or company." });
    } catch (e) {
      setStatus({
        kind: "error",
        message: e instanceof Error ? e.message : "Could not create a share link.",
      });
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setStatus({ kind: "busy", action: "lead" });
    try {
      // Attach the shareable report so the email can link to it.
      let reportId: string | undefined;
      try {
        const url = await ensureShareUrl();
        reportId = url.split("/r/")[1];
      } catch {
        // Lead still saves without a report link.
      }
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          company: company || undefined,
          role: role || undefined,
          spendBand: spendBand || undefined,
          intent,
          reportId,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { emailNote?: string; error?: { message?: string } }
        | null;
      if (!res.ok) {
        throw new Error(data?.error?.message ?? "Could not save. Check the form and try again.");
      }
      setStatus({ kind: "done", message: data?.emailNote ?? "Saved." });
    } catch (e) {
      setStatus({
        kind: "error",
        message: e instanceof Error ? e.message : "Could not save. Try again.",
      });
    }
  }

  const inputClass =
    "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/30 focus:outline-none";
  const labelClass = "block text-sm font-medium text-zinc-700";

  return (
    <section
      aria-labelledby="lead-heading"
      className="mt-6 rounded-xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <h3 id="lead-heading" className="font-medium text-zinc-900">{heading}</h3>
      <p className="mt-1 text-sm leading-relaxed text-zinc-600">{blurb}</p>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="lead-email" className={labelClass}>Work email</label>
          <input
            id="lead-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="lead-company" className={labelClass}>
            Company <span className="font-normal text-zinc-600">(optional)</span>
          </label>
          <input
            id="lead-company"
            type="text"
            autoComplete="organization"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="lead-role" className={labelClass}>
            Role <span className="font-normal text-zinc-600">(optional)</span>
          </label>
          <input
            id="lead-role"
            type="text"
            autoComplete="organization-title"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="lead-spend" className={labelClass}>
            Monthly LLM spend <span className="font-normal text-zinc-600">(optional)</span>
          </label>
          <select
            id="lead-spend"
            value={spendBand}
            onChange={(e) => setSpendBand(e.target.value)}
            className={inputClass}
          >
            <option value="">Prefer not to say</option>
            {SPEND_BANDS.map((band) => (
              <option key={band} value={band}>{SPEND_BAND_LABELS[band]}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-3">
          <button
            type="submit"
            disabled={status.kind === "busy"}
            className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 focus:ring-2 focus:ring-teal-700/40 focus:outline-none disabled:opacity-60"
          >
            {status.kind === "busy" && status.action === "lead"
              ? "Saving…"
              : intent === "meterline-call"
                ? "Email me + book the call"
                : intent === "price-drop"
                  ? "Alert me on price drops"
                  : "Email me the report"}
          </button>
          <button
            type="button"
            onClick={handleShare}
            disabled={status.kind === "busy"}
            className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 focus:ring-2 focus:ring-teal-700/30 focus:outline-none disabled:opacity-60"
          >
            {status.kind === "busy" && status.action === "share" ? "Creating…" : "Copy share link"}
          </button>
        </div>
      </form>

      {shareUrl ? (
        <p className="mt-3 text-sm break-all text-zinc-600">
          Public report:{" "}
          <a href={shareUrl} className="font-medium text-teal-700 underline underline-offset-2 hover:text-teal-800">
            {shareUrl}
          </a>
        </p>
      ) : null}
      {status.kind === "done" ? (
        <p role="status" className="mt-3 rounded-lg border border-teal-700/30 bg-teal-50 p-3 text-sm text-teal-900">
          {status.message}
        </p>
      ) : status.kind === "error" ? (
        <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {status.message}
        </p>
      ) : null}
    </section>
  );
}
