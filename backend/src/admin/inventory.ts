/**
 * Inventory for the admin panel (roadmap P7, weeks 23–24): sections + floors (structure editor), unit types,
 * the units table (search / filter / sort / pages), inline edits and the Excel import.
 *
 * Two implementations with one interface:
 *   - memory  (PUBLIC_API_SOURCE=memory, demo without a database) — this file, saved to STORAGE_DIR/inventory.json
 *   - Prisma  (PostgreSQL) — prismaInventory.ts
 * Validation lives here as pure functions so both behave the same.
 */
import { randomBytes } from "node:crypto";
import type { ValidUnit } from "../import/validator.js";
import { jsonFile } from "../lib/jsonFile.js";
import type { Dataset } from "../seed/dataset.js";

export type Status = "available" | "reserved" | "sold";
export const STATUSES: Status[] = ["available", "reserved", "sold"];
export type FloorDef = { level: number; label: string };
export type Section = { id: string; name: string; sortOrder: number; floors: FloorDef[]; unitCount: number; unitsPerLevel: Record<string, number> };
export type SectionInput = { id?: string; name: string; floors: FloorDef[] };
export type PlanKind = "FLOOR_PLAN" | "FURNISHED_PLAN" | "SITE_PLAN";
export const PLAN_KINDS: PlanKind[] = ["FLOOR_PLAN", "FURNISHED_PLAN", "SITE_PLAN"];
export type PlanRec = { id: string; kind: PlanKind; title: string; url: string; sortOrder: number };
export type UnitType = {
  id: string; code: string; name: string; rooms: number; bathrooms: number | null; area: number | null;
  description: string | null; imageUrl: string | null; sortOrder: number; plans: PlanRec[]; unitCount: number;
};
export type UnitTypeInput = {
  code: string; name: string; rooms: number; bathrooms: number | null; area: number | null;
  description: string | null; imageUrl: string | null; plans: Omit<PlanRec, "id">[];
};
export type InvUnit = {
  id: string; code: string; sectionId: string; section: string; floor: number; rooms: number; area: number; terrace: number;
  price: number | null; status: Status; orientation: string; typeId: string | null; typeCode: string | null; updatedAt: string;
};
export const UNIT_SORTS = ["code", "section", "floor", "rooms", "area", "price", "status", "updatedAt"] as const;
export type UnitSort = (typeof UNIT_SORTS)[number];
export type UnitQuery = {
  q?: string; status?: Status; section?: string; floor?: number; type?: string;
  sort: UnitSort; dir: "asc" | "desc"; page: number; pageSize: number;
};
export type UnitPage = { items: InvUnit[]; total: number; page: number; pageSize: number; pages: number; counts: Record<Status, number> };
export type UnitChange = { id: string; status?: Status; price?: number | null; area?: number };
export type ImportResult = { inserted: number; updated: number; newSections: string[] };

/* camera views (week 25): frames per day / night slot + clickable unit masks per frame */
export type ViewSlot = "day" | "night";
export type ViewFrames = { day: string[]; night: string[] };
export type ViewRec = { id: string; key: string; label: string; sortOrder: number; isDefault: boolean; version: number; frames: ViewFrames; maskCounts: Record<string, number> };
export type MaskRec = { unitId: string; code: string; frame: number; points: [number, number][] };

