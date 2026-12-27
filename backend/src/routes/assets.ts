import { Router, type NextFunction, type Request, type Response } from "express";
import { canSeeOrg } from "../auth/access.js";
import { getSession, requirePermission } from "../auth/middleware.js";
import type { AdminStore, FileRec, ProjectRec } from "../auth/store.js";
import { variantLinks } from "../media/variants.js";
import type { StorageDriver } from "../storage/driver.js";
import { rateLimit } from "../security/middleware.js";
import { audit } from "../admin/audit.js";
import type { InventoryStore, ViewFrames, ViewSlot } from "../admin/inventory.js";

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const LINK_TTL = Number(process.env.FILE_LINK_TTL_SECONDS || 2 * 3600);
const SLOTS: ViewSlot[] = ["day", "night"];
const KEY = /^[a-z0-9][a-z0-9-]{0,39}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const keyOf = (label: string) => label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "view";

/** Mask polygon from the editor: [[x,y],...] in % of the frame, 3..4000 points. */
function cleanPoints(raw: unknown): [number, number][] | null {
  if (!Array.isArray(raw) || raw.length < 3 || raw.length > 4000) return null;
  const out: [number, number][] = [];
  for (const p of raw) {
    const x = Number((p as unknown[])?.[0]), y = Number((p as unknown[])?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < -0.5 || x > 100.5 || y < -0.5 || y > 100.5) return null;
    out.push([Math.round(Math.min(100, Math.max(0, x)) * 1000) / 1000, Math.round(Math.min(100, Math.max(0, y)) * 1000) / 1000]);
  }
  return out;
}

/**
 * Asset management (roadmap week 25): camera views with day / night frames, masks per frame, safe frame replacement,
 * cache clearing, plans validation report, and the public views endpoint. Mounted at /api.
 */
