"use client";

import { MODELS, PROVIDER_LABELS } from "@/lib/pricing";
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadLine,
} from "@/lib/types";

const TASK_LABELS: Record<TaskType, string> = {
  chat: "Chat / support",
  "classification-extraction": "Classification / extraction",
  summarisation: "Summarisation",
  "code-generation": "Code generation",
  "rag-qa": "RAG / Q&A",
  agentic: "Agentic / multi-step",
};

const QUALITY_LABELS: Record<QualityRequirement, string> = {
  "must-stay-frontier": "Must stay frontier",
  "good-enough": "Good enough is fine",
  "cheapest-that-works": "Cheapest that works",
};

export type InferredByLineId = Record<string, string[]>;

function InferredBadge() {
  return (
    <span
      title="The AI inferred this value — check it"
      className="ml-1.5 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-px align-middle text-[10px] font-medium tracking-normal text-amber-800 normal-case"
    >
      inferred
    </span>
  );
}

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 tabular-nums outline-none transition focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20";
const labelClass = "block text-xs font-medium tracking-wide text-zinc-500 uppercase";

function NumberField(props: {
  id: string;
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  inferred?: boolean;
}) {
  return (
    <div>
      <label htmlFor={props.id} className={labelClass}>
        {props.label}
        {props.inferred && <InferredBadge />}
      </label>
      <input
        id={props.id}
        type="number"
        inputMode="numeric"
        min={props.min ?? 0}
        max={props.max}
        step={props.step ?? 1}
        value={Number.isFinite(props.value) ? props.value : ""}
        aria-invalid={!Number.isFinite(props.value) || props.value < 0}
        onChange={(e) => props.onChange(e.target.valueAsNumber)}
        className={`${inputClass} mt-1.5`}
      />
    </div>
  );
}

function ShareSlider(props: {
  id: string;
  label: string;
  hint: string;
  value: number;
  onChange: (value: number) => void;
  inferred?: boolean;
}) {
  return (
    <div>
      <label htmlFor={props.id} className={labelClass}>
        {props.label} — {Math.round(props.value * 100)}%
        {props.inferred && <InferredBadge />}
      </label>
      <input
        id={props.id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(props.value * 100)}
        onChange={(e) => props.onChange(e.target.valueAsNumber / 100)}
        className="mt-2.5 w-full accent-teal-700"
        aria-describedby={`${props.id}-hint`}
      />
      <p id={`${props.id}-hint`} className="mt-1 text-xs text-zinc-500">
        {props.hint}
      </p>
    </div>
  );
}