export interface InventoryStore {
  sections(projectId: string): Promise<Section[]>;
  /**
   * Replace the project's sections with this ordered list (already validated with checkStructure).
   * A renamed section renames its unit codes too (F.1.01 → F1.1.01), so exports keep importing cleanly.
   */
  saveStructure(projectId: string, sections: SectionInput[]): Promise<Section[]>;
  unitTypes(projectId: string): Promise<UnitType[]>;
  createType(projectId: string, t: UnitTypeInput): Promise<UnitType>;
  updateType(projectId: string, id: string, t: UnitTypeInput): Promise<UnitType | null>;
  deleteType(projectId: string, id: string): Promise<boolean>;
  listUnits(projectId: string, q: UnitQuery): Promise<UnitPage>;
  allUnits(projectId: string): Promise<InvUnit[]>;
  getUnits(projectId: string, ids: string[]): Promise<InvUnit[]>;
  updateUnits(projectId: string, changes: UnitChange[]): Promise<InvUnit[]>;
  importUnits(projectId: string, rows: ValidUnit[], opts: { mode: "insert" | "upsert"; createSections: boolean }): Promise<ImportResult>;
  /* views + masks */
  views(projectId: string): Promise<ViewRec[]>;
  createView(projectId: string, v: { key: string; label: string }): Promise<ViewRec>;
  updateView(projectId: string, id: string, patch: { label?: string; frames?: ViewFrames; isDefault?: boolean; bumpVersion?: boolean }): Promise<ViewRec | null>;
  reorderViews(projectId: string, ids: string[]): Promise<ViewRec[]>;
  deleteView(projectId: string, id: string): Promise<boolean>;
  masks(projectId: string, viewId: string, frame?: number): Promise<MaskRec[]>;
  /** Replace all masks of one frame. */
  setMasks(projectId: string, viewId: string, frame: number, masks: { unitId: string; points: [number, number][] }[]): Promise<number>;
}

/* ───────────────────────── pure helpers (both stores) ───────────────────────── */

export const floorLabel = (level: number) => (level === 0 ? "Ground floor" : level < 0 ? `Basement ${-level}` : `Floor ${level}`);
export const defaultFloors = (count: number): FloorDef[] => Array.from({ length: Math.max(1, count) }, (_, i) => ({ level: i + 1, label: floorLabel(i + 1) }));
/** "F.1.01" with section F renamed to F1 → "F1.1.01" (codes that don't start with the old name stay). */
export const renameCode = (code: string, from: string, to: string) => (code.startsWith(`${from}.`) ? `${to}${code.slice(from.length)}` : code);
export const newId = (prefix: string) => `${prefix}_${randomBytes(6).toString("hex")}`;
const SECTION_NAME = /^[A-Z0-9]{1,4}$/;
const str = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");

/** Query string → UnitQuery (unknown values fall back to safe defaults). */
export function parseUnitQuery(q: Record<string, unknown>): UnitQuery {
  const sort = UNIT_SORTS.includes(q.sort as UnitSort) ? (q.sort as UnitSort) : "code";
  const status = STATUSES.includes(q.status as Status) ? (q.status as Status) : undefined;
  const floor = q.floor !== undefined && q.floor !== "" && Number.isInteger(Number(q.floor)) ? Number(q.floor) : undefined;
  const pageSize = [25, 50, 100, 200].includes(Number(q.pageSize)) ? Number(q.pageSize) : 50;
  return {
    q: str(q.q).slice(0, 60) || undefined,
    status,
    section: str(q.section).slice(0, 60) || undefined,
    floor,
    type: str(q.type).slice(0, 60) || undefined,
    sort,
    dir: q.dir === "desc" ? "desc" : "asc",
    page: Math.max(1, Math.min(10_000, Math.floor(Number(q.page) || 1))),
    pageSize,
  };
}

/** Natural compare so A.2.01 comes before A.10.01. */
const natural = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Filter + sort + paginate in memory (memory store; also the reference behaviour for the Prisma store). */
export function queryUnits(all: InvUnit[], q: UnitQuery): UnitPage {
  const needle = q.q?.toLowerCase();
  const rows = all.filter(
    (u) =>
      (!needle || u.code.toLowerCase().includes(needle) || u.section.toLowerCase() === needle || (u.typeCode ?? "").toLowerCase() === needle) &&
      (!q.status || u.status === q.status) &&
      (!q.section || u.sectionId === q.section) &&
      (q.floor === undefined || u.floor === q.floor) &&
      (!q.type || (q.type === "none" ? !u.typeId : u.typeId === q.type))
  );
  const sign = q.dir === "desc" ? -1 : 1;
  const key = (u: InvUnit): string | number | null =>
    q.sort === "section" ? u.section : q.sort === "updatedAt" ? u.updatedAt : q.sort === "code" ? u.code : (u[q.sort] as number | string | null);
  rows.sort((a, b) => {
    const ka = key(a), kb = key(b);
    if (ka === kb) return natural.compare(a.code, b.code);
    if (ka === null) return 1; // empty prices last either way
    if (kb === null) return -1;
    const c = typeof ka === "number" && typeof kb === "number" ? ka - kb : natural.compare(String(ka), String(kb));
    return c * sign;
  });
  const counts = { available: 0, reserved: 0, sold: 0 };
  for (const u of all) counts[u.status]++;
  const pages = Math.max(1, Math.ceil(rows.length / q.pageSize));
  const page = Math.min(q.page, pages);
  return { items: rows.slice((page - 1) * q.pageSize, page * q.pageSize), total: rows.length, page, pageSize: q.pageSize, pages, counts };
}

