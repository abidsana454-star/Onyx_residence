import { promises as dns } from "node:dns";
import net from "node:net";
import type { AdminStore, ProjectRec } from "../auth/store.js";
import type { InventoryStore, InvUnit, Status, UnitChange } from "../admin/inventory.js";
import type { JobQueue } from "../jobs/queue.js";
import { sheetCsvUrl, type SyncSettings } from "../projects/automation.js";

/**
 * P9 week 31 — "Data sync": status (and price) come from the client's own Google Sheet / CSV / JSON link,
 * on a schedule (every 15 min … daily) or with "Sync now". Only units that really change are written; each run is
 * in the audit log. Unknown codes and bad values are reported, never guessed.
 *
 * Safety: the server fetches a link an admin typed, so — https only, never addresses inside our own network
 * (localhost, 10.x, 192.168.x, 169.254.x cloud metadata …), 15 s timeout, 5 MB max, at most 3 redirects, each checked.
 */
export type SyncRow = { code: string; status?: Status; price?: number | null; line: number };
export type SyncPlan = {
  rows: number;
  changes: (UnitChange & { code: string; before: { status: Status; price: number | null } })[];
  unknown: string[];
  invalid: { line: number; message: string }[];
  unchanged: number;
};

const MAX_BYTES = 5 * 1024 * 1024;
const STATUS_WORDS: Record<string, Status> = {
  available: "available", free: "available", open: "available", "for sale": "available", "دستیاب": "available",
  reserved: "reserved", hold: "reserved", "on hold": "reserved", booked: "reserved", booking: "reserved",
  sold: "sold", "sold out": "sold", closed: "sold",
};

/* ---------------- fetching a link safely ---------------- */
export function privateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:") && privateAddress(v.slice(7));
}

export type Fetcher = (url: string) => Promise<{ status: number; contentType: string; body: string }>;

export function safeFetcher(opts: { allowLocal?: boolean; lookup?: (host: string) => Promise<string[]> } = {}): Fetcher {
  const lookup = opts.lookup ?? (async (h: string) => (await dns.lookup(h, { all: true })).map((a) => a.address));
  return async (start) => {
    let url = start;
    for (let hop = 0; hop < 4; hop++) {
      const u = new URL(url);
      const local = opts.allowLocal && ["localhost", "127.0.0.1"].includes(u.hostname);
      if (u.protocol !== "https:" && !(local && u.protocol === "http:")) throw new Error("Only https:// links can be synced");
      if (!local) {
        const ips = net.isIP(u.hostname) ? [u.hostname] : await lookup(u.hostname);
        if (!ips.length) throw new Error(`${u.hostname} doesn't exist`);
        if (ips.some(privateAddress)) throw new Error("This link points inside a private network — not allowed");
      }
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 15_000);
      try {
        const r = await fetch(url, { redirect: "manual", signal: ctl.signal, headers: { "User-Agent": "OnyxRenders-DataSync/1.0", Accept: "text/csv, application/json, text/plain, */*" } });
        if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
          url = new URL(r.headers.get("location")!, url).toString();
          continue;
        }
        const len = Number(r.headers.get("content-length") ?? 0);
        if (len > MAX_BYTES) throw new Error("The file is larger than 5 MB");
        const reader = r.body?.getReader();
        const parts: Uint8Array[] = [];
        let size = 0;
        if (reader)
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.length;
            if (size > MAX_BYTES) {
              ctl.abort();
              throw new Error("The file is larger than 5 MB");
            }
            parts.push(value);
          }
        return { status: r.status, contentType: r.headers.get("content-type") ?? "", body: Buffer.concat(parts).toString("utf8") };
      } catch (e) {
        if ((e as Error).name === "AbortError") throw new Error("The link took longer than 15 seconds to answer");
        throw e;
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error("Too many redirects");
  };
}

/* ---------------- reading the file ---------------- */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  const t = text.replace(/^﻿/, "");
  const sep = (t.split(/\r?\n/, 1)[0].match(/;/g)?.length ?? 0) > (t.split(/\r?\n/, 1)[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((c) => c.trim()));
}

const num = (v: unknown): number | null | "bad" => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/[,\s]|PKR|USD|Rs\.?|\$/gi, "").trim();
  if (!s || s === "-" || /^(on ?request|tbc|n\/?a)$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : "bad";
};

