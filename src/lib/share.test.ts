import { beforeEach, describe, expect, it } from "vitest";
import { LeadValidationError, validateLead } from "./leads";
import {
  buildPublicReport,
  createReportId,
  decodeReportToken,
  encodeReportToken,
  stripLeadFields,
} from "./reports";
import {
  __clearMemoryStoreForTests,
  getReport,
  saveLead,
  saveReport,
  storageBackend,
} from "./storage";

const VALID_LINES = {
  lines: [
    {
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
  ],
};

describe("lead validation", () => {
  it("accepts a minimal lead and normalises the email", () => {
    const lead = validateLead({ email: "  Ada@Example.COM " });
    expect(lead.email).toBe("ada@example.com");
    expect(lead.intent).toBe("report");
    expect(lead.company).toBeUndefined();
  });

  it("accepts optional company/role/spend band/intent/report id", () => {
    const lead = validateLead({
      email: "ada@example.com",
      company: "Acme",
      role: "CTO",
      spendBand: "1000-10000",
      intent: "meterline-call",
      reportId: "abcDEF123-_abcDEF123-_",
    });
    expect(lead).toMatchObject({
      company: "Acme",
      spendBand: "1000-10000",
      intent: "meterline-call",
    });
  });

  it("rejects bad emails, bands, intents and report ids", () => {
    for (const bad of [
      { email: "not-an-email" },
      { email: "a@b" },
      { email: "" },
      { email: "ada@example.com", spendBand: "lots" },
      { email: "ada@example.com", intent: "spam-me" },
      { email: "ada@example.com", reportId: "../../etc" },
      { email: "ada@example.com", company: "x".repeat(121) },
      "nope",
      null,
    ]) {
      expect(() => validateLead(bad)).toThrow(LeadValidationError);
    }
  });

  it("drops unknown fields instead of storing them", () => {
    const lead = validateLead({
      email: "ada@example.com",
      isAdmin: true,
      password: "hunter2",
    }) as unknown as Record<string, unknown>;
    expect(lead.isAdmin).toBeUndefined();
    expect(lead.password).toBeUndefined();
  });
});

describe("public reports", () => {
  it("creates unguessable, unique, URL-safe ids", () => {
    const ids = new Set(Array.from({ length: 100 }, createReportId));
    expect(ids.size).toBe(100);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it("recomputes numbers server-side and ignores client-sent totals", () => {
    const report = buildPublicReport({
      ...VALID_LINES,
      monthlySavingsUsd: 999_999,
      summary: { monthlySavingsUsd: 999_999 },
    });
    expect(report.summary.monthlySavingsUsd).toBeGreaterThan(0);
    expect(report.summary.monthlySavingsUsd).not.toBe(999_999);
    expect(report.summary.perLine).toHaveLength(1);
    expect(report.summary.annualSavingsUsd).toBeCloseTo(
      report.summary.monthlySavingsUsd * 12,
    );
  });

  it("never puts lead data in the public payload, even if sent", () => {
    const report = buildPublicReport({
      ...VALID_LINES,
      email: "ada@example.com",
      company: "Acme",
      role: "CTO",
      spendBand: "10000-plus",
    });
    const serialised = JSON.stringify(report);
    expect(serialised).not.toContain("ada@example.com");
    expect(serialised).not.toContain("Acme");
    expect(serialised).not.toContain("spendBand");
  });

  it("stripLeadFields removes lead keys recursively", () => {
    const dirty = {
      id: "x",
      email: "ada@example.com",
      nested: { company: "Acme", keep: 1, list: [{ role: "CTO", keep: 2 }] },
    };
    expect(stripLeadFields(dirty)).toEqual({
      id: "x",
      nested: { keep: 1, list: [{ keep: 2 }] },
    });
  });

  it("rejects invalid workloads", () => {
    expect(() => buildPublicReport({ lines: [] })).toThrow();
    expect(() =>
      buildPublicReport({
        lines: [{ ...VALID_LINES.lines[0], currentModelId: "nope/model" }],
      }),
    ).toThrow();
  });
});

describe("storage fallback (zero config)", () => {
  beforeEach(() => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    __clearMemoryStoreForTests();
  });

  it("reports the memory backend when Supabase is not configured", () => {
    expect(storageBackend()).toBe("memory");
  });

  it("saves and reads back a report; unknown ids return null", async () => {
    const report = buildPublicReport(VALID_LINES);
    const { backend, id } = await saveReport(report);
    // No Supabase configured: the id is a stateless token, so the
    // link still resolves after the in-memory store is wiped —
    // the serverless case where POST and GET hit different
    // instances (the live 404 this fixes).
    expect(backend).toBe("stateless");
    __clearMemoryStoreForTests();
    const fetched = await getReport(id);
    expect(fetched?.id).toBe(id);
    expect(fetched?.summary.monthlySavingsUsd).toBe(
      report.summary.monthlySavingsUsd,
    );
    expect(await getReport("does-not-exist-1234")).toBeNull();
  });

  it("stateless tokens round-trip with no lead data and real math", () => {
    const report = buildPublicReport({
      ...VALID_LINES,
      email: "ada@example.com",
      company: "Acme",
    });
    const token = encodeReportToken(report);
    expect(token).toMatch(/^v1_[A-Za-z0-9_-]+$/);
    const decoded = decodeReportToken(token);
    expect(decoded?.summary).toEqual(report.summary);
    expect(JSON.stringify(decoded)).not.toContain("ada@example.com");
    expect(JSON.stringify(decoded)).not.toContain("Acme");
  });

  it("rejects tampered or malformed stateless tokens", () => {
    const token = encodeReportToken(buildPublicReport(VALID_LINES));
    expect(decodeReportToken("v1_not-a-real-token")).toBeNull();
    expect(decodeReportToken(token.slice(0, -6))).toBeNull();
    expect(decodeReportToken("plain-stored-id-1234")).toBeNull();
    expect(decodeReportToken(`v1_${"A".repeat(9000)}`)).toBeNull();
  });

  it("saves leads separately from reports", async () => {
    const report = buildPublicReport(VALID_LINES);
    const { id } = await saveReport(report);
    const { lead, backend } = await saveLead(
      validateLead({
        email: "ada@example.com",
        company: "Acme",
        reportId: id,
      }),
    );
    expect(backend).toBe("memory");
    expect(lead.email).toBe("ada@example.com");
    // The public report still carries no trace of the lead.
    const fetched = await getReport(id);
    expect(JSON.stringify(fetched)).not.toContain("ada@example.com");
    expect(JSON.stringify(fetched)).not.toContain("Acme");
  });
});