/**
 * Structure editor input → clean ordered list, or errors.
 * A section or floor that still has units can't be removed (the admin is told which units first).
 */
export function checkStructure(body: unknown, current: Section[]): { ok: true; value: SectionInput[] } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const list = Array.isArray((body as { sections?: unknown })?.sections) ? ((body as { sections: unknown[] }).sections as Record<string, unknown>[]) : null;
  if (!list) return { ok: false, errors: ["Send { sections: [...] }"] };
  if (list.length > 60) errors.push("At most 60 sections");
  const byId = new Map(current.map((s) => [s.id, s]));
  const names = new Set<string>();
  const value: SectionInput[] = [];
  for (const raw of list) {
    const name = str(raw?.name).toUpperCase();
    const id = typeof raw?.id === "string" && byId.has(raw.id) ? raw.id : undefined;
    if (!SECTION_NAME.test(name)) {
      errors.push(`Section "${name || "(empty)"}": use 1–4 capital letters or digits, e.g. A, B2, T1`);
      continue;
    }
    if (names.has(name)) errors.push(`Section ${name} is listed twice`);
    names.add(name);
    const floorsRaw = Array.isArray(raw?.floors) ? (raw.floors as Record<string, unknown>[]) : [];
    if (floorsRaw.length === 0) errors.push(`Section ${name}: add at least one floor`);
    if (floorsRaw.length > 120) errors.push(`Section ${name}: at most 120 floors`);
    const levels = new Set<number>();
    const floors: FloorDef[] = [];
    for (const f of floorsRaw) {
      const level = Number(f?.level);
      const label = str(f?.label).slice(0, 40) || floorLabel(level);
      if (!Number.isInteger(level) || level < -5 || level > 150) {
        errors.push(`Section ${name}: floor level must be a whole number from -5 to 150`);
        continue;
      }
      if (levels.has(level)) errors.push(`Section ${name}: level ${level} is listed twice`);
      levels.add(level);
      floors.push({ level, label });
    }
    // floors with units can't disappear
    const before = id ? byId.get(id)! : null;
    if (before) {
      for (const [lvl, n] of Object.entries(before.unitsPerLevel)) {
        if (n > 0 && !levels.has(Number(lvl))) errors.push(`Section ${name}: floor ${lvl} still has ${n} unit${n === 1 ? "" : "s"} — move or delete them first`);
      }
    }
    value.push({ id, name, floors });
  }
  const kept = new Set(value.map((s) => s.id).filter(Boolean));
  for (const s of current) {
    if (!kept.has(s.id) && s.unitCount > 0) errors.push(`Section ${s.name} still has ${s.unitCount} unit${s.unitCount === 1 ? "" : "s"} and can't be removed`);
  }
  if (value.length === 0 && !errors.length) errors.push("Keep at least one section");
  return errors.length ? { ok: false, errors } : { ok: true, value };
}

