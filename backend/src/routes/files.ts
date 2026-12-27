import { Router, type NextFunction, type Request, type Response } from "express";
import { randomBytes } from "node:crypto";
import { canSeeOrg } from "../auth/access.js";
import { getSession, requirePermission } from "../auth/middleware.js";
import type { AdminStore, FileKind, FileRec } from "../auth/store.js";
import { checkLink, localDriver, type DonePart, type StorageDriver } from "../storage/driver.js";
import type { JobQueue } from "../jobs/queue.js";
import { queueVariants, type Variant } from "../media/variants.js";
import { IMMUTABLE } from "../media/cdn.js";
import { glbNames, unitCodeFromName } from "../storage/glb.js";
import { rateLimit } from "../security/middleware.js";

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const notFound = (res: Response, what = "File") => res.status(404).json({ error: { code: "not_found", message: `${what} not found` } });
const invalid = (res: Response, message: string, fields?: Record<string, string>) => res.status(422).json({ error: { code: "invalid", message, fields } });

/** What each kind accepts. Models: .glb (one file with textures inside). */
const KINDS: Record<FileKind, { ext: RegExp; types: Record<string, string>; maxBytes?: number }> = {
  MODEL: { ext: /\.glb$/i, types: { glb: "model/gltf-binary" } },
  PANORAMA: { ext: /\.(jpe?g|png|webp)$/i, types: { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }, maxBytes: 300 * 1024 * 1024 },
  PLAN: { ext: /\.(pdf|jpe?g|png|webp)$/i, types: { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }, maxBytes: 200 * 1024 * 1024 },
  /** render frames of a camera view (views manager): one still, or hundreds for a turntable */
  FRAME: { ext: /\.(jpe?g|png|webp)$/i, types: { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }, maxBytes: 100 * 1024 * 1024 },
  OTHER: { ext: /\.[a-z0-9]{1,8}$/i, types: {} },
};
/** No limit in the app itself — only the storage's (R2: 5 TB per file). MAX_UPLOAD_GB can set one. */
const maxUploadBytes = () => Number(process.env.MAX_UPLOAD_GB || 5000) * 1024 ** 3;
const LINK_TTL = Number(process.env.FILE_LINK_TTL_SECONDS || 2 * 3600);

/** Public JSON of a file. `url` only for READY files and only when the caller may see them. */
const fileJson = (f: FileRec, url?: string) => ({
  id: f.id, kind: f.kind, name: f.name, size: f.size, contentType: f.contentType, status: f.status,
  meta: f.meta, createdAt: f.createdAt, updatedAt: f.updatedAt, ...(url ? { url } : {}),
});

type Room = { id: string; name: string; tour: string; order: number; url: string; links: { to: string; yaw: number; pitch: number }[]; startYaw: number };

/** Checks panorama meta sent from the editor (room name, which unit type's tour, order, door arrows). */
function checkPanoMeta(raw: unknown, sameProjectIds: Set<string>): { ok: true; meta: Record<string, unknown> } | { ok: false; error: string } {
  const m = (raw ?? {}) as Record<string, unknown>;
  const room = String(m.room ?? "").trim().slice(0, 60);
  const tour = String(m.tour ?? "All units").trim().slice(0, 60) || "All units";
  const order = Number(m.order ?? 0);
  const startYaw = Number(m.startYaw ?? 0);
  if (!room) return { ok: false, error: "Room name is required (e.g. Lounge)" };
  if (!Number.isFinite(order) || !Number.isFinite(startYaw)) return { ok: false, error: "Invalid order / start view" };
  const links: { to: string; yaw: number; pitch: number }[] = [];
  for (const l of Array.isArray(m.links) ? (m.links as Record<string, unknown>[]).slice(0, 20) : []) {
    const to = String(l?.to ?? ""), yaw = Number(l?.yaw), pitch = Number(l?.pitch);
    if (!sameProjectIds.has(to) || !Number.isFinite(yaw) || !Number.isFinite(pitch) || Math.abs(pitch) > 90) return { ok: false, error: "A door arrow points to an unknown room" };
    links.push({ to, yaw: Math.round(yaw * 10) / 10, pitch: Math.round(pitch * 10) / 10 });
  }
  return { ok: true, meta: { room, tour, order: Math.round(order), startYaw: Math.round(startYaw * 10) / 10, links } };
}

