import { MODELS } from "./pricing";
import type { ExtractedLine } from "./intake";
import type { TaskType } from "./types";

/**
 * Deterministic fake extractor for local dev / reviewer runs without an
 * API key. Enabled ONLY by explicit LLM_MOCK=1 — never silently. The
 * API response and UI label it as simulated, so nobody mistakes keyword
 * matching for the real LLM path. Output goes through the same schema
 * validation as real model output.
 */

const TASK_KEYWORDS: Array<[RegExp, TaskType, string]> = [
  [/classif|tagging|extraction|extract/i, "classification-extraction", "Classification"],
  [/summar/i, "summarisation", "Summarisation"],
  [/code|coding|developer/i, "code-generation", "Code generation"],
  [/rag|retrieval|knowledge base|q&a|question answering/i, "rag-qa", "RAG / Q&A"],
  [/agent|multi-step|workflow automation/i, "agentic", "Agentic workflow"],
  [/chat|support|assistant|bot/i, "chat", "Chatbot"],
];

function parseCount(text: string, patterns: RegExp[]): number | null {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const value = parseFloat(match[1].replace(/,/g, ""));
    const unit = (match[2] ?? "").toLowerCase();
    if (!Number.isFinite(value)) continue;
    if (unit.startsWith("m")) return Math.round(value * 1_000_000);
    if (unit.startsWith("k")) return Math.round(value * 1_000);
    return Math.round(value);
  }
  return null;
}

export function mockExtract(description: string): ExtractedLine[] {
  const text = description.toLowerCase();

  const model =
    MODELS.find((m) => text.includes(m.name.toLowerCase())) ??
    MODELS.find((m) => text.includes(m.id.split("/")[1].replace(/-/g, " "))) ??
    MODELS.find((m) => m.id === "openai/gpt-6.2-sol")!;

  const task = TASK_KEYWORDS.find(([re]) => re.test(description));
  const requests = parseCount(description, [
    /([\d,.]+)\s*(k|m|million|thousand)?\s*(?:requests|calls|queries|messages|tickets|chats)\s*(?:per|\/)?\s*(?:month|mo\b)/i,
    /([\d,.]+)\s*(k|m|million|thousand)?\s*(?:requests|calls|queries)\b/i,
  ]);
  const inputTokens = parseCount(description, [
    /([\d,.]+)\s*(k)?\s*(?:input|prompt)\s*tokens/i,
    /prompts?\s*(?:of|around|about)?\s*([\d,.]+)\s*(k)?\s*tokens/i,
  ]);
  const outputTokens = parseCount(description, [
    /([\d,.]+)\s*(k)?\s*(?:output|response|completion)\s*tokens/i,
    /(?:replies|responses)\s*(?:of|around|about)?\s*([\d,.]+)\s*(k)?\s*tokens/i,
  ]);
  const prefixPct = description.match(/(\d{1,3})\s*%\s*(?:repeated|same|shared|system prompt)/i);
  const batchPct = description.match(/(\d{1,3})\s*%\s*(?:can wait|batch|overnight|async)/i);

  const inferred: ExtractedLine["inferredFields"] = [];
  const pick = <T,>(field: ExtractedLine["inferredFields"][number], value: T | null, fallback: T): T => {
    if (value === null) inferred.push(field);
    return value ?? fallback;
  };

  const line: ExtractedLine = {
    label: task ? task[2] : "Workload 1",
    currentModelId: model.id,
    requestsPerMonth: pick("requestsPerMonth", requests, 100_000),
    avgInputTokens: pick("avgInputTokens", inputTokens, 1_000),
    avgOutputTokens: pick("avgOutputTokens", outputTokens, 300),
    taskType: pick("taskType", task ? task[1] : null, "chat"),
    qualityRequirement: /frontier|best quality|must not drop/i.test(description)
      ? "must-stay-frontier"
      : /cheapest/i.test(description)
        ? "cheapest-that-works"
        : "good-enough",
    repeatedPrefixShare: pick(
      "repeatedPrefixShare",
      prefixPct ? Math.min(100, Number(prefixPct[1])) / 100 : null,
      0.5,
    ),
    batchableShare: pick(
      "batchableShare",
      batchPct ? Math.min(100, Number(batchPct[1])) / 100 : null,
      0,
    ),
    inferredFields: inferred,
  };
  if (!MODELS.some((m) => text.includes(m.name.toLowerCase()))) {
    line.inferredFields.push("currentModelId");
  }
  line.inferredFields.push("label", "qualityRequirement");
  return [line];
}