/** Inline edits from the units table. */
export function checkUnitChanges(body: unknown): { ok: true; value: UnitChange[] } | { ok: false; errors: string[] } {
  const list = (body as { changes?: unknown })?.changes;
  if (!Array.isArray(list) || list.length === 0) return { ok: false, errors: ["Nothing to save"] };
  if (list.length > 1000) return { ok: false, errors: ["At most 1,000 units per save"] };
  const errors: string[] = [];
  const value: UnitChange[] = [];
  const seen = new Set<string>();
  for (const raw of list as Record<string, unknown>[]) {
    const id = str(raw?.id);
    if (!id || seen.has(id)) {
      errors.push(id ? `Unit ${id} is listed twice` : "A change without unit id");
      continue;
    }
    seen.add(id);
    const c: UnitChange = { id };
    const label = str(raw?.code) || id;
    if (raw.status !== undefined) {
      if (!STATUSES.includes(raw.status as Status)) errors.push(`${label}: status must be available, reserved or sold`);
      else c.status = raw.status as Status;
    }
    if (raw.price !== undefined) {
      if (raw.price === null || raw.price === "") c.price = null;
      else {
        const p = Number(raw.price);
        if (!Number.isInteger(p) || p <= 0 || p > 1e12) errors.push(`${label}: price must be a positive whole number`);
        else c.price = p;
      }
    }
    if (raw.area !== undefined) {
      const a = Number(raw.area);
      if (!Number.isFinite(a) || a <= 0 || a > 10_000) errors.push(`${label}: area must be between 0 and 10,000 m²`);
      else c.area = Math.round(a * 100) / 100;
    }
    if (raw.status === undefined && raw.price === undefined && raw.area === undefined) errors.push(`${label}: nothing to change`);
    value.push(c);
  }
  return errors.length ? { ok: false, errors } : { ok: true, value };
}

const TYPE_CODE = /^[A-Z0-9][A-Z0-9-]{0,11}$/;
const IMG_DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const URL_OK = /^(https:\/\/|\/)[^\s"'<>]{1,500}$/;
const MAX_IMG = 2.5 * 1024 * 1024;
const imageError = (v: string) =>
  v.startsWith("data:") ? (!IMG_DATA.test(v) ? "must be a JPG, PNG or WebP" : v.length * 0.75 > MAX_IMG ? "is too large (max 2.5 MB)" : null) : !URL_OK.test(v) ? "must be an https:// link or an uploaded image" : null;

export function checkUnitType(body: Record<string, unknown>): { ok: true; value: UnitTypeInput } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const code = str(body.code).toUpperCase();
  if (!TYPE_CODE.test(code)) errors.code = "Code: 1–12 capital letters, digits or dashes, e.g. T2 or A-1";
  const name = str(body.name);
  if (name.length < 2 || name.length > 60) errors.name = "Name must be 2–60 characters";
  const rooms = Number(body.rooms);
  if (!Number.isInteger(rooms) || rooms < 0 || rooms > 20) errors.rooms = "Rooms must be a whole number from 0 to 20";
  const bathRaw = body.bathrooms;
  const bathrooms = bathRaw === null || bathRaw === undefined || bathRaw === "" ? null : Number(bathRaw);
  if (bathrooms !== null && (!Number.isInteger(bathrooms) || bathrooms < 0 || bathrooms > 20)) errors.bathrooms = "Bathrooms must be a whole number from 0 to 20";
  const areaRaw = body.area;
  const area = areaRaw === null || areaRaw === undefined || areaRaw === "" ? null : Math.round(Number(areaRaw) * 100) / 100;
  if (area !== null && (!Number.isFinite(area) || area <= 0 || area > 10_000)) errors.area = "Area must be between 0 and 10,000 m²";
  const description = str(body.description).slice(0, 400) || null;
  const imageUrl = str(body.imageUrl) || null;
  if (imageUrl) {
    const e = imageError(imageUrl);
    if (e) errors.imageUrl = `Image ${e}`;
  }
  const plans: Omit<PlanRec, "id">[] = [];
  const plansRaw = Array.isArray(body.plans) ? (body.plans as Record<string, unknown>[]) : [];
  if (plansRaw.length > 8) errors.plans = "At most 8 plans per type";
  plansRaw.slice(0, 8).forEach((p, i) => {
    const url = str(p?.url);
    const kind = PLAN_KINDS.includes(p?.kind as PlanKind) ? (p.kind as PlanKind) : "FLOOR_PLAN";
    const title = str(p?.title).slice(0, 80) || (kind === "FURNISHED_PLAN" ? "Furnished plan" : kind === "SITE_PLAN" ? "Site plan" : "Floor plan");
    const e = url ? imageError(url) : "is missing";
    if (e) errors.plans = `Plan ${i + 1}: image ${e}`;
    else plans.push({ kind, title, url, sortOrder: i });
  });
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { code, name, rooms, bathrooms, area, description, imageUrl, plans } };
}