export function WorkloadForm(props: {
  lines: WorkloadLine[];
  onChange: (lines: WorkloadLine[]) => void;
  /** Fields the AI inferred, per line id — marked until the user edits. */
  inferredByLineId?: InferredByLineId;
  onEditField?: (lineId: string, field: string) => void;
}) {
  const { lines, onChange } = props;

  function update(id: string, patch: Partial<WorkloadLine>) {
    for (const field of Object.keys(patch)) props.onEditField?.(id, field);
    onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }
  const inferred = (line: WorkloadLine, field: string) =>
    props.inferredByLineId?.[line.id]?.includes(field) ?? false;

  function addLine() {
    onChange([
      ...lines,
      {
        id: crypto.randomUUID(),
        label: `Workload ${lines.length + 1}`,
        currentModelId: "openai/gpt-6.2-sol",
        requestsPerMonth: 100_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 300,
        taskType: "chat",
        qualityRequirement: "good-enough",
        repeatedPrefixShare: 0.5,
        batchableShare: 0,
      },
    ]);
  }

  function removeLine(id: string) {
    if (lines.length <= 1) return;
    onChange(lines.filter((l) => l.id !== id));
  }

  const providers = Object.keys(PROVIDER_LABELS) as ProviderId[];

  return (
    <section aria-labelledby="workload-heading">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="workload-heading" className="text-xl font-semibold tracking-tight">
          Your workload
        </h2>
        <p className="text-sm text-zinc-500">
          Saved in your browser — survives reloads.
        </p>
      </div>

      <div className="mt-5 space-y-5">
        {lines.map((line, index) => (
          <fieldset
            key={line.id}
            className="rounded-xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
          >
            <legend className="sr-only">Workload line {index + 1}</legend>
            <div className="flex items-center justify-between gap-3">
              <input
                aria-label={`Name for workload line ${index + 1}`}
                value={line.label}
                onChange={(e) => update(line.id, { label: e.target.value })}
                className="w-full max-w-xs rounded-md border border-transparent px-2 py-1 text-base font-medium text-zinc-900 outline-none transition hover:border-zinc-200 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
              />
              {inferred(line, "label") && <InferredBadge />}
              <button
                type="button"
                onClick={() => removeLine(line.id)}
                disabled={lines.length <= 1}
                className="shrink-0 rounded-md px-2.5 py-1.5 text-sm text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 focus:ring-2 focus:ring-teal-700/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
              >
                Remove
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <label htmlFor={`${line.id}-model`} className={labelClass}>
                  Current model
                  {inferred(line, "currentModelId") && <InferredBadge />}
                </label>
                <select
                  id={`${line.id}-model`}
                  value={line.currentModelId}
                  onChange={(e) =>
                    update(line.id, { currentModelId: e.target.value })
                  }
                  className={`${inputClass} mt-1.5`}
                >
                  {providers.map((provider) => (
                    <optgroup key={provider} label={PROVIDER_LABELS[provider]}>
                      {MODELS.filter((m) => m.provider === provider).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} · tier {m.tier} · ${m.inputPerMTok}/$
                          {m.outputPerMTok}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor={`${line.id}-task`} className={labelClass}>
                  Task type
                  {inferred(line, "taskType") && <InferredBadge />}
                </label>
                <select
                  id={`${line.id}-task`}
                  value={line.taskType}
                  onChange={(e) =>
                    update(line.id, { taskType: e.target.value as TaskType })
                  }
                  className={`${inputClass} mt-1.5`}
                >
                  {(Object.keys(TASK_LABELS) as TaskType[]).map((task) => (
                    <option key={task} value={task}>
                      {TASK_LABELS[task]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor={`${line.id}-quality`} className={labelClass}>
                  Quality requirement
                  {inferred(line, "qualityRequirement") && <InferredBadge />}
                </label>
                <select
                  id={`${line.id}-quality`}
                  value={line.qualityRequirement}
                  onChange={(e) =>
                    update(line.id, {
                      qualityRequirement: e.target.value as QualityRequirement,
                    })
                  }
                  className={`${inputClass} mt-1.5`}
                >
                  {(Object.keys(QUALITY_LABELS) as QualityRequirement[]).map(
                    (q) => (
                      <option key={q} value={q}>
                        {QUALITY_LABELS[q]}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <NumberField
                id={`${line.id}-requests`}
                label="Requests / month"
                value={line.requestsPerMonth}
                max={10_000_000_000}
                step={1000}
                onChange={(v) => update(line.id, { requestsPerMonth: v })}
                inferred={inferred(line, "requestsPerMonth")}
              />
              <NumberField
                id={`${line.id}-input`}
                label="Avg input tokens"
                value={line.avgInputTokens}
                max={10_000_000}
                step={50}
                onChange={(v) => update(line.id, { avgInputTokens: v })}
                inferred={inferred(line, "avgInputTokens")}
              />
              <NumberField
                id={`${line.id}-output`}
                label="Avg output tokens"
                value={line.avgOutputTokens}
                max={10_000_000}
                step={50}
                onChange={(v) => update(line.id, { avgOutputTokens: v })}
                inferred={inferred(line, "avgOutputTokens")}
              />

              <ShareSlider
                id={`${line.id}-prefix`}
                label="Repeated prefix share"
                hint="System prompt / context repeated on every request — priced at the published cache-read rate where one exists."
                value={line.repeatedPrefixShare}
                onChange={(v) => update(line.id, { repeatedPrefixShare: v })}
                inferred={inferred(line, "repeatedPrefixShare")}
              />
              <ShareSlider
                id={`${line.id}-batch`}
                label="Can wait 24h share"
                hint="Requests that could run as batch jobs within 24h — priced at the published batch discount where one exists."
                value={line.batchableShare}
                onChange={(v) => update(line.id, { batchableShare: v })}
                inferred={inferred(line, "batchableShare")}
              />
            </div>
          </fieldset>
        ))}
      </div>

      <button
        type="button"
        onClick={addLine}
        disabled={lines.length >= 10}
        className="mt-5 rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 transition hover:border-zinc-400 hover:bg-zinc-50 focus:ring-2 focus:ring-teal-700/30 focus:outline-none"
      >
        {lines.length >= 10 ? "Maximum 10 workload lines" : "+ Add workload line"}
      </button>
    </section>
  );
}
