import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import sharp from "sharp";
import { canSeeOrg } from "../auth/access.js";
import { requirePermission } from "../auth/middleware.js";
import type { AdminStore, ProjectRec } from "../auth/store.js";
import type { InventoryStore } from "../admin/inventory.js";
import type { StorageDriver } from "../storage/driver.js";
import { rateLimit } from "../security/middleware.js";
import { audit } from "../admin/audit.js";
import type { Job, JobQueue, JobStatus, JobType } from "../jobs/queue.js";
import { isImage, queueVariants, type Variant } from "../media/variants.js";
import type { Cleanup } from "../media/cleanup.js";
import { purgeLog } from "../media/cdn.js";
import { idKey, maskQa } from "../masks/build.js";
import { pdfKey, renderSheets, sheetData } from "../pdf/unitSheet.js";
import { checkPdfTemplate, checkSync, sheetCsvUrl } from "../projects/automation.js";
import type { DataSync } from "../sync/dataSync.js";

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const fail = (res: Response, status: number, message: string, fields?: Record<string, string>) => res.status(status).json({ error: { code: status === 404 ? "not_found" : "invalid", message, fields } });
const idUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 50 } });
const JOB_TYPES: JobType[] = ["images.variants", "masks.build", "pdf.batch", "sync.import", "storage.cleanup", "storage.purge"];
const STATUSES: JobStatus[] = ["queued", "running", "done", "failed", "cancelled"];

/**
 * P9 (weeks 30–31) — Automation, mounted at /api/admin.
 *   jobs              GET /admin/jobs · GET /admin/jobs/:id · POST /admin/jobs/:id/retry|cancel · GET /admin/jobs/:id/download
 *   image sizes       GET /admin/projects/:id/images · POST /admin/projects/:id/images/rebuild
 *   storage cleanup   GET /admin/storage/report · POST /admin/storage/cleanup · GET /admin/storage/trash · POST /admin/storage/restore · GET /admin/cdn/purges
 *   masks             POST /admin/projects/:id/views/:viewId/idpass (ID images) · POST …/mask-build · GET …/mask-qa
 *   PDF sheets        GET|PUT /admin/projects/:id/pdf-template · GET /admin/projects/:id/pdf/unit/:unitId · POST /admin/projects/:id/pdf/batch
 *   data sync         GET|PUT /admin/projects/:id/sync · POST /admin/projects/:id/sync/test · POST /admin/projects/:id/sync/run
 */