/* ───────────────────────── memory store ───────────────────────── */

type MemUnit = Omit<InvUnit, "section" | "typeCode">;
type MemSection = Omit<Section, "unitCount" | "unitsPerLevel">;
type MemType = Omit<UnitType, "unitCount">;
type MemView = Omit<ViewRec, "maskCounts"> & { masks: { frame: number; unitId: string; points: [number, number][] }[] };
export type MemProject = { sections: MemSection[]; types: MemType[]; units: MemUnit[]; views?: MemView[] };
type Doc = { version: 1; projects: Record<string, MemProject> };

/** Demo project data from the seed dataset (same data the database seed writes). */
export function projectFromDataset(ds: Dataset): MemProject {
  const now = new Date().toISOString();
  return {
    sections: ds.buildings.map((b, i) => ({ id: b.id, name: b.name, sortOrder: i, floors: defaultFloors(b.floors) })),
    types: ds.types.map((t, i) => ({
      id: t.id, code: t.code, name: t.name, rooms: t.rooms, bathrooms: Math.max(1, t.rooms - 1), area: null,
      description: null, imageUrl: null, sortOrder: i,
      plans: ds.plans.filter((p) => p.typeId === t.id).map((p) => ({ id: p.id, kind: p.kind, title: p.title, url: p.url, sortOrder: p.sortOrder })),
    })),
    units: ds.units.map((u) => ({
      id: u.id, code: u.code, sectionId: u.buildingId, floor: u.floor, rooms: u.rooms, area: u.area, terrace: u.terrace,
      price: u.price, status: u.status.toLowerCase() as Status, orientation: u.orientation, typeId: u.typeId, updatedAt: now,
    })),
  };
}