/** CSV or JSON text → rows. Columns (any order, any case): code / unit / unit code · status · price. */
export function parseRows(text: string, format: SyncSettings["format"], contentType = ""): { rows: SyncRow[]; invalid: { line: number; message: string }[] } {
  const invalid: { line: number; message: string }[] = [];
  const isJson = format === "json" || (format === "auto" && (/json/.test(contentType) || /^\s*[[{]/.test(text)));
  let records: { line: number; get: (k: string) => unknown }[] = [];
  if (isJson) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return { rows: [], invalid: [{ line: 0, message: "The file is not valid JSON" }] };
    }
    const list = Array.isArray(data) ? data : Array.isArray((data as { units?: unknown })?.units) ? (data as { units: unknown[] }).units : null;
    if (!list) return { rows: [], invalid: [{ line: 0, message: 'JSON must be a list, or { "units": [...] }' }] };
    records = list.map((o, i) => {
      const lower = new Map(Object.entries((o ?? {}) as Record<string, unknown>).map(([k, v]) => [k.toLowerCase().replace(/[\s_-]/g, ""), v]));
      return { line: i + 1, get: (k: string) => lower.get(k) };
    });
  } else {
    const all = parseCsv(text);
    if (!all.length) return { rows: [], invalid: [{ line: 0, message: "The file is empty" }] };
    const head = all[0].map((h) => h.toLowerCase().replace(/[\s_-]/g, ""));
    records = all.slice(1).map((r, i) => ({ line: i + 2, get: (k: string) => (head.indexOf(k) >= 0 ? r[head.indexOf(k)] : undefined) }));
    if (!["code", "unit", "unitcode"].some((k) => head.includes(k))) return { rows: [], invalid: [{ line: 1, message: 'The first row must name the columns: "code", "status", "price"' }] };
  }
  const rows: SyncRow[] = [];
  for (const r of records) {
    const code = String(r.get("code") ?? r.get("unitcode") ?? r.get("unit") ?? "").trim().toUpperCase();
    if (!code) continue;
    const row: SyncRow = { code, line: r.line };
    const st = r.get("status");
    if (st !== undefined && String(st).trim()) {
      const s = STATUS_WORDS[String(st).trim().toLowerCase()];
      if (!s) invalid.push({ line: r.line, message: `${code}: status "${st}" — use available, reserved or sold` });
      else row.status = s;
    }
    const pr = r.get("price");
    if (pr !== undefined) {
      const n = num(pr);
      if (n === "bad") invalid.push({ line: r.line, message: `${code}: price "${pr}" is not a number` });
      else row.price = n;
    }
    rows.push(row);
  }
  return { rows, invalid };
}

/** What a sync would change (pure). */
export function planSync(rows: SyncRow[], units: InvUnit[], fields: SyncSettings["fields"]): SyncPlan {
  const byCode = new Map(units.map((u) => [u.code.toUpperCase(), u]));
  const plan: SyncPlan = { rows: rows.length, changes: [], unknown: [], invalid: [], unchanged: 0 };
  const seen = new Set<string>();
  for (const r of rows) {
    const u = byCode.get(r.code);
    if (!u) {
      plan.unknown.push(r.code);
      continue;
    }
    if (seen.has(u.id)) {
      plan.invalid.push({ line: r.line, message: `${r.code} appears twice — the first row is used` });
      continue;
    }
    seen.add(u.id);
    const ch: UnitChange = { id: u.id };
    if (fields.includes("status") && r.status && r.status !== u.status) ch.status = r.status;
    if (fields.includes("price") && r.price !== undefined && r.price !== u.price) {
      // an empty price on an unsold home would hide its price — only accept empty for sold homes
      if (r.price === null && (r.status ?? u.status) !== "sold") plan.invalid.push({ line: r.line, message: `${r.code}: price is empty — kept the current price` });
      else ch.price = r.price;
    }
    if (ch.status !== undefined || ch.price !== undefined) plan.changes.push({ ...ch, code: u.code, before: { status: u.status, price: u.price } });
    else plan.unchanged++;
  }
  return plan;
}

export type SyncResult = SyncPlan & { applied: boolean; url: string };

