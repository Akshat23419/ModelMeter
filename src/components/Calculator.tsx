"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { analyseWorkload } from "@/lib/cost-engine";
import { MODELS } from "@/lib/pricing";
import type { WorkloadLine, WorkloadReport } from "@/lib/types";
import { Results } from "./Results";
import { WorkloadForm } from "./WorkloadForm";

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
    const valid = parsed.filter((l): l is WorkloadLine => {
      if (typeof l !== "object" || l === null) return false;
      const line = l as WorkloadLine;
      return (
        typeof line.id === "string" &&
        typeof line.label === "string" &&
        MODELS.some((m) => m.id === line.currentModelId) &&
        [
          line.requestsPerMonth,
          line.avgInputTokens,
          line.avgOutputTokens,
          line.repeatedPrefixShare,
          line.batchableShare,
        ].every((v) => typeof v === "number" && Number.isFinite(v)) &&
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
        )
      );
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

  function setLines(next: WorkloadLine[]) {
    setEditedLines(next);
    cachedStoredLines = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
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
    <>
      <WorkloadForm lines={lines} onChange={setLines} />
      <Results lines={lines} report={report} error={error} />
    </>
  );
}