export function createMemoryInventory(opts: { file: string | null; seed?: (projectId: string) => MemProject | null }) {
  const doc = jsonFile<Doc>(opts.file, () => ({ version: 1, projects: {} }));
  const listeners = new Set<(projectId: string) => void>();
  const changed = (projectId: string) => {
    doc.save();
    for (const l of listeners) l(projectId);
  };
  const project = (id: string): MemProject => {
    const all = doc.get().projects;
    if (!all[id]) {
      all[id] = opts.seed?.(id) ?? { sections: [], types: [], units: [] };
      doc.save();
    }
    return all[id];
  };
  const view = (p: MemProject) => {
    const sec = new Map(p.sections.map((s) => [s.id, s.name]));
    const typ = new Map(p.types.map((t) => [t.id, t.code]));
    return (u: MemUnit): InvUnit => ({ ...u, section: sec.get(u.sectionId) ?? "?", typeCode: u.typeId ? typ.get(u.typeId) ?? null : null });
  };
  const sectionsOf = (p: MemProject): Section[] =>
    [...p.sections]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => {
        const perLevel: Record<string, number> = {};
        let n = 0;
        for (const u of p.units) if (u.sectionId === s.id) (perLevel[u.floor] = (perLevel[u.floor] ?? 0) + 1), n++;
        return { ...s, floors: s.floors.map((f) => ({ ...f })), unitCount: n, unitsPerLevel: perLevel };
      });
  const typesOf = (p: MemProject): UnitType[] =>
    [...p.types].sort((a, b) => a.sortOrder - b.sortOrder || natural.compare(a.code, b.code)).map((t) => ({ ...t, plans: t.plans.map((x) => ({ ...x })), unitCount: p.units.filter((u) => u.typeId === t.id).length }));

  const viewsOf = (p: MemProject): ViewRec[] =>
    [...(p.views ?? [])]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ masks, ...v }) => {
        const counts: Record<string, number> = {};
        for (const m of masks) counts[m.frame] = (counts[m.frame] ?? 0) + 1;
        return { ...v, frames: { day: [...v.frames.day], night: [...v.frames.night] }, maskCounts: counts };
      });
  const viewOf = (p: MemProject, id: string) => (p.views ?? []).find((v) => v.id === id);

  const store: InventoryStore & { onChange(fn: (projectId: string) => void): void; snapshot(projectId: string): MemProject; flush(): Promise<void> } = {
    onChange: (fn) => void listeners.add(fn),
    snapshot: (id) => project(id),
    flush: () => doc.flush(),
    sections: async (id) => sectionsOf(project(id)),
    saveStructure: async (id, input) => {
      const p = project(id);
      const keep = new Map(p.sections.map((s) => [s.id, s]));
      for (const s of input) {
        const prev = s.id ? keep.get(s.id) : undefined;
        if (prev && prev.name !== s.name) for (const u of p.units) if (u.sectionId === prev.id) u.code = renameCode(u.code, prev.name, s.name);
      }
      p.sections = input.map((s, i) => {
        const prev = s.id ? keep.get(s.id) : undefined;
        return { id: prev?.id ?? newId("sec"), name: s.name, sortOrder: i, floors: s.floors.map((f) => ({ ...f })) };
      });
      changed(id);
      return sectionsOf(p);
    },
    unitTypes: async (id) => typesOf(project(id)),
    createType: async (id, t) => {
      const p = project(id);
      const rec: MemType = { ...t, id: newId("typ"), sortOrder: p.types.length, plans: t.plans.map((x) => ({ ...x, id: newId("pln") })) };
      p.types.push(rec);
      changed(id);
      return typesOf(p).find((x) => x.id === rec.id)!;
    },
    updateType: async (id, typeId, t) => {
      const p = project(id);
      const rec = p.types.find((x) => x.id === typeId);
      if (!rec) return null;
      Object.assign(rec, t, { plans: t.plans.map((x) => ({ ...x, id: newId("pln") })) });
      changed(id);
      return typesOf(p).find((x) => x.id === typeId)!;
    },
    deleteType: async (id, typeId) => {
      const p = project(id);
      const i = p.types.findIndex((x) => x.id === typeId);
      if (i < 0) return false;
      p.types.splice(i, 1);
      for (const u of p.units) if (u.typeId === typeId) u.typeId = null; // units stay, without a type
      changed(id);
      return true;
    },
    listUnits: async (id, q) => {
      const p = project(id);
      return queryUnits(p.units.map(view(p)), q);
    },
    allUnits: async (id) => {
      const p = project(id);
      const v = view(p);
      return p.units.map(v).sort((a, b) => natural.compare(a.code, b.code));
    },
    getUnits: async (id, ids) => {
      const p = project(id);
      const want = new Set(ids);
      return p.units.filter((u) => want.has(u.id)).map(view(p));
    },
    updateUnits: async (id, changes) => {
      const p = project(id);
      const byId = new Map(p.units.map((u) => [u.id, u]));
      const now = new Date().toISOString();
      for (const c of changes) {
        const u = byId.get(c.id);
        if (!u) continue;
        if (c.status !== undefined) u.status = c.status;
        if (c.price !== undefined) u.price = c.price;
        if (c.area !== undefined) u.area = c.area;
        u.updatedAt = now;
      }
      changed(id);
      return store.getUnits(id, changes.map((c) => c.id));
    },
    importUnits: async (id, rows, o) => {
      const p = project(id);
      const now = new Date().toISOString();
      const secByName = new Map(p.sections.map((s) => [s.name, s]));
      const typeByCode = new Map(p.types.map((t) => [t.code, t.id]));
      const newSections: string[] = [];
      if (o.createSections) {
        const levels = new Map<string, Set<number>>();
        for (const r of rows) if (!secByName.has(r.building)) (levels.get(r.building) ?? levels.set(r.building, new Set()).get(r.building)!).add(r.floor);
        for (const [name, lv] of levels) {
          const max = Math.max(...lv, 1);
          const s: MemSection = { id: newId("sec"), name, sortOrder: p.sections.length, floors: defaultFloors(max) };
          p.sections.push(s);
          secByName.set(name, s);
          newSections.push(name);
        }
      }
      const existing = new Map(p.units.map((u) => [`${p.sections.find((s) => s.id === u.sectionId)?.name}|${u.code}`, u]));
      let inserted = 0, updated = 0;
      for (const r of rows) {
        const sec = secByName.get(r.building)!;
        const fields = {
          floor: r.floor, rooms: r.rooms, area: r.area, terrace: r.terrace, price: r.price, status: r.status, orientation: r.orientation,
          ...(r.type !== null ? { typeId: typeByCode.get(r.type) ?? null } : {}),
          updatedAt: now,
        };
        const hit = existing.get(`${r.building}|${r.code}`);
        if (hit && o.mode === "upsert") {
          Object.assign(hit, fields);
          updated++;
        } else if (!hit) {
          p.units.push({ id: newId("unt"), code: r.code, sectionId: sec.id, typeId: null, ...fields });
          inserted++;
        }
      }
      changed(id);
      return { inserted, updated, newSections };
    },
    views: async (id) => viewsOf(project(id)),
    createView: async (id, v) => {
      const p = project(id);
      p.views ??= [];
      const rec: MemView = { id: newId("viw"), key: v.key, label: v.label, sortOrder: p.views.length, isDefault: p.views.length === 0, version: 1, frames: { day: [], night: [] }, masks: [] };
      p.views.push(rec);
      changed(id);
      return viewsOf(p).find((x) => x.id === rec.id)!;
    },
    updateView: async (id, viewId, patch) => {
      const p = project(id);
      const v = viewOf(p, viewId);
      if (!v) return null;
      if (patch.label !== undefined) v.label = patch.label;
      if (patch.frames) v.frames = { day: [...patch.frames.day], night: [...patch.frames.night] };
      if (patch.isDefault) for (const o of p.views ?? []) o.isDefault = o.id === viewId;
      if (patch.bumpVersion) v.version++;
      changed(id);
      return viewsOf(p).find((x) => x.id === viewId)!;
    },
    reorderViews: async (id, ids) => {
      const p = project(id);
      const pos = new Map(ids.map((x, i) => [x, i]));
      for (const v of p.views ?? []) v.sortOrder = pos.get(v.id) ?? 1000 + v.sortOrder;
      changed(id);
      return viewsOf(p);
    },
    deleteView: async (id, viewId) => {
      const p = project(id);
      const i = (p.views ?? []).findIndex((v) => v.id === viewId);
      if (i < 0) return false;
      const [gone] = p.views!.splice(i, 1);
      if (gone.isDefault && p.views!.length) [...p.views!].sort((a, b) => a.sortOrder - b.sortOrder)[0].isDefault = true;
      changed(id);
      return true;
    },
    masks: async (id, viewId, frame) => {
      const p = project(id);
      const v = viewOf(p, viewId);
      if (!v) return [];
      const codes = new Map(p.units.map((u) => [u.id, u.code]));
      return v.masks.filter((m) => frame === undefined || m.frame === frame).map((m) => ({ ...m, code: codes.get(m.unitId) ?? "?" }));
    },
    setMasks: async (id, viewId, frame, list) => {
      const p = project(id);
      const v = viewOf(p, viewId);
      if (!v) return 0;
      v.masks = [...v.masks.filter((m) => m.frame !== frame), ...list.map((m) => ({ frame, unitId: m.unitId, points: m.points }))];
      changed(id);
      return list.length;
    },
  };
  return store;
}
export type MemoryInventory = ReturnType<typeof createMemoryInventory>;