export function assetsRouter(store: AdminStore, inv: InventoryStore, storage: StorageDriver, hooks: { onAssetsChanged?: (slug: string) => void } = {}) {
  const r = Router();
  const apiBase = (req: Request) => process.env.PUBLIC_API_URL || `${req.protocol}://${req.get("host")}`;
  const changed = (p: ProjectRec) => hooks.onAssetsChanged?.(p.slug);

  async function ownProject(req: Request, res: Response) {
    const p = await store.getProject(req.params.id);
    if (!p || !canSeeOrg(req.session!, p.organizationId)) {
      res.status(404).json({ error: { code: "not_found", message: "Project not found" } });
      return null;
    }
    return p;
  }
  const framesById = async (projectId: string) => new Map((await store.listFiles({ projectId, kind: "FRAME" })).map((f) => [f.id, f]));
  const frameJson = async (req: Request, f: FileRec | undefined, version: number) =>
    f
      ? {
          id: f.id, name: f.name, width: Number(f.meta.width ?? 0), height: Number(f.meta.height ?? 0), status: f.status,
          url: f.status === "READY" ? `${await storage.signedGetUrl(f.key, f.id, LINK_TTL, apiBase(req))}&v=${version}` : null,
          // P9: smaller WebP / AVIF copies once the background job has made them (null until then → `url` is used)
          sizes: f.status === "READY" ? variantLinks(f, apiBase(req)) : null,
        }
      : null;
  async function viewsJson(req: Request, projectId: string) {
    const files = await framesById(projectId);
    const views = await inv.views(projectId);
    return Promise.all(
      views.map(async (v) => ({
        ...v,
        frameFiles: {
          day: await Promise.all(v.frames.day.map((id) => frameJson(req, files.get(id), v.version))),
          night: await Promise.all(v.frames.night.map((id) => frameJson(req, files.get(id), v.version))),
        },
      }))
    );
  }

  /* ───────────── views manager ───────────── */
  r.get(
    "/admin/projects/:id/views",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      res.setHeader("Cache-Control", "no-store");
      res.json({ views: await viewsJson(req, p.id) });
    })
  );

  r.post(
    "/admin/projects/:id/views",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const label = str(req.body?.label, 60);
      if (label.length < 2) return res.status(422).json({ error: { code: "invalid", message: "Give the view a name, e.g. Aerial south", fields: { label: "2–60 characters" } } });
      const existing = await inv.views(p.id);
      let key = str(req.body?.key, 40).toLowerCase() || keyOf(label);
      if (!KEY.test(key)) return res.status(422).json({ error: { code: "invalid", message: "Key: lowercase letters, digits and dashes", fields: { key: "Invalid" } } });
      const base = key;
      for (let i = 2; existing.some((v) => v.key === key); i++) key = `${base}-${i}`;
      const v = await inv.createView(p.id, { key, label });
      await audit(store, req, { action: "view.create", entity: "view", entityId: v.id, organizationId: p.organizationId, summary: `${p.name}: added camera view “${label}”` });
      res.status(201).json({ view: v });
    })
  );

  r.put(
    "/admin/projects/:id/views/order",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const ids = Array.isArray(req.body?.ids) ? (req.body.ids as unknown[]).map(String) : [];
      const have = new Set((await inv.views(p.id)).map((v) => v.id));
      if (ids.length !== have.size || ids.some((i) => !have.has(i))) return res.status(422).json({ error: { code: "invalid", message: "Send every view once, in the new order" } });
      await inv.reorderViews(p.id, ids);
      changed(p);
      res.json({ views: await viewsJson(req, p.id) });
    })
  );

  r.patch(
    "/admin/projects/:id/views/:viewId",
    rateLimit({ windowMs: 60_000, max: 120 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const before = (await inv.views(p.id)).find((v) => v.id === req.params.viewId);
      if (!before) return res.status(404).json({ error: { code: "not_found", message: "View not found" } });
      const patch: { label?: string; frames?: ViewFrames; isDefault?: boolean } = {};
      if (req.body?.label !== undefined) {
        const label = str(req.body.label, 60);
        if (label.length < 2) return res.status(422).json({ error: { code: "invalid", message: "View name must be 2–60 characters", fields: { label: "2–60 characters" } } });
        patch.label = label;
      }
      if (req.body?.frames !== undefined) {
        const files = await framesById(p.id);
        const frames: ViewFrames = { day: [], night: [] };
        for (const slot of SLOTS) {
          const list = Array.isArray(req.body.frames?.[slot]) ? (req.body.frames[slot] as unknown[]).map(String) : [];
          if (list.length > 2000) return res.status(422).json({ error: { code: "invalid", message: "At most 2,000 frames per slot" } });
          if (new Set(list).size !== list.length) return res.status(422).json({ error: { code: "invalid", message: `A ${slot} frame is listed twice` } });
          const bad = list.find((id) => files.get(id)?.status !== "READY");
          if (bad) return res.status(422).json({ error: { code: "invalid", message: "A frame is unknown or still uploading — wait for the upload to finish" } });
          frames[slot] = list;
        }
        // all frames of a view must have the same size, otherwise masks can't line up
        const sizes = new Set([...frames.day, ...frames.night].map((id) => `${files.get(id)!.meta.width}×${files.get(id)!.meta.height}`));
        if (sizes.size > 1) return res.status(422).json({ error: { code: "mixed_sizes", message: `All frames of a view must have the same size — found ${[...sizes].slice(0, 4).join(", ")}` } });
        if (frames.night.length && frames.day.length && frames.night.length !== frames.day.length)
          return res.status(422).json({ error: { code: "invalid", message: `Night needs the same number of frames as day (${frames.day.length}), or none` } });
        patch.frames = frames;
      }
      if (req.body?.isDefault === true) patch.isDefault = true;
      const v = (await inv.updateView(p.id, before.id, patch))!;
      const notes = [
        patch.label && patch.label !== before.label ? `renamed to “${patch.label}”` : "",
        patch.frames ? `frames: ${before.frames.day.length}/${before.frames.night.length} → ${patch.frames.day.length}/${patch.frames.night.length} (day/night)` : "",
        patch.isDefault && !before.isDefault ? "set as default view" : "",
      ].filter(Boolean);
      if (notes.length) await audit(store, req, { action: "view.update", entity: "view", entityId: v.id, organizationId: p.organizationId, summary: `${p.name} · ${v.label}: ${notes.join(", ")}` });
      changed(p);
      res.json({ view: v });
    })
  );

  r.delete(
    "/admin/projects/:id/views/:viewId",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const v = (await inv.views(p.id)).find((x) => x.id === req.params.viewId);
      if (!v) return res.status(404).json({ error: { code: "not_found", message: "View not found" } });
      await inv.deleteView(p.id, v.id);
      // frame files that no other view uses are removed from storage too
      if (req.query.deleteFrames === "1") {
        const used = new Set((await inv.views(p.id)).flatMap((o) => [...o.frames.day, ...o.frames.night]));
        for (const id of [...v.frames.day, ...v.frames.night]) {
          if (used.has(id)) continue;
          const f = await store.getFile(id);
          if (f) {
            await storage.remove(f.key).catch(() => undefined);
            await store.deleteFile(f.id);
          }
        }
      }
      await audit(store, req, { action: "view.delete", entity: "view", entityId: v.id, organizationId: p.organizationId, summary: `${p.name}: deleted camera view “${v.label}”` });
      changed(p);
      res.status(204).end();
    })
  );

  /* safe replace: the new render must have the same size, so every mask still fits; cache is bumped */
  r.post(
    "/admin/projects/:id/views/:viewId/replace",
    rateLimit({ windowMs: 60_000, max: 120 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const v = (await inv.views(p.id)).find((x) => x.id === req.params.viewId);
      if (!v) return res.status(404).json({ error: { code: "not_found", message: "View not found" } });
      const slot = req.body?.slot === "night" ? "night" : "day";
      const index = Number(req.body?.index);
      const oldId = v.frames[slot][index];
      if (!Number.isInteger(index) || !oldId) return res.status(422).json({ error: { code: "invalid", message: "Pick the frame to replace" } });
      const files = await framesById(p.id);
      const old = files.get(oldId), next = files.get(String(req.body?.fileId ?? ""));
      if (!next || next.status !== "READY") return res.status(422).json({ error: { code: "invalid", message: "The new render isn't uploaded yet" } });
      if (old && (old.meta.width !== next.meta.width || old.meta.height !== next.meta.height)) {
        await storage.remove(next.key).catch(() => undefined);
        await store.deleteFile(next.id);
        return res.status(422).json({
          error: { code: "size_mismatch", message: `The new render is ${next.meta.width}×${next.meta.height} but the old one is ${old.meta.width}×${old.meta.height}. Export it at the same size so the clickable areas still line up.` },
        });
      }
      const frames = { day: [...v.frames.day], night: [...v.frames.night] };
      frames[slot][index] = next.id;
      const saved = (await inv.updateView(p.id, v.id, { frames, bumpVersion: true }))!;
      // the old file goes only if no other view still shows it
      const stillUsed = (await inv.views(p.id)).some((o) => [...o.frames.day, ...o.frames.night].includes(oldId));
      if (old && !stillUsed) {
        await storage.remove(old.key).catch(() => undefined);
        await store.deleteFile(old.id);
      }
      await audit(store, req, { action: "asset.replace", entity: "view", entityId: v.id, organizationId: p.organizationId, summary: `${p.name} · ${v.label}: replaced ${slot} frame ${index + 1} (“${old?.name ?? "?"}” → “${next.name}”), masks kept` });
      changed(p);
      res.json({ view: saved, frame: await frameJson(req, next, saved.version) });
    })
  );

  r.post(
    "/admin/projects/:id/cache/clear",
    rateLimit({ windowMs: 60_000, max: 20 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      for (const v of await inv.views(p.id)) await inv.updateView(p.id, v.id, { bumpVersion: true });
      changed(p);
      await audit(store, req, { action: "cache.clear", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: cleared the website cache` });
      res.json({ ok: true, clearedAt: new Date().toISOString() });
    })
  );

  /* ───────────── masks ───────────── */
  r.get(
    "/admin/projects/:id/views/:viewId/masks",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const frame = req.query.frame !== undefined ? Number(req.query.frame) : undefined;
      res.json({ masks: await inv.masks(p.id, req.params.viewId, Number.isInteger(frame) ? frame : undefined) });
    })
  );

  r.put(
    "/admin/projects/:id/views/:viewId/masks",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const v = (await inv.views(p.id)).find((x) => x.id === req.params.viewId);
      if (!v) return res.status(404).json({ error: { code: "not_found", message: "View not found" } });
      const frame = Number(req.body?.frame ?? 0);
      const frameCount = Math.max(v.frames.day.length, v.frames.night.length, 1);
      if (!Number.isInteger(frame) || frame < 0 || frame >= frameCount) return res.status(422).json({ error: { code: "invalid", message: `Frame must be 1–${frameCount}` } });
      const list = Array.isArray(req.body?.masks) ? (req.body.masks as Record<string, unknown>[]) : null;
      if (!list) return res.status(422).json({ error: { code: "invalid", message: "Send { frame, masks: [{ code, points }] }" } });
      if (list.length > 5000) return res.status(422).json({ error: { code: "invalid", message: "At most 5,000 masks per frame" } });
      const units = await inv.allUnits(p.id);
      const byCode = new Map(units.map((u) => [u.code.toUpperCase(), u]));
      const errors: string[] = [];
      const seen = new Set<string>();
      const clean: { unitId: string; points: [number, number][] }[] = [];
      list.forEach((m, i) => {
        const code = str(m?.code, 24).toUpperCase();
        const u = byCode.get(code);
        const pts = cleanPoints(m?.points);
        if (!code) errors.push(`Area ${i + 1}: choose its unit code`);
        else if (!u) errors.push(`Area ${i + 1}: unit ${code} doesn't exist in this project`);
        else if (seen.has(code)) errors.push(`Unit ${code} has two areas — keep one`);
        if (!pts) errors.push(`Area ${i + 1}${code ? ` (${code})` : ""}: outline is broken — run the pipeline again`);
        if (u && pts && !seen.has(code)) clean.push({ unitId: u.id, points: pts });
        if (code) seen.add(code);
      });
      if (errors.length) return res.status(422).json({ error: { code: "invalid", message: errors[0], errors: errors.slice(0, 200) } });
      const n = await inv.setMasks(p.id, v.id, frame, clean);
      await audit(store, req, { action: "masks.update", entity: "view", entityId: v.id, organizationId: p.organizationId, summary: `${p.name} · ${v.label}: saved ${n} clickable unit area${n === 1 ? "" : "s"} on frame ${frame + 1}` });
      changed(p);
      res.json({ saved: n, frame });
    })
  );

  /* ───────────── plans validation report ───────────── */
  r.get(
    "/admin/projects/:id/plans/report",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const plans = await store.listFiles({ projectId: p.id, kind: "PLAN" });
      const types = await inv.unitTypes(p.id);
      const units = await inv.allUnits(p.id);
      const typeCodes = new Set(types.map((t) => t.code));
      const unitCodes = new Set(units.map((u) => u.code.toUpperCase()));
      const issues: { level: "error" | "warn" | "ok"; message: string; fileId?: string }[] = [];
      const names = new Map<string, string[]>();
      for (const f of plans) {
        const title = String(f.meta.title ?? f.name);
        names.set(title.toLowerCase(), [...(names.get(title.toLowerCase()) ?? []), f.id]);
        if (f.status !== "READY") issues.push({ level: "error", message: `“${title}” did not finish uploading — upload it again`, fileId: f.id });
        const targets = (f.meta.for ?? []) as string[];
        const unknown = targets.filter((t) => !typeCodes.has(t) && !unitCodes.has(t));
        if (unknown.length) issues.push({ level: "error", message: `“${title}” is linked to ${unknown.slice(0, 5).join(", ")}${unknown.length > 5 ? "…" : ""} — no such unit type or unit`, fileId: f.id });
        if (!targets.length) issues.push({ level: "warn", message: `“${title}” isn't linked to any unit type or unit — it shows for the whole project`, fileId: f.id });
        const w = Number(f.meta.width ?? 0), h = Number(f.meta.height ?? 0);
        if (f.contentType.startsWith("image/") && w && Math.max(w, h) < 1200) issues.push({ level: "warn", message: `“${title}” is only ${w}×${h} px — plans look blurry below 1,200 px`, fileId: f.id });
        if (f.size > 25 * 1024 * 1024) issues.push({ level: "warn", message: `“${title}” is ${(f.size / 1024 / 1024).toFixed(0)} MB — buyers on phones wait long; aim for under 10 MB`, fileId: f.id });
      }
      for (const [, ids] of names) if (ids.length > 1) issues.push({ level: "warn", message: `${ids.length} plans have the same name — rename them so buyers can tell them apart`, fileId: ids[1] });
      const ready = plans.filter((f) => f.status === "READY");
      const linked = (codes: string[], type: "plan" | "key") => ready.filter((f) => (f.meta.type === "key" ? "key" : "plan") === type && ((f.meta.for ?? []) as string[]).some((t) => codes.includes(t)));
      const typeRows = types.map((t) => ({ code: t.code, name: t.name, units: t.unitCount, plans: linked([t.code], "plan").length + t.plans.filter((x) => x.kind !== "SITE_PLAN").length, keyPlans: linked([t.code], "key").length + t.plans.filter((x) => x.kind === "SITE_PLAN").length }));
      for (const t of typeRows) if (t.units > 0 && t.plans === 0) issues.push({ level: "error", message: `Unit type ${t.code} (${t.units} units) has no floor plan` });
      const withPlan = units.filter((u) => linked([u.code.toUpperCase(), u.typeCode ?? "~"], "plan").length > 0 || (u.typeCode && (typeRows.find((t) => t.code === u.typeCode)?.plans ?? 0) > 0));
      const missing = units.filter((u) => !withPlan.includes(u));
      if (missing.length) issues.push({ level: "warn", message: `${missing.length} unit${missing.length === 1 ? "" : "s"} have no plan yet (e.g. ${missing.slice(0, 4).map((u) => u.code).join(", ")})` });
      const keyCount = ready.filter((f) => f.meta.type === "key").length;
      if (units.length && keyCount === 0 && !typeRows.some((t) => t.keyPlans)) issues.push({ level: "warn", message: "No key plans yet — buyers can't see where a unit sits on the floor" });
      if (!issues.some((i) => i.level !== "ok")) issues.push({ level: "ok", message: "Every unit has a plan and every plan is linked correctly." });
      const order = { error: 0, warn: 1, ok: 2 };
      res.setHeader("Cache-Control", "no-store");
      res.json({
        summary: { plans: ready.filter((f) => f.meta.type !== "key").length, keyPlans: keyCount, units: units.length, unitsWithPlan: withPlan.length, errors: issues.filter((i) => i.level === "error").length, warnings: issues.filter((i) => i.level === "warn").length },
        types: typeRows,
        issues: issues.sort((a, b) => order[a.level] - order[b.level]),
      });
    })
  );

  /* ───────────── public: camera views with frames + masks ───────────── */
  r.get(
    "/projects/:slug/views",
    rateLimit({ windowMs: 60_000, max: 120 }),
    wrap(async (req, res) => {
      const ref = await store.projectBySlug(String(req.params.slug));
      const s = getSession(req);
      const member = !!(ref && s && canSeeOrg(s, ref.organizationId));
      const preview = !!(ref && ref.previewToken && req.query.preview === ref.previewToken);
      if (!ref || (ref.visibility === "PRIVATE" && !member) || (!ref.published && !member && !preview)) return res.status(404).json({ error: { code: "not_found", message: "Project not found" } });
      const views = await viewsJson(req, ref.id);
      const out = await Promise.all(
        views.map(async (v) => {
          const masks = await inv.masks(ref.id, v.id);
          return { key: v.key, label: v.label, isDefault: v.isDefault, frames: v.frameFiles, masks: masks.map((m) => ({ code: m.code, frame: m.frame, points: m.points })) };
        })
      );
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ views: out, expiresInSeconds: LINK_TTL });
    })
  );

  return r;
}