export function automationRouter(deps: { store: AdminStore; inv: InventoryStore; storage: StorageDriver; queue: JobQueue; cleanup: Cleanup; sync: DataSync; onChanged?: (p: ProjectRec) => void }) {
  const { store, inv, storage, queue, cleanup, sync } = deps;
  const r = Router();

  async function own(req: Request, res: Response) {
    const p = await store.getProject(String(req.params.id));
    if (!p || !canSeeOrg(req.session!, p.organizationId)) {
      fail(res, 404, "Project not found");
      return null;
    }
    return p;
  }
  const scopeOrg = (req: Request) => (req.session!.role === "SUPER_ADMIN" ? null : req.session!.org ?? "—");
  const mayJob = (req: Request, j: Job | null) => !!j && (req.session!.role === "SUPER_ADMIN" || (j.organizationId !== null && canSeeOrg(req.session!, j.organizationId)));
  const jobJson = (j: Job) => ({ ...j, payload: { ...j.payload, legend: undefined, keys: Array.isArray(j.payload.keys) ? j.payload.keys.length : undefined } });

  /* ───────────── jobs ───────────── */
  r.get(
    "/jobs",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const status = STATUSES.includes(req.query.status as JobStatus) ? (req.query.status as JobStatus) : undefined;
      const type = JOB_TYPES.includes(req.query.type as JobType) ? (req.query.type as JobType) : undefined;
      const projectId = typeof req.query.projectId === "string" && req.query.projectId ? req.query.projectId : undefined;
      if (projectId) {
        const p = await store.getProject(projectId);
        if (!p || !canSeeOrg(req.session!, p.organizationId)) return fail(res, 404, "Project not found");
      }
      const org = scopeOrg(req);
      const jobs = await queue.list({ projectId, status, type, organizationId: org ?? undefined }, Math.min(500, Number(req.query.limit) || 100));
      res.setHeader("Cache-Control", "no-store");
      res.json({ jobs: jobs.map(jobJson), counts: await queue.counts({ projectId, organizationId: org ?? undefined }) });
    })
  );
  r.get(
    "/jobs/:id",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const j = await queue.get(String(req.params.id));
      if (!mayJob(req, j)) return fail(res, 404, "Job not found");
      res.setHeader("Cache-Control", "no-store");
      res.json({ job: jobJson(j!) });
    })
  );
  for (const action of ["retry", "cancel"] as const)
    r.post(
      `/jobs/:id/${action}`,
      requirePermission("projects:manage"),
      wrap(async (req, res) => {
        const j = await queue.get(String(req.params.id));
        if (!mayJob(req, j)) return fail(res, 404, "Job not found");
        const done = action === "retry" ? await queue.retry(j!.id) : await queue.cancel(j!.id);
        if (!done) return fail(res, 422, action === "retry" ? "Only failed or cancelled jobs can run again" : "This job has already finished");
        await audit(store, req, { action: `job.${action}`, entity: "job", entityId: j!.id, organizationId: j!.organizationId, summary: `${j!.title}: ${action === "retry" ? "queued again" : "cancelled"}` });
        res.json({ job: jobJson(done) });
      })
    );
  r.get(
    "/jobs/:id/download",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const j = await queue.get(String(req.params.id));
      if (!mayJob(req, j) || j!.type !== "pdf.batch" || j!.status !== "done" || !j!.result?.key) return fail(res, 404, "Nothing to download");
      const buf = await storage.read(String(j!.result.key)).catch(() => null);
      if (!buf) return fail(res, 404, "The file is no longer there — make it again");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${String(j!.result.fileName ?? "unit-sheets.pdf").replace(/"/g, "")}"`);
      res.setHeader("Cache-Control", "private, no-store");
      res.send(buf);
    })
  );

  /* ───────────── image sizes ───────────── */
  r.get(
    "/projects/:id/images",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      const pics = (await store.listFiles({ projectId: p.id, status: "READY" })).filter(isImage);
      const done = pics.filter((f) => ((f.meta.variants ?? []) as Variant[]).length);
      const original = done.reduce((n, f) => n + f.size, 0);
      const best = done.reduce((n, f) => {
        const vs = (f.meta.variants ?? []) as Variant[];
        const top = Math.max(...vs.map((v) => v.w));
        const pick = vs.filter((v) => v.w === top).sort((a, b) => a.bytes - b.bytes)[0];
        return n + (pick?.bytes ?? 0);
      }, 0);
      res.json({
        pictures: pics.length, withSizes: done.length, waiting: pics.length - done.length,
        originalBytes: original, smallestLargeBytes: best, saving: original ? Math.round((1 - best / original) * 100) : 0,
        recent: done.slice(-8).reverse().map((f) => ({ id: f.id, name: f.name, kind: f.kind, size: f.size, variants: ((f.meta.variants ?? []) as Variant[]).map((v) => ({ name: v.name, w: v.w, fmt: v.fmt, bytes: v.bytes })) })),
      });
    })
  );
  r.post(
    "/projects/:id/images/rebuild",
    rateLimit({ windowMs: 60_000, max: 10 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      const all = req.body?.all === true;
      const pics = (await store.listFiles({ projectId: p.id, status: "READY" })).filter(isImage).filter((f) => all || !((f.meta.variants ?? []) as Variant[]).length);
      for (const f of pics) await queueVariants(queue, f, req.session!.sub);
      if (pics.length) await audit(store, req, { action: "images.rebuild", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: image sizes queued for ${pics.length} picture${pics.length === 1 ? "" : "s"}` });
      res.status(202).json({ queued: pics.length });
    })
  );

  /* ───────────── storage cleanup ───────────── */
  const cleanupScope = async (req: Request, res: Response) => {
    const projectId = typeof req.query.projectId === "string" && req.query.projectId ? req.query.projectId : typeof req.body?.projectId === "string" ? req.body.projectId : undefined;
    if (projectId) {
      const p = await store.getProject(projectId);
      if (!p || !canSeeOrg(req.session!, p.organizationId)) {
        fail(res, 404, "Project not found");
        return null;
      }
    }
    return { organizationId: scopeOrg(req), projectId };
  };
  r.get(
    "/storage/report",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const scope = await cleanupScope(req, res);
      if (!scope) return;
      res.setHeader("Cache-Control", "no-store");
      res.json(await cleanup.report(scope));
    })
  );
  r.post(
    "/storage/cleanup",
    rateLimit({ windowMs: 60_000, max: 10 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const scope = await cleanupScope(req, res);
      if (!scope) return;
      const keys = Array.isArray(req.body?.keys) ? (req.body.keys as unknown[]).filter((k): k is string => typeof k === "string").slice(0, 5000) : [];
      if (!keys.length) return fail(res, 422, "Tick the files to remove first");
      const job = await queue.add({ type: "storage.cleanup", projectId: scope.projectId ?? null, organizationId: scope.organizationId, title: `Storage cleanup · ${keys.length} file${keys.length === 1 ? "" : "s"} to trash`, payload: { keys, organizationId: scope.organizationId, projectId: scope.projectId }, createdBy: req.session!.sub, maxAttempts: 1 });
      await audit(store, req, { action: "storage.cleanup", entity: "storage", entityId: job.id, organizationId: scope.organizationId, summary: `${keys.length} unused file${keys.length === 1 ? "" : "s"} moved to trash (restorable)` });
      res.status(202).json({ job: jobJson(job) });
    })
  );
  r.get(
    "/storage/trash",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.json({ trash: cleanup.trashList({ organizationId: scopeOrg(req) }) });
    })
  );
  r.post(
    "/storage/restore",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const e = await cleanup.restore(String(req.body?.trashKey ?? ""), { organizationId: scopeOrg(req) });
      if (!e) return fail(res, 404, "Not in the trash (maybe already deleted for good)");
      await audit(store, req, { action: "storage.restore", entity: "storage", entityId: e.key, organizationId: e.file?.organizationId ?? null, summary: `Restored ${e.file?.name ?? e.key}` });
      res.json({ restored: e.key });
    })
  );
  r.get(
    "/cdn/purges",
    requirePermission("orgs:manage"),
    wrap(async (_req, res) => res.json({ purges: purgeLog(), configured: !!(process.env.CLOUDFLARE_ZONE_ID && process.env.CLOUDFLARE_API_TOKEN && process.env.CDN_BASE_URL) }))
  );

  /* ───────────── masks: ID images → one click → masks + QA ───────────── */
  r.post(
    "/projects/:id/views/:viewId/idpass",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    idUpload.array("files", 50),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      const view = (await inv.views(p.id)).find((v) => v.id === req.params.viewId);
      if (!view) return fail(res, 404, "Camera view not found");
      const frames = Math.max(view.frames.day.length, view.frames.night.length, 1);
      const files = (req.files ?? []) as Express.Multer.File[];
      const saved: number[] = [];
      const errors: string[] = [];
      for (const f of files) {
        // frame number from the file name: "frame_012.png", "12.png", "ID_0012.png" (1-based, like the frames list)
        const m = /(\d{1,4})(?!.*\d)/.exec(f.originalname);
        const n = m ? Number(m[1]) : NaN;
        const frame = Number.isInteger(n) ? (n >= 1 && n <= frames ? n - 1 : n === 0 ? 0 : -1) : -1;
        if (frame < 0) {
          errors.push(`${f.originalname}: no frame number 1–${frames} in the name`);
          continue;
        }
        try {
          const png = await sharp(f.buffer).png().toBuffer(); // also checks it is a picture
          await storage.put(idKey(p.id, view.id, frame), png, "image/png");
          saved.push(frame + 1);
        } catch {
          errors.push(`${f.originalname}: not a picture`);
        }
      }
      res.json({ saved: saved.sort((a, b) => a - b), errors, frames });
    })
  );
  r.post(
    "/projects/:id/views/:viewId/mask-build",
    rateLimit({ windowMs: 60_000, max: 10 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      const view = (await inv.views(p.id)).find((v) => v.id === req.params.viewId);
      if (!view) return fail(res, 404, "Camera view not found");
      const legend = typeof req.body?.legend === "string" ? req.body.legend.slice(0, 500_000) : "";
      const job = await queue.add({ type: "masks.build", projectId: p.id, organizationId: p.organizationId, title: `Masks · ${view.label} (all frames)`, payload: { projectId: p.id, viewId: view.id, legend }, createdBy: req.session!.sub, dedupeKey: `masks:${view.id}`, maxAttempts: 2 });
      await audit(store, req, { action: "masks.build", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: masks for "${view.label}" built from ID images${legend ? " + legend" : ""}` });
      res.status(202).json({ job: jobJson(job) });
    })
  );
  r.get(
    "/projects/:id/views/:viewId/mask-qa",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      const view = (await inv.views(p.id)).find((v) => v.id === req.params.viewId);
      if (!view) return fail(res, 404, "Camera view not found");
      // live part: units that have no outline in ANY frame of this view right now (also covers hand-made masks)
      const masks = await inv.masks(p.id, view.id);
      const units = await inv.allUnits(p.id);
      const withMask = new Set(masks.map((m) => m.unitId));
      const frames = Math.max(view.frames.day.length, view.frames.night.length, 1);
      const perFrame = Array.from({ length: frames }, (_, f) => masks.filter((m) => m.frame === f).length);
      res.setHeader("Cache-Control", "no-store");
      res.json({ report: maskQa(p.id, view.id), live: { frames, masksPerFrame: perFrame, framesWithoutMasks: perFrame.map((n, i) => (n ? -1 : i)).filter((i) => i >= 0), neverMasked: units.filter((u) => !withMask.has(u.id)).map((u) => u.code).sort() } });
    })
  );

  /* ───────────── PDF sheets ───────────── */
  r.get(
    "/projects/:id/pdf-template",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (p) res.json({ template: p.automation.pdf, showPrices: p.showPrices, branding: { primaryColor: p.branding.primaryColor, accentColor: p.branding.accentColor, logo: !!p.branding.logoUrl } });
    })
  );
  r.put(
    "/projects/:id/pdf-template",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      const c = checkPdfTemplate(req.body ?? {}, p.automation.pdf);
      if (!c.ok) return fail(res, 422, Object.values(c.errors)[0], c.errors);
      const saved = await store.updateProjectExtras(p.id, { automation: { ...structuredClone(p.automation), pdf: c.value } });
      await audit(store, req, { action: "pdf.template", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: PDF sheet template — ${c.value.style}${c.value.showPrice ? ", with price" : ", no price"}${c.value.showPlan ? ", with plan" : ""}` });
      res.json({ template: saved.automation.pdf });
    })
  );
  r.get(
    "/projects/:id/pdf/unit/:unitId",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      const u = (await inv.allUnits(p.id)).find((x) => x.id === req.params.unitId || x.code.toUpperCase() === String(req.params.unitId).toUpperCase());
      if (!u) return fail(res, 404, "Unit not found");
      const pdf = await renderSheets(await sheetData(p, inv, [u]));
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${p.slug}-${u.code}.pdf"`);
      res.setHeader("Cache-Control", "private, no-store");
      res.send(pdf);
    })
  );
  r.post(
    "/projects/:id/pdf/batch",
    rateLimit({ windowMs: 60_000, max: 10 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      const status = ["available", "reserved", "sold"].includes(req.body?.status) ? (req.body.status as string) : undefined;
      const job = await queue.add({ type: "pdf.batch", projectId: p.id, organizationId: p.organizationId, title: `PDF sheets · ${p.name}${status ? ` (${status})` : " (all units)"}`, payload: { projectId: p.id, status }, createdBy: req.session!.sub });
      await audit(store, req, { action: "pdf.batch", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: PDF sheets for ${status ?? "all"} units` });
      res.status(202).json({ job: jobJson(job) });
    })
  );

  /* ───────────── data sync ───────────── */
  r.get(
    "/projects/:id/sync",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (p) res.json({ sync: p.automation.sync, csvUrl: p.automation.sync.url ? sheetCsvUrl(p.automation.sync.url) : null });
    })
  );
  r.put(
    "/projects/:id/sync",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      const before = p.automation.sync;
      const c = checkSync(req.body ?? {}, before);
      if (!c.ok) return fail(res, 422, Object.values(c.errors)[0], c.errors);
      const saved = await store.updateProjectExtras(p.id, { automation: { ...structuredClone(p.automation), sync: c.value } });
      await audit(store, req, { action: "sync.settings", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: data sync ${c.value.enabled ? `on — every ${c.value.everyMinutes} min` : "off"}${c.value.url !== before.url ? " · link changed" : ""}` });
      res.json({ sync: saved.automation.sync, csvUrl: c.value.url ? sheetCsvUrl(c.value.url) : null });
    })
  );
  r.post(
    "/projects/:id/sync/test",
    rateLimit({ windowMs: 60_000, max: 20 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      try {
        const r2 = await sync.run(p, false, req.session!.sub);
        res.json({ preview: { ...r2, changes: r2.changes.slice(0, 200), unknown: r2.unknown.slice(0, 100), invalid: r2.invalid.slice(0, 100), totalChanges: r2.changes.length } });
      } catch (e) {
        fail(res, 422, (e as Error).message);
      }
    })
  );
  r.post(
    "/projects/:id/sync/run",
    rateLimit({ windowMs: 60_000, max: 10 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await own(req, res);
      if (!p) return;
      if (!p.automation.sync.url) return fail(res, 422, "Add the link first");
      const job = await queue.add({ type: "sync.import", projectId: p.id, organizationId: p.organizationId, title: `Data sync · ${p.name} (by hand)`, payload: { projectId: p.id }, createdBy: req.session!.sub, dedupeKey: `sync:${p.id}`, maxAttempts: 2 });
      res.status(202).json({ job: jobJson(job) });
    })
  );

  return r;
}

export { pdfKey };