/** Checks floor-plan meta: a title ("Plan A — 3 bed"), which units it belongs to (types or unit codes), order. */
function checkPlanMeta(raw: unknown): { ok: true; meta: Record<string, unknown> } | { ok: false; error: string } {
  const m = (raw ?? {}) as Record<string, unknown>;
  const title = String(m.title ?? "").trim().slice(0, 80);
  const order = Number(m.order ?? 0);
  if (!title) return { ok: false, error: "Plan name is required (e.g. Plan A — 3 bed)" };
  if (!Number.isFinite(order)) return { ok: false, error: "Invalid order" };
  // "for": unit types or unit codes this plan belongs to, e.g. ["A"] or ["MT-01","MT-04"] — empty = whole project
  const forList = (Array.isArray(m.for) ? m.for : String(m.for ?? "").split(/[,;\s]+/))
    .map((x) => String(x).trim().toUpperCase().slice(0, 24))
    .filter(Boolean)
    .slice(0, 400);
  // "plan" = the unit's floor plan, "key" = key plan (where the unit sits in the building / floor)
  const type = m.type === "key" ? "key" : "plan";
  const width = Number(m.width), height = Number(m.height);
  const dims = Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && width <= 30000 && height <= 30000 ? { width, height } : {};
  return { ok: true, meta: { title, for: [...new Set(forList)], order: Math.round(order), type, ...dims } };
}

/**
 * Big file uploads (multipart, resumable) + signed downloads.
 *   admin:  POST /admin/projects/:slug/uploads → GET /admin/uploads/:id/parts → PUT parts → POST /admin/uploads/:id/complete
 *   public: GET /projects/:slug/media  (signed links that expire), GET /files/:id?exp&sig
 */
