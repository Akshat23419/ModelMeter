"use client";

import { useState } from "react";
import { MAX_DESCRIPTION_CHARS, type ExtractedLine } from "@/lib/intake";

const EXAMPLE =
  "We run a support chatbot on GPT-6.3 Astra, about 200k requests a month, " +
  "roughly 2,500 input tokens and 400 output tokens each. Most of the prompt " +
  "is the same system prompt and help-centre context. We also classify " +
  "500k tickets a month on Claude Opus 5.5 with short prompts, and those " +
  "can wait overnight.";

/**
 * Plain-English intake (brief feature 2). The LLM only extracts
 * structured lines; the user reviews/edits them (inferred values are
 * marked) before any cost is calculated. Every failure falls back to
 * the manual form with a clear message.
 */
export function PlainEnglishIntake(props: {
  onExtracted: (lines: ExtractedLine[], mode: "llm" | "mock") => void;
}) {
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setStatus("loading");
    setError(null);
    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          (data as { error?: { message?: string } } | null)?.error?.message ??
          "AI intake is unavailable right now. The manual form below works right away.";
        setError(message);
        setStatus("error");
        return;
      }
      const { lines, mode } = data as {
        lines: ExtractedLine[];
        mode: "llm" | "mock";
      };
      setStatus("idle");
      props.onExtracted(lines, mode);
    } catch {
      setError(
        "Couldn't reach the AI intake service. The manual form below works right away.",
      );
      setStatus("error");
    }
  }

  return (
    <section
      aria-labelledby="intake-heading"
      className="rounded-xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <h2 id="intake-heading" className="text-xl font-semibold tracking-tight">
        Describe your workload
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-zinc-600">
        In plain English — models, volumes, token sizes, what can wait.
        AI turns it into workload lines for you to review and edit before
        anything is calculated. Prefer typing numbers? The manual form
        below does the same job.
      </p>
      <label htmlFor="intake-description" className="sr-only">
        Describe your LLM workload
      </label>
      <textarea
        id="intake-description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={MAX_DESCRIPTION_CHARS}
        rows={4}
        placeholder={EXAMPLE}
        className="mt-4 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm leading-relaxed text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={status === "loading" || description.trim().length < 10}
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 focus:ring-2 focus:ring-teal-700/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
        >
          {status === "loading" ? "Extracting…" : "Extract workload lines"}
        </button>
        <button
          type="button"
          onClick={() => setDescription(EXAMPLE)}
          className="rounded-md px-2.5 py-2 text-sm text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 focus:ring-2 focus:ring-teal-700/30 focus:outline-none"
        >
          Use an example
        </button>
        <span className="ml-auto text-xs text-zinc-500 tabular-nums">
          {description.length}/{MAX_DESCRIPTION_CHARS}
        </span>
      </div>
      {status === "error" && error && (
        <p
          role="alert"
          className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          {error}
        </p>
      )}
    </section>
  );
}
