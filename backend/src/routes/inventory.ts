import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { canSeeOrg } from "../auth/access.js";
import { requirePermission } from "../auth/middleware.js";
import type { AdminStore, ProjectRec } from "../auth/store.js";
import { buildWorkbook, parseWorkbook } from "../import/excel.js";
import { DEFAULT_OPTIONS, validateHeaders, validateRows } from "../import/validator.js";
import { rateLimit } from "../security/middleware.js";
import { audit, describeChanges } from "../admin/audit.js";
import { checkStructure, checkUnitChanges, checkUnitType, parseUnitQuery, type InventoryStore, type InvUnit } from "../admin/inventory.js";

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const ORIENTATIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const COMPARE = ["floor", "rooms", "area", "terrace", "price", "status", "orientation", "type"] as const;

/** Inventory row → the same columns as the import, so an export can be edited and imported again. */
const exportRow = (u: InvUnit) => ({ code: u.code, building: u.section, floor: u.floor, rooms: u.rooms, area: u.area, terrace: u.terrace, price: u.price, status: u.status, orientation: u.orientation, type: u.typeCode });

/**
 * Unit management (roadmap weeks 23–24): structure editor, unit types, units table + inline edits, Excel import / export.
 * Every route is organisation-scoped through the project. Mounted at /api.
 * `onUnitsChanged(slug)` clears the public API cache so the website shows the change straight away.
 */
