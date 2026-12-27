"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { analyseWorkload } from "@/lib/cost-engine";
import { MODELS } from "@/lib/pricing";
import type { WorkloadLine, WorkloadReport } from "@/lib/types";
import type { ExtractedLine } from "@/lib/intake";
import { PlainEnglishIntake } from "./PlainEnglishIntake";
import { Results } from "./Results";
import { WorkloadForm, type InferredByLineId } from "./WorkloadForm";

const STORAGE_KEY = "modelmeter.workload.v1";

const DEFAULT_LINES: WorkloadLine[] = [
  {
    id: "default-support-bot",
    label: "Support chatbot",
    currentModelId: "openai/gpt-6.3-astra",
    requestsPerMonth: 200_000,
    avgInputTokens: 2_500,
    avgOutputTokens: 400,
    taskType: "chat",
    qualityRequirement: "good-enough",
    repeatedPrefixShare: 0.6,
    batchableShare: 0,
  },
  {
    id: "default-classification",
    label: "Ticket classification",
    currentModelId: "anthropic/claude-opus-5.5",
    requestsPerMonth: 500_000,
    avgInputTokens: 800,
    avgOutputTokens: 60,
    taskType: "classification-extraction",
    qualityRequirement: "good-enough",
    repeatedPrefixShare: 0.3,
    batchableShare: 0.8,
  },
];

/** Restore persisted lines, dropping anything malformed or stale. */
function loadLines(): WorkloadLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LINES;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_LINES;
    const seenIds = new Set<string>();
    const valid = parsed.filter((l): l is WorkloadLine => {
      if (typeof l !== "object" || l === null) return false;
      const line = l as WorkloadLine;
      // Same ranges the engine enforces, so restored state can never
      // land the user on an error screen with no field to fix; ids
      // must be unique or React keys / line updates collide.
      const inRange = (v: unknown, max: number) =>
        typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;
      const ok =
        typeof line.id === "string" &&
        line.id.length > 0 &&
        !seenIds.has(line.id) &&
        typeof line.label === "string" &&
        MODELS.some((m) => m.id === line.currentModelId) &&
        inRange(line.requestsPerMonth, 10_000_000_000) &&
        inRange(line.avgInputTokens, 10_000_000) &&
        inRange(line.avgOutputTokens, 10_000_000) &&
        inRange(line.repeatedPrefixShare, 1) &&
        inRange(line.batchableShare, 1) &&
        [
          "chat",
          "classification-extraction",
          "summarisation",
          "code-generation",
          "rag-qa",
          "agentic",
        ].includes(line.taskType) &&
        ["must-stay-frontier", "good-enough", "cheapest-that-works"].includes(
          line.qualityRequirement,
        );
      if (ok) seenIds.add(line.id);
      return ok;
    });
    return valid.length > 0 ? valid : DEFAULT_LINES;
  } catch {
    return DEFAULT_LINES;
  }
}

// localStorage is an external store: read it via useSyncExternalStore so
// SSR renders defaults and the client swaps in persisted lines without a
// hydration mismatch or a setState-in-effect cascade. Brief requirement:
// form state survives reloads.
let cachedStoredLines: WorkloadLine[] | null = null;
function getStoredLines(): WorkloadLine[] {
  if (cachedStoredLines === null) cachedStoredLines = loadLines();
  return cachedStoredLines;
}
function subscribeNoop(): () => void {
  return () => {};
}

export function Calculator() {
  const storedLines = useSyncExternalStore(
    subscribeNoop,
    getStoredLines,
    () => DEFAULT_LINES,
  );
  const [editedLines, setEditedLines] = useState<WorkloadLine[] | null>(null);
  const lines = editedLines ?? storedLines;
  // AI-extracted lines wait here for review/editing; costs are only
  // calculated after the user applies them (brief: review before
  // calculating). Inferred fields stay marked until edited.
  const [draft, setDraft] = useState<{
    lines: WorkloadLine[];
    mode: "llm" | "mock";
  } | null>(null);
  const [inferredByLineId, setInferredByLineId] =
    useState<InferredByLineId>({});

  function handleExtracted(extracted: ExtractedLine[], mode: "llm" | "mock") {
    const draftLines = extracted.map(({ inferredFields, ...line }) => {
      void inferredFields;
      return { ...line, id: crypto.randomUUID() };
    });
    setInferredByLineId(
      Object.fromEntries(
        extracted.map((line, i) => [draftLines[i].id, line.inferredFields]),
      ),
    );
    setDraft({ lines: draftLines, mode });
  }

  function handleEditField(lineId: string, field: string) {
    setInferredByLineId((prev) => {
      if (!prev[lineId]?.includes(field)) return prev;
      return {
        ...prev,
        [lineId]: prev[lineId].filter((f) => f !== field),
      };
    });
  }

  function setLines(next: WorkloadLine[]) {
    setEditedLines(next);
    cachedStoredLines = next;
    try {
      // Never persist invalid numeric state (NaN serialises to null and
      // the line would silently vanish on reload).
      const persistable = next.every((l) =>
        [l.requestsPerMonth, l.avgInputTokens, l.avgOutputTokens].every(
          (n) => Number.isFinite(n) && n >= 0,
        ),
      );
      if (persistable) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage full/blocked: the calculator still works for this session.
    }
  }

  const { report, error } = useMemo<{
    report: WorkloadReport | null;
    error: string | null;
  }>(() => {
    try {
      return { report: analyseWorkload(lines), error: null };
    } catch (e) {
      return {
        report: null,
        error: e instanceof Error ? e.message : "Invalid workload.",
      };
    }
  }, [lines]);

  return (
    <div className="space-y-10">
      <PlainEnglishIntake onExtracted={handleExtracted} />
      {draft && (
        <div
          role="status"
          className="rounded-xl border border-teal-700/30 bg-teal-50 p-5"
        >
          <p className="font-medium text-teal-900">
            Review the extracted lines before calculating
            {draft.mode === "mock" &&
              " (simulated extraction — LLM_MOCK is on, no AI was called)"}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-teal-900/80">
            Fields marked <strong>inferred</strong> were estimated by the
            AI — check them, edit anything wrong, then apply. Your
            current workload is untouched until you do.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setLines(draft.lines);
                setDraft(null);
              }}
              className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 focus:ring-2 focus:ring-teal-700/40 focus:outline-none"
            >
              Apply these lines &amp; calculate
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setInferredByLineId({});
              }}
              className="rounded-md border border-teal-700/40 bg-white px-4 py-2 text-sm font-medium text-teal-900 transition hover:bg-teal-100/60 focus:ring-2 focus:ring-teal-700/30 focus:outline-none"
            >
              Discard
            </button>
          </div>
        </div>
      )}
      <WorkloadForm
        lines={draft ? draft.lines : lines}
        onChange={
          draft
            ? (next) => setDraft({ ...draft, lines: next })
            : setLines
        }
        inferredByLineId={inferredByLineId}
        onEditField={handleEditField}
      />
      {!draft && <Results lines={lines} report={report} error={error} />}
    </div>
  );
}
