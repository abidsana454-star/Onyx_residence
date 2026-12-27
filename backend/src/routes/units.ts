import { Router } from "express";
import multer from "multer";
import { prisma } from "../lib/prisma.js";
import { parseWorkbook, buildWorkbook } from "../import/excel.js";
import { publicApi } from "../api/context.js";
import { validateHeaders, validateRows, DEFAULT_OPTIONS } from "../import/validator.js";
import { rateLimit } from "../security/middleware.js";
import { requirePermission } from "../auth/middleware.js";
import { canSeeOrg } from "../auth/access.js";

export const unitsRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const ORIENTATIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const PROJECT = () => process.env.DEFAULT_PROJECT ?? "Onyx Residences";

const toApi = (u: any) => ({
  id: u.id,
  code: u.code,
  building: u.building.name,
  floor: u.floor,
  rooms: u.rooms,
  area: Number(u.area),
  terrace: Number(u.terrace),
  price: u.price,
  status: String(u.status).toLowerCase(), // frontend uses lowercase
  orientation: u.orientation,
});

const include = { building: true };
const where = () => ({ building: { project: { name: PROJECT() } } });
const orderBy = [{ building: { name: "asc" as const } }, { floor: "asc" as const }, { code: "asc" as const }];

// GET /api/units  -> same shape as frontend src/data/units.ts
unitsRouter.get("/", async (_req, res) => {
  const units = await prisma.unit.findMany({ where: where(), include: { ...include, type: { select: { code: true } } }, orderBy });
  // Project settings → "Show prices" off: prices never leave the server
  const proj = await (prisma.project as any).findUnique({ where: { name: PROJECT() }, select: { showPrices: true } });
  res.setHeader("Cache-Control", "no-store");
  res.json(units.map((u: any) => ({ ...toApi(u), type: u.type?.code ?? null, ...(proj?.showPrices === false ? { price: null } : {}) })));
});

// GET /api/units/export  -> Excel (same columns as import)
// Admin only: full price list export
unitsRouter.get("/export", requirePermission("units:export"), async (req, res) => {
  const proj = await prisma.project.findUnique({ where: { name: PROJECT() }, select: { organizationId: true } });
  if (!proj || !canSeeOrg(req.session!, proj.organizationId)) return res.status(404).json({ error: { code: "not_found", message: "Project not found" } });
  const units = await prisma.unit.findMany({ where: where(), include, orderBy });
  const buf = await buildWorkbook(units.map(toApi));
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", 'attachment; filename="units.xlsx"');
  res.send(buf);
});

// POST /api/units/import  (multipart, field "file")
// All-or-nothing: any error => nothing is saved, full error report returned.
// Admin only: replaces unit data — token + rate limit before the file is even read
unitsRouter.post("/import", rateLimit({ windowMs: 60_000, max: 10 }), requirePermission("units:import"), upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ ok: false, errors: [{ row: 0, field: "file", message: "No file uploaded (field name: file)" }] });

  let parsed;
  try {
    parsed = await parseWorkbook(req.file.buffer);
  } catch {
    return res.status(400).json({ ok: false, errors: [{ row: 0, field: "file", message: "Could not read file. Upload a valid .xlsx" }] });
  }

  const headerErrors = validateHeaders(parsed.headers);
  if (headerErrors.length) return res.status(422).json({ ok: false, errors: headerErrors.map((message) => ({ row: 1, field: "header", message })) });
  if (parsed.rows.length === 0) return res.status(422).json({ ok: false, errors: [{ row: 0, field: "file", message: "File has no data rows" }] });

  const project = await prisma.project.findUnique({ where: { name: PROJECT() }, include: { buildings: true } });
  if (!project) return res.status(500).json({ ok: false, errors: [{ row: 0, field: "project", message: `Project "${PROJECT()}" not found. Run db:seed.` }] });
  // client data separation: a client admin can only import into their own organisation's project
  if (!canSeeOrg(req.session!, project.organizationId)) return res.status(404).json({ ok: false, errors: [{ row: 0, field: "project", message: "Project not found" }] });

  const existingUnits = await prisma.unit.findMany({ where: { building: { projectId: project.id } }, select: { code: true, building: { select: { name: true } } } });
  const existing = new Set(existingUnits.map((u) => `${u.building.name}|${u.code}`));

  // ?mode=upsert -> existing units are updated. Default (insert) rejects existing codes.
  const mode = req.query.mode === "upsert" ? "upsert" : "insert";
  // ?dryRun=1 -> only check the file, save nothing (pilot import: see the full error list first)
  const dryRun = req.query.dryRun === "1" || req.query.dryRun === "true";
  // ?createBuildings=1 -> buildings / sections in the file that the project doesn't have yet are created
  // (a real client project brings its own sections; floors = highest floor in the file)
  const createBuildings = req.query.createBuildings === "1" || req.query.createBuildings === "true";
  const known = new Set<string>(project.buildings.map((b: { name: string }) => b.name));
  const newBuildings = new Map<string, number>();
  if (createBuildings) {
    for (const r of parsed.rows) {
      const name = String(r.values.building ?? "").trim().toUpperCase();
      const floor = Number(r.values.floor);
      if (!name || known.has(name) || !/^[A-Z0-9]{1,4}$/.test(name)) continue;
      newBuildings.set(name, Math.max(newBuildings.get(name) ?? 0, Number.isFinite(floor) ? floor : 0));
    }
  }
  const allBuildings = [...known, ...newBuildings.keys()];
  const maxFloor = Math.max(...project.buildings.map((b: { floors: number }) => b.floors), ...newBuildings.values(), 1);

  const { valid, errors, totalRows } = validateRows(parsed.rows, {
    ...DEFAULT_OPTIONS,
    buildings: allBuildings,
    maxFloor,
    orientations: ORIENTATIONS,
    existing: mode === "insert" ? existing : undefined,
  });
  if (errors.length) return res.status(422).json({ ok: false, totalRows, errorCount: errors.length, errors });

  const inserted = valid.filter((u) => !existing.has(`${u.building}|${u.code}`)).length;
  if (dryRun) {
    return res.json({ ok: true, dryRun: true, mode, totalRows, wouldImport: valid.length, wouldInsert: inserted, wouldUpdate: valid.length - inserted, newBuildings: [...newBuildings.keys()] });
  }

  // create the new sections first (one per name, floors = highest floor seen)
  const created: { id: string; name: string }[] = [];
  for (const [name, floors] of newBuildings) {
    created.push(await prisma.building.create({ data: { projectId: project.id, name, floors: Math.max(1, floors) } }));
  }
  const idByName = new Map<string, string>([...project.buildings, ...created].map((b: { id: string; name: string }) => [b.name, b.id]));

  await prisma.$transaction(
    valid.map((u) => {
      const buildingId = idByName.get(u.building)!;
      const fields = {
        floor: u.floor, rooms: u.rooms, area: u.area, terrace: u.terrace,
        price: u.price, status: u.status.toUpperCase() as any, orientation: u.orientation,
      };
      return mode === "upsert"
        ? prisma.unit.upsert({
            where: { buildingId_code: { buildingId, code: u.code } },
            create: { buildingId, code: u.code, ...fields },
            update: fields,
          })
        : prisma.unit.create({ data: { buildingId, code: u.code, ...fields } });
    })
  );
  publicApi.invalidateProject(project.slug); // public API serves fresh data right after an import
  res.json({ ok: true, mode, imported: valid.length, inserted, updated: valid.length - inserted, newBuildings: created.map((b) => b.name) });
});