export function inventoryRouter(store: AdminStore, inv: InventoryStore, hooks: { onUnitsChanged?: (slug: string) => void } = {}) {
  const r = Router();
  const changed = (p: ProjectRec) => hooks.onUnitsChanged?.(p.slug);

  async function ownProject(req: Request, res: Response) {
    const p = await store.getProject(req.params.id);
    if (!p || !canSeeOrg(req.session!, p.organizationId)) {
      res.status(404).json({ error: { code: "not_found", message: "Project not found" } });
      return null;
    }
    return p;
  }

  /* ───────────── structure: sections + floors ───────────── */
  r.get(
    "/admin/projects/:id/structure",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      res.json({ sections: await inv.sections(p.id) });
    })
  );

  r.put(
    "/admin/projects/:id/structure",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const current = await inv.sections(p.id);
      const check = checkStructure(req.body, current);
      if (!check.ok) return res.status(422).json({ error: { code: "invalid", message: check.errors[0], errors: check.errors } });
      const saved = await inv.saveStructure(p.id, check.value);
      // human summary for the audit log
      const byId = new Map(current.map((s) => [s.id, s]));
      const notes: string[] = [];
      for (const s of check.value) {
        const was = s.id ? byId.get(s.id) : undefined;
        if (!was) notes.push(`added section ${s.name} (${s.floors.length} floors)`);
        else {
          if (was.name !== s.name) notes.push(`renamed ${was.name} → ${s.name}`);
          if (JSON.stringify(was.floors) !== JSON.stringify(s.floors)) notes.push(`floors of ${s.name}: ${was.floors.length} → ${s.floors.length}`);
        }
      }
      const kept = new Set(check.value.map((s) => s.id));
      for (const s of current) if (!kept.has(s.id)) notes.push(`removed section ${s.name}`);
      if (current.map((s) => s.id).join() !== check.value.filter((s) => s.id).map((s) => s.id).join() && !notes.some((n) => n.startsWith("removed") || n.startsWith("added"))) notes.push("new order");
      if (notes.length) await audit(store, req, { action: "structure.update", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: ${notes.join("; ")}`, details: { before: current.map(({ id, name, floors }) => ({ id, name, floors })), after: check.value } });
      changed(p);
      res.json({ sections: saved });
    })
  );

  /* ───────────── unit types ───────────── */
  r.get(
    "/admin/projects/:id/unit-types",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      res.json({ types: await inv.unitTypes(p.id) });
    })
  );

  r.post(
    "/admin/projects/:id/unit-types",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const check = checkUnitType(req.body ?? {});
      if (!check.ok) return res.status(422).json({ error: { code: "invalid", message: Object.values(check.errors)[0], fields: check.errors } });
      if ((await inv.unitTypes(p.id)).some((t) => t.code === check.value.code)) return res.status(409).json({ error: { code: "duplicate", message: `Type ${check.value.code} already exists`, fields: { code: "Already used" } } });
      const t = await inv.createType(p.id, check.value);
      await audit(store, req, { action: "unittype.create", entity: "unittype", entityId: t.id, organizationId: p.organizationId, summary: `${p.name}: added unit type ${t.code} — ${t.name}` });
      changed(p);
      res.status(201).json({ type: t });
    })
  );

  r.patch(
    "/admin/projects/:id/unit-types/:typeId",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const all = await inv.unitTypes(p.id);
      const before = all.find((t) => t.id === req.params.typeId);
      if (!before) return res.status(404).json({ error: { code: "not_found", message: "Unit type not found" } });
      const check = checkUnitType({ ...before, ...(req.body ?? {}) });
      if (!check.ok) return res.status(422).json({ error: { code: "invalid", message: Object.values(check.errors)[0], fields: check.errors } });
      if (all.some((t) => t.id !== before.id && t.code === check.value.code)) return res.status(409).json({ error: { code: "duplicate", message: `Type ${check.value.code} already exists`, fields: { code: "Already used" } } });
      const t = (await inv.updateType(p.id, before.id, check.value))!;
      const diff = describeChanges(
        { ...before, plans: before.plans.length, image: before.imageUrl ? "yes" : "no" },
        { ...check.value, plans: check.value.plans.length, image: check.value.imageUrl ? "yes" : "no" },
        ["code", "name", "rooms", "bathrooms", "area", "plans", "image"]
      );
      await audit(store, req, { action: "unittype.update", entity: "unittype", entityId: t.id, organizationId: p.organizationId, summary: `${p.name}: type ${t.code}${diff ? ` — ${diff}` : " saved"}` });
      changed(p);
      res.json({ type: t });
    })
  );

  r.delete(
    "/admin/projects/:id/unit-types/:typeId",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const t = (await inv.unitTypes(p.id)).find((x) => x.id === req.params.typeId);
      if (!t) return res.status(404).json({ error: { code: "not_found", message: "Unit type not found" } });
      await inv.deleteType(p.id, t.id);
      await audit(store, req, { action: "unittype.delete", entity: "unittype", entityId: t.id, organizationId: p.organizationId, summary: `${p.name}: deleted unit type ${t.code}${t.unitCount ? ` (${t.unitCount} units now have no type)` : ""}` });
      changed(p);
      res.status(204).end();
    })
  );

  /* ───────────── units table + inline edits ───────────── */
  r.get(
    "/admin/projects/:id/units",
    requirePermission("units:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const page = await inv.listUnits(p.id, parseUnitQuery(req.query as Record<string, unknown>));
      res.setHeader("Cache-Control", "no-store");
      res.json({ ...page, project: { id: p.id, name: p.name, slug: p.slug, currency: p.currency, showPrices: p.showPrices } });
    })
  );

  r.patch(
    "/admin/projects/:id/units",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("units:edit"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const check = checkUnitChanges(req.body);
      if (!check.ok) return res.status(422).json({ error: { code: "invalid", message: check.errors[0], errors: check.errors } });
      const before = new Map((await inv.getUnits(p.id, check.value.map((c) => c.id))).map((u) => [u.id, u]));
      const missing = check.value.filter((c) => !before.has(c.id));
      if (missing.length) return res.status(404).json({ error: { code: "not_found", message: `${missing.length} unit${missing.length === 1 ? " was" : "s were"} not found in this project — reload the table` } });
      const updated = await inv.updateUnits(p.id, check.value);
      const lines = check.value
        .map((c) => {
          const b = before.get(c.id)!;
          const d = describeChanges(b, c, ["status", "price", "area"]);
          return d ? { id: c.id, code: b.code, text: `${b.code} ${d}` } : null;
        })
        .filter(Boolean) as { id: string; code: string; text: string }[];
      if (lines.length) {
        const summary = lines.length === 1 ? lines[0].text : `${lines.length} units: ${lines.slice(0, 3).map((l) => l.text).join("; ")}${lines.length > 3 ? "; …" : ""}`;
        await audit(store, req, { action: "units.update", entity: "unit", entityId: lines.length === 1 ? lines[0].id : null, organizationId: p.organizationId, summary: `${p.name}: ${summary}`, details: { changes: lines } });
      }
      changed(p);
      res.json({ units: updated, saved: lines.length });
    })
  );

  /* ───────────── Excel export ───────────── */
  r.get(
    "/admin/projects/:id/units/export",
    requirePermission("units:export"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const units = await inv.allUnits(p.id);
      const buf = await buildWorkbook(units.map(exportRow));
      await audit(store, req, { action: "units.export", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: downloaded ${units.length} units as Excel` });
      res.setHeader("Content-Type", XLSX);
      res.setHeader("Content-Disposition", `attachment; filename="${p.slug}-units-${new Date().toISOString().slice(0, 10)}.xlsx"`);
      res.setHeader("Cache-Control", "no-store");
      res.send(buf);
    })
  );

  /** Empty template with the right columns + two example rows. */
  r.get(
    "/admin/projects/:id/units/template",
    requirePermission("units:import"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const [first] = await inv.sections(p.id);
      const s = first?.name ?? "A";
      const f = first?.floors[0]?.level ?? 1;
      const buf = await buildWorkbook([
        { code: `${s}.${f}.01`, building: s, floor: f, rooms: 2, area: 85.5, terrace: 12, price: 25_000_000, status: "available", orientation: "S", type: "" },
        { code: `${s}.${f}.02`, building: s, floor: f, rooms: 3, area: 110, terrace: 0, price: null, status: "sold", orientation: "NE", type: "" },
      ]);
      res.setHeader("Content-Type", XLSX);
      res.setHeader("Content-Disposition", `attachment; filename="${p.slug}-import-template.xlsx"`);
      res.send(buf);
    })
  );

  /* ───────────── Excel import: preview (dryRun=1) → confirm ───────────── */
  r.post(
    "/admin/projects/:id/units/import",
    rateLimit({ windowMs: 60_000, max: 20 }),
    requirePermission("units:import"),
    upload.single("file"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const fail = (status: number, errors: { row: number; field: string; message: string }[], extra = {}) => res.status(status).json({ ok: false, errorCount: errors.length, errors, ...extra });
      if (!req.file) return fail(400, [{ row: 0, field: "file", message: "Choose an Excel file (.xlsx) to upload" }]);
      let parsed;
      try {
        parsed = await parseWorkbook(req.file.buffer);
      } catch {
        return fail(400, [{ row: 0, field: "file", message: "This file can't be read. Save it as Excel (.xlsx) and try again." }]);
      }
      const headerErrors = validateHeaders(parsed.headers);
      if (headerErrors.length) return fail(422, headerErrors.map((message) => ({ row: 1, field: "header", message })));
      if (parsed.rows.length === 0) return fail(422, [{ row: 0, field: "file", message: "The file has no unit rows under the header" }]);
      if (parsed.rows.length > 20_000) return fail(422, [{ row: 0, field: "file", message: "At most 20,000 units per file" }]);

      const mode = req.query.mode === "insert" ? "insert" : "upsert";
      const dryRun = req.query.dryRun === "1" || req.query.dryRun === "true";
      const createSections = req.query.createSections === "1" || req.query.createSections === "true";
      const sections = await inv.sections(p.id);
      const types = await inv.unitTypes(p.id);
      const current = await inv.allUnits(p.id);
      const existing = new Map(current.map((u) => [`${u.section}|${u.code}`, u]));
      const known = new Set(sections.map((s) => s.name));
      const fresh = new Set<string>();
      if (createSections) for (const row of parsed.rows) {
        const n = String(row.values.building ?? "").trim().toUpperCase();
        if (n && !known.has(n) && /^[A-Z0-9]{1,4}$/.test(n)) fresh.add(n);
      }
      const maxFloor = Math.max(...sections.flatMap((s) => s.floors.map((f) => f.level)), ...parsed.rows.map((row) => (fresh.has(String(row.values.building ?? "").trim().toUpperCase()) ? Number(row.values.floor) || 1 : 1)), 1);
      const { valid, errors, totalRows } = validateRows(parsed.rows, {
        ...DEFAULT_OPTIONS,
        buildings: [...known, ...fresh],
        maxFloor,
        orientations: ORIENTATIONS,
        existing: mode === "insert" ? new Set(existing.keys()) : undefined,
        floorsBySection: new Map(sections.map((s) => [s.name, new Set(s.floors.map((f) => f.level))])),
        types: new Set(types.map((t) => t.code)),
      });
      if (errors.length) return fail(422, errors.slice(0, 2000), { totalRows, validRows: valid.length });

      // preview: what will happen to every row
      const rows = valid.map((v) => {
        const hit = existing.get(`${v.building}|${v.code}`);
        if (!hit) return { code: v.code, section: v.building, action: "insert" as const, changes: {} };
        const before = { ...hit, type: hit.typeCode };
        const after = { ...v };
        const changes: Record<string, [unknown, unknown]> = {};
        for (const f of COMPARE) {
          if (f === "type" && after.type === null) continue; // empty type cell keeps the current type
          if (JSON.stringify(before[f as keyof typeof before]) !== JSON.stringify(after[f as keyof typeof after])) changes[f] = [before[f as keyof typeof before], after[f as keyof typeof after]];
        }
        return { code: v.code, section: v.building, action: Object.keys(changes).length ? ("update" as const) : ("unchanged" as const), changes };
      });
      const count = (a: string) => rows.filter((x) => x.action === a).length;
      const summary = { totalRows, inserts: count("insert"), updates: count("update"), unchanged: count("unchanged"), newSections: [...fresh].filter((n) => valid.some((v) => v.building === n)) };
      if (dryRun) {
        const order = { insert: 0, update: 1, unchanged: 2 };
        return res.json({ ok: true, dryRun: true, mode, ...summary, rows: [...rows].sort((a, b) => order[a.action] - order[b.action]).slice(0, 500) });
      }
      const toWrite = valid.filter((_, i) => rows[i].action !== "unchanged");
      const result = toWrite.length ? await inv.importUnits(p.id, toWrite, { mode, createSections }) : { inserted: 0, updated: 0, newSections: [] };
      await audit(store, req, {
        action: "units.import", entity: "project", entityId: p.id, organizationId: p.organizationId,
        summary: `${p.name}: imported "${req.file.originalname.slice(0, 80)}" — ${result.inserted} new, ${result.updated} updated, ${summary.unchanged} unchanged${result.newSections.length ? `; new sections ${result.newSections.join(", ")}` : ""}`,
        details: { file: req.file.originalname, ...result, unchanged: summary.unchanged },
      });
      changed(p);
      res.json({ ok: true, ...result, unchanged: summary.unchanged, totalRows });
    })
  );

  return r;
}

/**
 * Memory mode: GET /api/units for the website's built-in project (same shape as the Prisma route in units.ts),
 * read from the admin inventory so edits in the admin panel show on the website. Prices hidden when the project says so.
 */
export function memoryUnitsRouter(store: AdminStore, inv: InventoryStore, projectId: string) {
  const r = Router();
  r.get(
    "/",
    wrap(async (_req, res) => {
      const p = await store.getProject(projectId);
      const units = await inv.allUnits(projectId);
      res.setHeader("Cache-Control", "no-store");
      res.json(
        units.map((u) => ({
          id: u.id, code: u.code, building: u.section, floor: u.floor, rooms: u.rooms, area: u.area, terrace: u.terrace,
          price: p?.showPrices === false ? null : u.price, status: u.status, orientation: u.orientation, type: u.typeCode,
        }))
      );
    })
  );
  return r;
}