export function filesRouter(store: AdminStore, storage: StorageDriver, opts: { queue?: JobQueue } = {}) {
  const r = Router();
  const local = storage.kind === "local" ? (storage as ReturnType<typeof localDriver>) : null;
  const apiBase = (req: Request) => process.env.PUBLIC_API_URL || `${req.protocol}://${req.get("host")}`;

  /** Project by slug + may this session manage it? (404 for other companies — ids can't be probed) */
  const managedProject = async (req: Request, res: Response) => {
    const p = await store.projectBySlug(String(req.params.slug));
    if (!p || !canSeeOrg(req.session!, p.organizationId)) {
      notFound(res, "Project");
      return null;
    }
    return p;
  };
  const managedFile = async (req: Request, res: Response) => {
    const f = await store.getFile(String(req.params.id));
    if (!f || !canSeeOrg(req.session!, f.organizationId)) {
      notFound(res);
      return null;
    }
    return f;
  };

  /* ---------- start an upload ---------- */
  r.post(
    "/admin/projects/:slug/uploads",
    rateLimit({ windowMs: 60_000, max: Number(process.env.UPLOAD_STARTS_PER_MIN ?? 1000) }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const project = await managedProject(req, res);
      if (!project) return;
      const kind = String(req.body?.kind ?? "").toUpperCase() as FileKind;
      const name = String(req.body?.name ?? "").trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").slice(0, 160);
      const size = Number(req.body?.size);
      const rule = KINDS[kind];
      if (!rule) return invalid(res, "Unknown file kind", { kind: "MODEL, PANORAMA, PLAN, FRAME or OTHER" });
      if (!name || !rule.ext.test(name)) return invalid(res, kind === "MODEL" ? "3D models must be a .glb file" : kind === "PANORAMA" ? "360° images must be JPG, PNG or WebP" : "This file type is not allowed here", { name: "Wrong file type" });
      if (!Number.isSafeInteger(size) || size <= 0) return invalid(res, "File size is missing", { size: "Required" });
      const limit = Math.min(rule.maxBytes ?? Infinity, maxUploadBytes());
      if (size > limit) return invalid(res, `File is too large (max ${Math.round(limit / 1024 ** 3)} GB here)`, { size: "Too large" });
      const ext = name.split(".").pop()!.toLowerCase();
      const contentType = rule.types[ext] ?? "application/octet-stream";
      const id = "fil_" + randomBytes(12).toString("hex");
      const key = `projects/${project.id}/${kind.toLowerCase()}/${id}.${ext}`;
      const uploadId = await storage.startMultipart(key, contentType);
      const partSize = storage.partSize(size);
      let meta: Record<string, unknown> = {};
      if (kind === "PANORAMA") {
        const checked = checkPanoMeta({ room: req.body?.meta?.room || name.replace(/\.[^.]+$/, ""), ...req.body?.meta, links: [] }, new Set());
        if (!checked.ok) return invalid(res, checked.error);
        meta = checked.meta;
      }
      if (kind === "PLAN") {
        const checked = checkPlanMeta({ title: req.body?.meta?.title || name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), ...req.body?.meta });
        if (!checked.ok) return invalid(res, checked.error);
        meta = checked.meta;
      }
      if (kind === "FRAME") {
        // size of the render — needed to keep masks lined up when a frame is replaced later
        const width = Number(req.body?.meta?.width), height = Number(req.body?.meta?.height);
        if (!Number.isInteger(width) || !Number.isInteger(height) || width < 16 || height < 16 || width > 20000 || height > 20000) return invalid(res, "Frame size (width × height) is missing", { meta: "width/height" });
        meta = { width, height };
      }
      const file = await store.createFile({ id, projectId: project.id, organizationId: project.organizationId, kind, name, contentType, size, key, status: "UPLOADING", uploadId, partSize, meta });
      res.status(201).json({ file: fileJson(file), upload: { partSize, parts: Math.ceil(size / partSize), driver: storage.kind } });
    })
  );

  /* ---------- part URLs + which parts are already there (resume) ---------- */
  r.get(
    "/admin/uploads/:id/parts",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const f = await managedFile(req, res);
      if (!f) return;
      if (f.status !== "UPLOADING" || !f.uploadId) return res.status(409).json({ error: { code: "done", message: "This upload is already finished" } });
      const total = Math.ceil(f.size / f.partSize);
      const done = await storage.listParts(f.key, f.uploadId);
      const have = new Set(done.filter((p) => p.n === total || (p.size ?? f.partSize) === f.partSize || p.size === undefined).map((p) => p.n));
      const from = Math.max(1, Number(req.query.from) || 1);
      const count = Math.min(100, Math.max(1, Number(req.query.count) || 50));
      const want: number[] = [];
      for (let n = from; n <= total && want.length < count; n++) if (!have.has(n)) want.push(n);
      const targets = await storage.partTargets(f.key, f.uploadId, f.id, want);
      res.json({ total, partSize: f.partSize, done: done.filter((p) => have.has(p.n)), targets: targets.map((t) => (t.url.startsWith("/") ? { ...t, url: apiBase(req) + t.url } : t)) });
    })
  );

  /* ---------- local driver: receive one part (signed link, no rate limit — a 50 GB file is ~6 000 parts) ---------- */
  if (local) {
    r.put(
      "/uploads/:id/parts/:n",
      wrap(async (req, res) => {
        const f = await store.getFile(String(req.params.id));
        const n = Number(req.params.n);
        if (!f || f.status !== "UPLOADING" || !f.uploadId || !Number.isInteger(n) || n < 1) return notFound(res, "Upload");
        if (!checkLink(`part|${f.id}|${f.uploadId}|${n}`, Number(req.query.exp), String(req.query.sig ?? ""))) {
          return res.status(403).json({ error: { code: "bad_link", message: "Upload link expired — reload and resume" } });
        }
        const total = Math.ceil(f.size / f.partSize);
        const expected = n === total ? f.size - f.partSize * (total - 1) : f.partSize;
        const len = Number(req.get("content-length"));
        if (n > total || len !== expected) return invalid(res, `Part ${n} must be exactly ${expected} bytes`);
        const part = await local.writePart(f.uploadId, n, req);
        if (part.size !== expected) return invalid(res, "Part arrived incomplete — it will be sent again");
        res.setHeader("ETag", part.etag);
        res.json({ n, etag: part.etag });
      })
    );
  }

  /* ---------- finish ---------- */
  r.post(
    "/admin/uploads/:id/complete",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const f = await managedFile(req, res);
      if (!f) return;
      if (f.status === "READY") return res.json({ file: fileJson(f) });
      const total = Math.ceil(f.size / f.partSize);
      const sent = new Map<number, string>();
      for (const p of Array.isArray(req.body?.parts) ? (req.body.parts as DonePart[]) : []) if (Number.isInteger(p?.n)) sent.set(p.n, String(p.etag ?? ""));
      const stored = await storage.listParts(f.key, f.uploadId!);
      const parts: DonePart[] = [];
      for (let n = 1; n <= total; n++) {
        const s = stored.find((p) => p.n === n);
        if (!s) return res.status(409).json({ error: { code: "missing_parts", message: `Part ${n} of ${total} is missing — resume the upload` } });
        parts.push({ n, etag: s.etag || sent.get(n) || "" });
      }
      const { size } = await storage.complete(f.key, f.uploadId!, parts);
      if (size !== f.size) {
        await storage.remove(f.key).catch(() => undefined);
        await store.deleteFile(f.id);
        return invalid(res, "The uploaded file has the wrong size — please upload it again");
      }
      let meta = f.meta;
      if (f.kind === "MODEL") {
        // read only the GLB's JSON chunk: node names → which units the model can show
        const first = await storage.head(f.key, 20);
        const len = first.length >= 20 && first.toString("ascii", 0, 4) === "glTF" ? first.readUInt32LE(12) : -1;
        if (len < 0) {
          await storage.remove(f.key).catch(() => undefined);
          await store.deleteFile(f.id);
          return invalid(res, "This is not a valid .glb file (export the model as glTF Binary)");
        }
        const info = len > 0 && len < 64 * 1024 * 1024 ? glbNames(await storage.head(f.key, 20 + len)) : null;
        const units = [...new Set((info?.names ?? []).map(unitCodeFromName).filter((c): c is string => !!c))].sort();
        meta = { ...meta, meshes: info?.meshes ?? 0, nodes: info?.nodes ?? 0, units, unitCount: units.length };
      }
      const ready = await store.updateFile(f.id, { status: "READY", uploadId: null, meta });
      // P9: pictures get their smaller WebP / AVIF copies in the background
      if (opts.queue) await queueVariants(opts.queue, ready, req.session?.sub ?? null);
      res.json({ file: fileJson(ready) });
    })
  );

  /* ---------- list / edit / delete (admin) ---------- */
  r.get(
    "/admin/projects/:slug/files",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const project = await managedProject(req, res);
      if (!project) return;
      const list = await store.listFiles({ projectId: project.id });
      const out = await Promise.all(list.map(async (f) => fileJson(f, f.status === "READY" ? await storage.signedGetUrl(f.key, f.id, LINK_TTL, apiBase(req)) : undefined)));
      res.json({ files: out, driver: storage.kind });
    })
  );

  r.patch(
    "/admin/files/:id",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const f = await managedFile(req, res);
      if (!f) return;
      const patch: Partial<FileRec> = {};
      if (req.body?.name !== undefined) {
        const name = String(req.body.name).trim().slice(0, 160);
        if (!name) return invalid(res, "Name is required");
        patch.name = name;
      }
      if (req.body?.meta !== undefined) {
        if (f.kind === "PLAN") {
          const checked = checkPlanMeta({ ...f.meta, ...req.body.meta });
          if (!checked.ok) return invalid(res, checked.error);
          patch.meta = checked.meta;
          return res.json({ file: fileJson(await store.updateFile(f.id, { ...patch, meta: checked.meta })) });
        }
        if (f.kind !== "PANORAMA") return invalid(res, "Only 360° rooms and floor plans have editable details");
        const ids = new Set((await store.listFiles({ projectId: f.projectId, kind: "PANORAMA" })).map((x) => x.id));
        ids.delete(f.id);
        const checked = checkPanoMeta({ ...f.meta, ...req.body.meta }, ids);
        if (!checked.ok) return invalid(res, checked.error);
        patch.meta = checked.meta;
      }
      res.json({ file: fileJson(await store.updateFile(f.id, patch)) });
    })
  );

  r.delete(
    "/admin/files/:id",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const f = await managedFile(req, res);
      if (!f) return;
      if (f.status === "UPLOADING" && f.uploadId) await storage.abort(f.key, f.uploadId);
      else await storage.remove(f.key).catch(() => undefined);
      await store.deleteFile(f.id);
      // remove door arrows that pointed to this room
      if (f.kind === "PANORAMA") {
        for (const o of await store.listFiles({ projectId: f.projectId, kind: "PANORAMA" })) {
          const links = (o.meta.links ?? []) as { to: string }[];
          if (links.some((l) => l.to === f.id)) await store.updateFile(o.id, { meta: { ...o.meta, links: links.filter((l) => l.to !== f.id) } });
        }
      }
      res.status(204).end();
    })
  );

  /* ---------- public: a project's 3D model + interior tours + floor plans (signed, expiring links) ---------- */
  r.get(
    "/projects/:slug/media",
    rateLimit({ windowMs: 60_000, max: 120 }),
    wrap(async (req, res) => {
      const p = await store.projectBySlug(String(req.params.slug));
      const s = getSession(req);
      // private projects: only signed-in members of the same company (same answer as "unknown" otherwise)
      if (!p || (p.visibility === "PRIVATE" && !(s && canSeeOrg(s, p.organizationId)))) return notFound(res, "Project");
      const ready = await store.listFiles({ projectId: p.id, status: "READY" });
      const link = (f: FileRec) => storage.signedGetUrl(f.key, f.id, LINK_TTL, apiBase(req));
      const models = ready.filter((f) => f.kind === "MODEL");
      const model = models.at(-1); // newest model is the live one
      const panos = ready.filter((f) => f.kind === "PANORAMA");
      const rooms: Room[] = await Promise.all(
        panos.map(async (f) => ({ id: f.id, name: String(f.meta.room ?? f.name), tour: String(f.meta.tour ?? "All units"), order: Number(f.meta.order ?? 0), startYaw: Number(f.meta.startYaw ?? 0), links: (f.meta.links ?? []) as Room["links"], url: await link(f) }))
      );
      const tours = [...new Set(rooms.map((r) => r.tour))].map((name) => ({ name, rooms: rooms.filter((r) => r.tour === name).sort((a, b) => a.order - b.order) }));
      const plans = (
        await Promise.all(
          ready
            .filter((f) => f.kind === "PLAN")
            .map(async (f) => ({ id: f.id, title: String(f.meta.title ?? f.name), for: (f.meta.for ?? []) as string[], order: Number(f.meta.order ?? 0), type: f.meta.type === "key" ? "key" : "plan", contentType: f.contentType, url: await link(f) }))
        )
      ).sort((a, b) => a.order - b.order);
      res.setHeader("Cache-Control", "private, no-store");
      res.json({
        model: model ? { id: model.id, name: model.name, size: model.size, units: model.meta.units ?? [], url: await link(model) } : null,
        tours,
        plans,
        expiresInSeconds: LINK_TTL,
      });
    })
  );

  /* ---------- P9: a generated size of a picture (content-hashed name → cached for a year) ---------- */
  r.get(
    "/files/:id/v/:name",
    wrap(async (req, res) => {
      const f = await store.getFile(String(req.params.id));
      const v = f ? ((f.meta.variants ?? []) as Variant[]).find((x) => x.name === req.params.name) : undefined;
      if (!f || f.status !== "READY" || !v) return notFound(res);
      if (!checkLink(`file|${f.id}`, Number(req.query.exp), String(req.query.sig ?? ""))) {
        return res.status(403).json({ error: { code: "link_expired", message: "This link has expired — reload the page" } });
      }
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      // the name holds a hash of the picture: a new picture = a new name, so the browser / CDN may keep this one forever
      res.setHeader("Cache-Control", IMMUTABLE);
      if (!local) return res.redirect(302, await storage.signedGetUrl(v.key, f.id, 3600, apiBase(req)));
      res.setHeader("Content-Type", `image/${v.fmt}`);
      res.setHeader("Content-Length", String(await local.size(v.key)));
      local.open(v.key).pipe(res);
    })
  );

  /* ---------- download through a signed link (local driver streams, R2 redirects) ---------- */
  r.get(
    "/files/:id",
    wrap(async (req, res) => {
      const f = await store.getFile(String(req.params.id));
      if (!f || f.status !== "READY") return notFound(res);
      if (!checkLink(`file|${f.id}`, Number(req.query.exp), String(req.query.sig ?? ""))) {
        return res.status(403).json({ error: { code: "link_expired", message: "This link has expired — reload the page" } });
      }
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Cache-Control", "private, max-age=3600");
      if (f.kind === "PLAN") {
        // floor-plan PDFs open inside the app's own pages (iframe) — only our website may frame them
        const web = (process.env.CORS_ORIGIN ?? "").split(",").map((s) => s.trim()).filter(Boolean);
        const dev = process.env.NODE_ENV === "production" ? [] : ["http://localhost:3000", "http://127.0.0.1:3000"];
        res.removeHeader("X-Frame-Options");
        res.setHeader("Content-Security-Policy", `frame-ancestors 'self' ${[...web, ...dev].join(" ")}`.trim());
      }
      if (!local) return res.redirect(302, await storage.signedGetUrl(f.key, f.id, 300, apiBase(req)));
      const size = await local.size(f.key);
      res.setHeader("Content-Type", f.contentType);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Disposition", `inline; filename="${f.name.replace(/"/g, "")}"`);
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.get("range") ?? "");
      if (range && (range[1] || range[2])) {
        let start = range[1] ? Number(range[1]) : size - Number(range[2]);
        let end = range[1] && range[2] ? Number(range[2]) : size - 1;
        start = Math.max(0, start);
        end = Math.min(size - 1, end);
        if (start > end) return res.status(416).setHeader("Content-Range", `bytes */${size}`).end();
        res.status(206).setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
        res.setHeader("Content-Length", String(end - start + 1));
        return void local.open(f.key, start, end).pipe(res);
      }
      res.setHeader("Content-Length", String(size));
      local.open(f.key).pipe(res);
    })
  );

  return r;
}

/** Part uploads carry raw bytes — keep JSON parsing and the global rate limit away from them. */
export const isPartUpload = (path: string) => /^\/api\/uploads\/[^/]+\/parts\/\d+$/.test(path);


/** Start / resume / finish of an upload (signed-in admins; a turntable means hundreds in a few minutes). */
export const isUploadControl = (path: string) => /^\/api\/admin\/(projects\/[^/]+\/uploads|uploads\/[^/]+\/(parts|complete))$/.test(path);
