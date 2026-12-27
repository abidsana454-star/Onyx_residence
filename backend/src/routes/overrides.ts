import { Router, type Request } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { requirePermission } from "../auth/middleware.js";

/**
 * Status + price per unit for projects whose units ship with the app (e.g. Magnolia Trace).
 * Saved as one JSON file on disk (STORAGE_DIR/unit-overrides.json), so it survives restarts even in memory mode.
 *   GET /api/projects/:projectId/unit-overrides           → { overrides: { "G.1.27": { status, price, updatedAt } } }
 *   PUT /api/admin/projects/:projectId/unit-overrides     { changes: { "G.1.27": { status?, price? } } }   (admins)
 */
export type Override = { status?: "available" | "reserved" | "sold"; price?: number | null; updatedAt: string; by?: string };
type Db = Record<string, Record<string, Override>>;

const STATUSES = new Set(["available", "reserved", "sold"]);
const CODE = /^[A-Za-z0-9][A-Za-z0-9.\-_]{0,23}$/;
const PROJECT = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function overridesRouter(
  file = path.join(process.env.STORAGE_DIR || path.resolve("storage"), "unit-overrides.json"),
  onSaved?: (req: Request, projectId: string, summary: string) => void
) {
  const r = Router();
  let cache: Db | null = null;
  let queue = Promise.resolve();
  const load = async (): Promise<Db> => {
    if (cache) return cache;
    try {
      cache = JSON.parse(await fs.readFile(file, "utf8")) as Db;
    } catch {
      cache = {};
    }
    return cache;
  };
  const save = (db: Db) =>
    (queue = queue.then(async () => {
      await fs.mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(db, null, 1));
      await fs.rename(tmp, file); // atomic: never a half-written file
    }));

  r.get("/projects/:projectId/unit-overrides", async (req, res) => {
    if (!PROJECT.test(req.params.projectId)) return res.status(404).json({ error: { code: "not_found", message: "Unknown project" } });
    const db = await load();
    res.setHeader("Cache-Control", "no-store");
    res.json({ overrides: db[req.params.projectId] ?? {} });
  });

  r.put("/admin/projects/:projectId/unit-overrides", requirePermission("units:import"), async (req, res) => {
    const pid = req.params.projectId;
    const changes = req.body?.changes;
    const bad = (message: string) => res.status(422).json({ error: { code: "invalid", message } });
    if (!PROJECT.test(pid)) return bad("Unknown project");
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) return bad("Send { changes: { <unit code>: { status, price } } }");
    const entries = Object.entries(changes as Record<string, unknown>);
    if (!entries.length || entries.length > 2000) return bad("1–2000 units per request");
    const db = await load();
    const proj = { ...(db[pid] ?? {}) };
    const now = new Date().toISOString();
    const notes: string[] = [];
    for (const [code, raw] of entries) {
      if (!CODE.test(code)) return bad(`Invalid unit code: ${code}`);
      const c = (raw ?? {}) as { status?: unknown; price?: unknown };
      const next: Override = { ...proj[code], updatedAt: now, by: req.session?.email };
      if (c.status !== undefined) {
        if (!STATUSES.has(String(c.status))) return bad(`${code}: status must be available, reserved or sold`);
        next.status = c.status as Override["status"];
      }
      if (c.price !== undefined) {
        if (c.price === null || c.price === "") next.price = null;
        else {
          const n = Number(c.price);
          if (!Number.isFinite(n) || n < 0 || n > 1e12) return bad(`${code}: price must be a positive number`);
          next.price = Math.round(n);
        }
      }
      const was = proj[code] ?? {};
      const bits = [
        next.status !== undefined && next.status !== was.status ? `status → ${next.status}` : "",
        next.price !== undefined && next.price !== was.price ? `price → ${next.price === null ? "on request" : next.price.toLocaleString("en-US")}` : "",
      ].filter(Boolean);
      if (bits.length) notes.push(`${code} ${bits.join(", ")}`);
      proj[code] = next;
    }
    db[pid] = proj;
    await save(db);
    if (notes.length) onSaved?.(req, pid, `${pid}: ${notes.length === 1 ? notes[0] : `${notes.length} homes — ${notes.slice(0, 3).join("; ")}${notes.length > 3 ? "; …" : ""}`}`);
    res.json({ overrides: proj });
  });
  return r;
}
