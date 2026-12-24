import { validateLine } from "./cost-engine";
import { MODELS } from "./pricing";
import type { QualityRequirement, TaskType, WorkloadLine } from "./types";

/**
 * Plain-English intake contract (Day 4).
 *
 * This is the ONLY place an LLM touches ModelMeter: it turns a user's
 * description into structured workload lines. Everything the model
 * returns is treated as untrusted input and validated here against the
 * same catalogue, enums and numeric ranges the deterministic engine
 * enforces, before a human reviews/edits it. Cost math never sees raw
 * LLM output.
 */

export const MAX_DESCRIPTION_CHARS = 2_000;
export const MAX_EXTRACTED_LINES = 10;

export const EXTRACTABLE_FIELDS = [
  "label",
  "currentModelId",
  "requestsPerMonth",
  "avgInputTokens",
  "avgOutputTokens",
  "taskType",
  "qualityRequirement",
  "repeatedPrefixShare",
  "batchableShare",
] as const;

export type ExtractableField = (typeof EXTRACTABLE_FIELDS)[number];

/** One extracted line plus which fields the model had to infer. */
export interface ExtractedLine extends Omit<WorkloadLine, "id"> {
  inferredFields: ExtractableField[];
}

export class IntakeValidationError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(`Invalid LLM intake output: ${issues.join("; ")}`);
    this.name = "IntakeValidationError";
    this.issues = issues;
  }
}

const TASK_TYPES: TaskType[] = [
  "chat",
  "classification-extraction",
  "summarisation",
  "code-generation",
  "rag-qa",
  "agentic",
];
const QUALITY_REQUIREMENTS: QualityRequirement[] = [
  "must-stay-frontier",
  "good-enough",
  "cheapest-that-works",
];
// Same sanity caps as the cost engine's validateLine.
const MAX_REQUESTS_PER_MONTH = 10_000_000_000;
const MAX_AVG_TOKENS = 10_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkNumber(
  issues: string[],
  where: string,
  field: string,
  value: unknown,
  min: number,
  max: number,
): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  ) {
    issues.push(`${where}.${field} must be a number between ${min} and ${max}`);
    return min;
  }
  return value;
}

/**
 * Validate untrusted LLM output (already-parsed JSON) into extracted
 * lines. Throws IntakeValidationError listing every problem found —
 * the caller falls back to the manual form; nothing is silently fixed
 * up or invented.
 */
export function validateIntakeOutput(payload: unknown): ExtractedLine[] {
  const issues: string[] = [];
  if (!isRecord(payload)) {
    throw new IntakeValidationError(["root must be a JSON object"]);
  }
  const rawLines = payload.lines;
  if (!Array.isArray(rawLines) || rawLines.length === 0) {
    throw new IntakeValidationError(["lines must be a non-empty array"]);
  }
  if (rawLines.length > MAX_EXTRACTED_LINES) {
    issues.push(`lines must contain at most ${MAX_EXTRACTED_LINES} entries`);
  }

  const lines: ExtractedLine[] = rawLines
    .slice(0, MAX_EXTRACTED_LINES)
    .map((raw, i) => {
      const where = `lines[${i}]`;
      if (!isRecord(raw)) {
        issues.push(`${where} must be an object`);
        raw = {};
      }
      const label =
        typeof raw.label === "string" && raw.label.trim().length > 0
          ? raw.label.trim().slice(0, 80)
          : (issues.push(`${where}.label must be a non-empty string`),
            `Workload ${i + 1}`);
      const currentModelId =
        typeof raw.currentModelId === "string" &&
        MODELS.some((m) => m.id === raw.currentModelId)
          ? raw.currentModelId
          : (issues.push(
              `${where}.currentModelId must be a model id from the catalogue`,
            ),
            MODELS[0].id);
      const taskType = TASK_TYPES.includes(raw.taskType as TaskType)
        ? (raw.taskType as TaskType)
        : (issues.push(`${where}.taskType is not a known task type`), "chat" as TaskType);
      const qualityRequirement = QUALITY_REQUIREMENTS.includes(
        raw.qualityRequirement as QualityRequirement,
      )
        ? (raw.qualityRequirement as QualityRequirement)
        : (issues.push(
            `${where}.qualityRequirement is not a known quality requirement`,
          ),
          "good-enough" as QualityRequirement);

      let inferredFields: ExtractableField[] = [];
      if (raw.inferredFields !== undefined) {
        if (
          !Array.isArray(raw.inferredFields) ||
          raw.inferredFields.some(
            (f: unknown) =>
              !EXTRACTABLE_FIELDS.includes(f as ExtractableField),
          )
        ) {
          issues.push(
            `${where}.inferredFields must be an array of known field names`,
          );
        } else {
          inferredFields = [...new Set(raw.inferredFields)] as ExtractableField[];
        }
      }

      const line: ExtractedLine = {
        label,
        currentModelId,
        requestsPerMonth: checkNumber(
          issues, where, "requestsPerMonth", raw.requestsPerMonth,
          0, MAX_REQUESTS_PER_MONTH,
        ),
        avgInputTokens: checkNumber(
          issues, where, "avgInputTokens", raw.avgInputTokens,
          0, MAX_AVG_TOKENS,
        ),
        avgOutputTokens: checkNumber(
          issues, where, "avgOutputTokens", raw.avgOutputTokens,
          0, MAX_AVG_TOKENS,
        ),
        taskType,
        qualityRequirement,
        repeatedPrefixShare: checkNumber(
          issues, where, "repeatedPrefixShare", raw.repeatedPrefixShare, 0, 1,
        ),
        batchableShare: checkNumber(
          issues, where, "batchableShare", raw.batchableShare, 0, 1,
        ),
        inferredFields,
      };

      // Final gate: the exact validation the deterministic engine runs.
      try {
        validateLine({ ...line, id: `extracted-${i}` });
      } catch (e) {
        issues.push(
          `${where} failed engine validation: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
      return line;
    });

  if (issues.length > 0) throw new IntakeValidationError(issues);
  return lines;
}

/**
 * Parse the model's message content as JSON, then validate it.
 * Tolerates a ```json fence (some OpenAI-compatible providers add one
 * despite instructions); anything else malformed throws.
 */
export function parseIntakeJson(content: string): ExtractedLine[] {
  const text = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new IntakeValidationError(["model did not return valid JSON"]);
  }
  return validateIntakeOutput(parsed);
}