export function createDataSync(store: AdminStore, inv: InventoryStore, opts: { fetcher?: Fetcher; onChanged?: (p: ProjectRec) => void } = {}) {
  const fetcher = opts.fetcher ?? safeFetcher({ allowLocal: process.env.NODE_ENV !== "production" });

  async function run(p: ProjectRec, apply: boolean, by: string | null): Promise<SyncResult> {
    const s = p.automation.sync;
    if (!s.url) throw new Error("No link set");
    const url = sheetCsvUrl(s.url);
    const res = await fetcher(url);
    if (res.status === 401 || res.status === 403) throw new Error("The link is private — share the sheet as \"Anyone with the link can view\"");
    if (res.status >= 400) throw new Error(`The link answered HTTP ${res.status}`);
    if (/<html/i.test(res.body.slice(0, 500))) throw new Error("The link opened a web page, not a CSV / JSON file (Google Sheets: share it, the CSV link is made automatically)");
    const parsed = parseRows(res.body, s.format, res.contentType);
    const plan = planSync(parsed.rows, await inv.allUnits(p.id), s.fields);
    plan.invalid.unshift(...parsed.invalid);
    if (apply && plan.changes.length) {
      await inv.updateUnits(p.id, plan.changes.map(({ id, status, price }) => ({ id, ...(status !== undefined ? { status } : {}), ...(price !== undefined ? { price } : {}) })));
      const st = plan.changes.filter((c) => c.status).length;
      const pr = plan.changes.filter((c) => c.price !== undefined).length;
      await store.addAudit({
        organizationId: p.organizationId, actorId: by, actorEmail: by ? "" : "data-sync", actorName: by ? null : "Data sync (automatic)", action: "sync.import", entity: "project", entityId: p.id, details: { url, changes: plan.changes.length },
        summary: `${p.name}: data sync — ${plan.changes.length} unit${plan.changes.length === 1 ? "" : "s"} updated (${st} status, ${pr} price): ${plan.changes.slice(0, 8).map((c) => `${c.code}${c.status ? ` → ${c.status}` : ""}`).join(", ")}${plan.changes.length > 8 ? " …" : ""}`,
      });
      opts.onChanged?.(p);
    }
    return { ...plan, applied: apply, url };
  }

  async function record(p: ProjectRec, ok: boolean, message: string) {
    const fresh = (await store.getProject(p.id)) ?? p;
    await store.updateProjectExtras(p.id, { automation: { ...structuredClone(fresh.automation), sync: { ...fresh.automation.sync, lastRunAt: new Date().toISOString(), lastOk: ok, lastMessage: message.slice(0, 300) } } });
  }

  return { run, record };
}
export type DataSync = ReturnType<typeof createDataSync>;

export function registerSyncJobs(queue: JobQueue, store: AdminStore, sync: DataSync) {
  queue.handle("sync.import", async ({ job, progress }) => {
    const p = await store.getProject(String(job.payload.projectId));
    if (!p) throw new Error("Project not found");
    await progress(0.2, "Fetching the link");
    try {
      const r = await sync.run(p, true, job.createdBy);
      const msg = `${r.changes.length} updated · ${r.unchanged} unchanged${r.unknown.length ? ` · ${r.unknown.length} unknown code${r.unknown.length === 1 ? "" : "s"}` : ""}${r.invalid.length ? ` · ${r.invalid.length} problem${r.invalid.length === 1 ? "" : "s"}` : ""}`;
      await sync.record(p, true, msg);
      await progress(1, msg);
      return { changed: r.changes.length, unchanged: r.unchanged, unknown: r.unknown.slice(0, 50), invalid: r.invalid.slice(0, 50), changes: r.changes.slice(0, 200) };
    } catch (e) {
      await sync.record(p, false, (e as Error).message);
      throw e;
    }
  });
}

/** Every minute: queue a sync for each project whose time has come (one at a time per project). */
export function startSyncScheduler(queue: JobQueue, store: AdminStore, everyMs = 60_000) {
  const tick = async () => {
    const now = Date.now();
    for (const p of await store.listProjects({})) {
      const s = p.automation.sync;
      if (!s.enabled || !s.url) continue;
      const last = s.lastRunAt ? Date.parse(s.lastRunAt) : 0;
      if (now - last < s.everyMinutes * 60_000) continue;
      await queue.add({ type: "sync.import", projectId: p.id, organizationId: p.organizationId, title: `Data sync · ${p.name}`, payload: { projectId: p.id }, dedupeKey: `sync:${p.id}`, maxAttempts: 2 });
    }
  };
  const t = setInterval(() => void tick().catch((e) => console.error("[sync] scheduler:", e)), everyMs);
  t.unref?.();
  return () => clearInterval(t);
}
