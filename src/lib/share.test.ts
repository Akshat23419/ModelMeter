import { beforeEach, describe, expect, it } from "vitest";
import { LeadValidationError, validateLead } from "./leads";
import {
  buildPublicReport,
  createReportId,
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
    const { backend } = await saveReport(report);
    expect(backend).toBe("memory");
    const fetched = await getReport(report.id);
    expect(fetched?.id).toBe(report.id);
    expect(fetched?.summary.monthlySavingsUsd).toBe(
      report.summary.monthlySavingsUsd,
    );
    expect(await getReport("does-not-exist-1234")).toBeNull();
  });

  it("saves leads separately from reports", async () => {
    const report = buildPublicReport(VALID_LINES);
    await saveReport(report);
    const { lead, backend } = await saveLead(
      validateLead({
        email: "ada@example.com",
        company: "Acme",
        reportId: report.id,
      }),
    );
    expect(backend).toBe("memory");
    expect(lead.email).toBe("ada@example.com");
    // The public report still carries no trace of the lead.
    const fetched = await getReport(report.id);
    expect(JSON.stringify(fetched)).not.toContain("ada@example.com");
    expect(JSON.stringify(fetched)).not.toContain("Acme");
  });
});
