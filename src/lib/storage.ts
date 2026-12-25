import type { LeadInput } from "./leads";
import { stripLeadFields, type PublicReport } from "./reports";

/**
 * Storage abstraction for leads + reports (Day 5).
 *
 * Production: Supabase (Postgres) via its PostgREST API with plain
 * fetch — no SDK dependency. Set SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY (server-side only; the service role
 * bypasses row-level security, so it must never reach the client)
 * and create the tables with supabase/schema.sql.
 *
 * Zero-config fallback: in-memory maps on globalThis, so a reviewer
 * can clone, run, capture a lead and open a share link with no
 * accounts or keys. Honest limitation: memory is per server
 * instance and lost on restart/redeploy — fine for local dev and
 * review, NOT production persistence. The API response reports
 * which backend stored the record so this is never silent.
 */

export type StorageBackend = "supabase" | "memory";

export interface StoredLead extends LeadInput {
  id: string;
  createdAt: string;
}

interface MemoryStore {
  leads: Map<string, StoredLead>;
  reports: Map<string, PublicReport>;
}

// globalThis so Next.js dev HMR / route bundles share one store.
const globalStore = globalThis as typeof globalThis & {
  __modelmeterStore?: MemoryStore;
};
function memoryStore(): MemoryStore {
  globalStore.__modelmeterStore ??= { leads: new Map(), reports: new Map() };
  return globalStore.__modelmeterStore;
}

function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

export function storageBackend(): StorageBackend {
  return supabaseConfig() ? "supabase" : "memory";
}

async function supabaseRequest(
  path: string,
  init: RequestInit,
): Promise<Response> {
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase is not configured");
  const res = await fetch(`${config.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  if (!res.ok) {
    // Never surface provider bodies to clients; log status only.
    throw new Error(`Supabase request failed (${res.status})`);
  }
  return res;
}

export async function saveLead(
  lead: LeadInput,
): Promise<{ lead: StoredLead; backend: StorageBackend }> {
  const stored: StoredLead = {
    ...lead,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  if (supabaseConfig()) {
    await supabaseRequest("leads", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        id: stored.id,
        email: stored.email,
        company: stored.company ?? null,
        role: stored.role ?? null,
        spend_band: stored.spendBand ?? null,
        intent: stored.intent,
        report_id: stored.reportId ?? null,
        created_at: stored.createdAt,
      }),
    });
    return { lead: stored, backend: "supabase" };
  }
  memoryStore().leads.set(stored.id, stored);
  return { lead: stored, backend: "memory" };
}

export async function saveReport(
  report: PublicReport,
): Promise<{ backend: StorageBackend }> {
  // Store only the stripped public payload — lead fields cannot ride along.
  const clean = stripLeadFields(report);
  if (supabaseConfig()) {
    await supabaseRequest("reports", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        id: clean.id,
        payload: clean,
        created_at: clean.createdAt,
      }),
    });
    return { backend: "supabase" };
  }
  memoryStore().reports.set(clean.id, clean);
  return { backend: "memory" };
}

export async function getReport(id: string): Promise<PublicReport | null> {
  if (supabaseConfig()) {
    const res = await supabaseRequest(
      `reports?id=eq.${encodeURIComponent(id)}&select=payload`,
      { method: "GET" },
    );
    const rows = (await res.json()) as Array<{ payload: PublicReport }>;
    return rows[0] ? stripLeadFields(rows[0].payload) : null;
  }
  const report = memoryStore().reports.get(id);
  return report ? stripLeadFields(report) : null;
}

/** Test hook: clear the in-memory fallback between unit tests. */
export function __clearMemoryStoreForTests(): void {
  globalStore.__modelmeterStore = { leads: new Map(), reports: new Map() };
}
