import type { PrismaClient } from "@prisma/client";
import {
  defaultFloors, renameCode, type FloorDef, type ImportResult, type InventoryStore, type InvUnit, type Section, type Status,
  type UnitPage, type UnitType, type UnitTypeInput, type ViewFrames, type ViewRec,
} from "./inventory.js";

/**
 * PostgreSQL version of the admin inventory (same behaviour as the memory store in inventory.ts).
 * Filtering, sorting and paging happen in the database, so the units table stays fast with thousands of units.
 * The client is typed loosely: the admin-panel columns come from migration 20261205120000_admin_panel.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

const UP = (s: Status) => s.toUpperCase();
const floorsOf = (b: Row): FloorDef[] =>
  Array.isArray(b.floorList) && b.floorList.length ? (b.floorList as FloorDef[]) : defaultFloors(b.floors);

const toUnit = (u: Row): InvUnit => ({
  id: u.id, code: u.code, sectionId: u.buildingId, section: u.building?.name ?? "?", floor: u.floor, rooms: u.rooms,
  area: Number(u.area), terrace: Number(u.terrace), price: u.price, status: String(u.status).toLowerCase() as Status,
  orientation: u.orientation, typeId: u.typeId, typeCode: u.type?.code ?? null, updatedAt: new Date(u.updatedAt).toISOString(),
});
const toType = (t: Row): UnitType => ({
  id: t.id, code: t.code, name: t.name, rooms: t.rooms, bathrooms: t.bathrooms ?? null, area: t.area === null || t.area === undefined ? null : Number(t.area),
  description: t.description ?? null, imageUrl: t.imageUrl ?? null, sortOrder: t.sortOrder ?? 0,
  plans: (t.plans ?? []).map((p: Row) => ({ id: p.id, kind: p.kind, title: p.title, url: p.url, sortOrder: p.sortOrder })),
  unitCount: t._count?.units ?? 0,
});
const unitInclude = { building: { select: { name: true } }, type: { select: { code: true } } };

export function createPrismaInventory(prisma: PrismaClient): InventoryStore {
  const db = prisma as Row;

  const sections = async (projectId: string): Promise<Section[]> => {
    const rows: Row[] = await db.building.findMany({ where: { projectId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
    const counts: Row[] = await db.unit.groupBy({ by: ["buildingId", "floor"], where: { building: { projectId } }, _count: { _all: true } });
    return rows.map((b) => {
      const perLevel: Record<string, number> = {};
      let n = 0;
      for (const c of counts) if (c.buildingId === b.id) (perLevel[c.floor] = c._count._all), (n += c._count._all);
      return { id: b.id, name: b.name, sortOrder: b.sortOrder ?? 0, floors: floorsOf(b), unitCount: n, unitsPerLevel: perLevel };
    });
  };

  const getUnits = async (projectId: string, ids: string[]) =>
    ((await db.unit.findMany({ where: { id: { in: ids }, building: { projectId } }, include: unitInclude })) as Row[]).map(toUnit);

  const typeInclude = { plans: { orderBy: { sortOrder: "asc" } }, _count: { select: { units: true } } };
  const planRows = (t: UnitTypeInput) => t.plans.map((p) => ({ kind: p.kind, title: p.title, url: p.url, sortOrder: p.sortOrder }));
  const typeData = (t: UnitTypeInput) => ({
    code: t.code, name: t.name, rooms: t.rooms, bathrooms: t.bathrooms, area: t.area, description: t.description, imageUrl: t.imageUrl,
  });

  return {
    sections,
    saveStructure: async (projectId, input) => {
      const current: Row[] = await db.building.findMany({ where: { projectId }, select: { id: true, name: true } });
      const keep = new Set(input.map((s) => s.id).filter(Boolean));
      // renamed sections: unit codes follow (F.1.01 → F1.1.01)
      const renamed = input.filter((s) => s.id && current.find((c) => c.id === s.id)?.name !== s.name);
      const codeOps: Row[] = [];
      for (const s of renamed) {
        const from = current.find((c) => c.id === s.id)!.name;
        const units: Row[] = await db.unit.findMany({ where: { buildingId: s.id }, select: { id: true, code: true } });
        for (const u of units) if (renameCode(u.code, from, s.name) !== u.code) codeOps.push(db.unit.update({ where: { id: u.id }, data: { code: renameCode(u.code, from, s.name) } }));
      }
      await db.$transaction([
        // removed sections (validation already made sure they have no units)
        db.building.deleteMany({ where: { projectId, id: { in: current.map((c) => c.id).filter((id) => !keep.has(id)) } } }),
        // temporary names first, so swapping two names doesn't hit the unique (projectId, name) index
        ...input.filter((s) => s.id).map((s) => db.building.update({ where: { id: s.id }, data: { name: `~${s.id}` } })),
        ...input.map((s, i) => {
          const data = { name: s.name, sortOrder: i, floorList: s.floors, floors: Math.max(1, ...s.floors.map((f) => f.level)) };
          return s.id ? db.building.update({ where: { id: s.id }, data }) : db.building.create({ data: { projectId, ...data } });
        }),
        ...codeOps,
      ]);
      return sections(projectId);
    },
    unitTypes: async (projectId) =>
      ((await db.unitType.findMany({ where: { projectId }, orderBy: [{ sortOrder: "asc" }, { code: "asc" }], include: typeInclude })) as Row[]).map(toType),
    createType: async (projectId, t) => {
      const sortOrder = await db.unitType.count({ where: { projectId } });
      return toType(await db.unitType.create({ data: { projectId, sortOrder, ...typeData(t), plans: { create: planRows(t) } }, include: typeInclude }));
    },
    updateType: async (projectId, id, t) => {
      const found = await db.unitType.findFirst({ where: { id, projectId }, select: { id: true } });
      if (!found) return null;
      const [, , updated] = await db.$transaction([
        db.plan.deleteMany({ where: { unitTypeId: id } }),
        db.unitType.update({ where: { id }, data: typeData(t) }),
        db.unitType.update({ where: { id }, data: { plans: { create: planRows(t) } }, include: typeInclude }),
      ]);
      return toType(updated);
    },
    deleteType: async (projectId, id) => {
      const r = await db.unitType.deleteMany({ where: { id, projectId } }); // units keep existing (typeId → null)
      return r.count > 0;
    },
    listUnits: async (projectId, q): Promise<UnitPage> => {
      const where: Row = {
        building: { projectId },
        ...(q.q ? { OR: [{ code: { contains: q.q, mode: "insensitive" } }, { building: { projectId, name: q.q.toUpperCase() } }, { type: { code: q.q.toUpperCase() } }] } : {}),
        ...(q.status ? { status: UP(q.status) } : {}),
        ...(q.section ? { buildingId: q.section } : {}),
        ...(q.floor !== undefined ? { floor: q.floor } : {}),
        ...(q.type ? { typeId: q.type === "none" ? null : q.type } : {}),
      };
      const dir = q.dir;
      const orderBy =
        q.sort === "section" ? [{ building: { name: dir } }, { floor: "asc" }, { code: "asc" }]
        : q.sort === "code" ? [{ building: { name: dir } }, { floor: dir }, { code: dir }]
        : q.sort === "price" ? [{ price: { sort: dir, nulls: "last" } }, { code: "asc" }]
        : [{ [q.sort]: dir }, { code: "asc" }];
      const [total, statusCounts] = await Promise.all([
        db.unit.count({ where }),
        db.unit.groupBy({ by: ["status"], where: { building: { projectId } }, _count: { _all: true } }),
      ]);
      const pages = Math.max(1, Math.ceil(total / q.pageSize));
      const page = Math.min(q.page, pages);
      const items: Row[] = await db.unit.findMany({ where, orderBy, skip: (page - 1) * q.pageSize, take: q.pageSize, include: unitInclude });
      const counts = { available: 0, reserved: 0, sold: 0 };
      for (const c of statusCounts as Row[]) counts[String(c.status).toLowerCase() as Status] = c._count._all;
      return { items: items.map(toUnit), total, page, pageSize: q.pageSize, pages, counts };
    },
    allUnits: async (projectId) =>
      ((await db.unit.findMany({ where: { building: { projectId } }, include: unitInclude, orderBy: [{ building: { name: "asc" } }, { floor: "asc" }, { code: "asc" }] })) as Row[]).map(toUnit),
    getUnits,
    updateUnits: async (projectId, changes) => {
      const owned = new Set((await getUnits(projectId, changes.map((c) => c.id))).map((u) => u.id));
      await db.$transaction(
        changes
          .filter((c) => owned.has(c.id))
          .map((c) =>
            db.unit.update({
              where: { id: c.id },
              data: { ...(c.status ? { status: UP(c.status) } : {}), ...(c.price !== undefined ? { price: c.price } : {}), ...(c.area !== undefined ? { area: c.area } : {}) },
            })
          )
      );
      return getUnits(projectId, [...owned]);
    },
    importUnits: async (projectId, rows, o): Promise<ImportResult> => {
      const buildings: Row[] = await db.building.findMany({ where: { projectId } });
      const types: Row[] = await db.unitType.findMany({ where: { projectId }, select: { id: true, code: true } });
      const typeByCode = new Map(types.map((t) => [t.code, t.id]));
      const byName = new Map(buildings.map((b) => [b.name, b.id]));
      const newSections: string[] = [];
      if (o.createSections) {
        const levels = new Map<string, number>();
        for (const r of rows) if (!byName.has(r.building)) levels.set(r.building, Math.max(levels.get(r.building) ?? 1, r.floor));
        let order = buildings.length;
        for (const [name, max] of levels) {
          const b = await db.building.create({ data: { projectId, name, floors: max, sortOrder: order++, floorList: defaultFloors(max) } });
          byName.set(name, b.id);
          newSections.push(name);
        }
      }
      const existing: Row[] = await db.unit.findMany({ where: { building: { projectId } }, select: { code: true, building: { select: { name: true } } } });
      const have = new Set(existing.map((u) => `${u.building.name}|${u.code}`));
      let inserted = 0, updated = 0;
      const ops: Row[] = [];
      for (const r of rows) {
        const buildingId = byName.get(r.building)!;
        const fields = {
          floor: r.floor, rooms: r.rooms, area: r.area, terrace: r.terrace, price: r.price, status: UP(r.status), orientation: r.orientation,
          ...(r.type !== null ? { typeId: typeByCode.get(r.type) ?? null } : {}),
        };
        const exists = have.has(`${r.building}|${r.code}`);
        if (exists && o.mode !== "upsert") continue;
        if (exists) updated++;
        else inserted++;
        ops.push(db.unit.upsert({ where: { buildingId_code: { buildingId, code: r.code } }, create: { buildingId, code: r.code, ...fields }, update: fields }));
      }
      await db.$transaction(ops);
      return { inserted, updated, newSections };
    },

    /* camera views + masks (ProjectView / Mask tables) */
    views: async (projectId) => {
      const rows: Row[] = await db.projectView.findMany({ where: { projectId }, orderBy: { sortOrder: "asc" } });
      const counts: Row[] = await db.mask.groupBy({ by: ["viewId", "frame"], where: { view: { projectId } }, _count: { _all: true } });
      return rows.map((v) => toView(v, counts));
    },
    createView: async (projectId, v) => {
      const n = await db.projectView.count({ where: { projectId } });
      return toView(await db.projectView.create({ data: { projectId, key: v.key, label: v.label, sortOrder: n, isDefault: n === 0, frames: { day: [], night: [] } } }), []);
    },
    updateView: async (projectId, id, patch) => {
      const found = await db.projectView.findFirst({ where: { id, projectId } });
      if (!found) return null;
      const ops: Row[] = [];
      if (patch.isDefault) ops.push(db.projectView.updateMany({ where: { projectId }, data: { isDefault: false } }));
      ops.push(
        db.projectView.update({
          where: { id },
          data: {
            ...(patch.label !== undefined ? { label: patch.label } : {}),
            ...(patch.frames ? { frames: patch.frames } : {}),
            ...(patch.isDefault ? { isDefault: true } : {}),
            ...(patch.bumpVersion ? { version: { increment: 1 } } : {}),
          },
        })
      );
      const res: Row[] = await db.$transaction(ops);
      const counts: Row[] = await db.mask.groupBy({ by: ["viewId", "frame"], where: { viewId: id }, _count: { _all: true } });
      return toView(res[res.length - 1], counts);
    },
    reorderViews: async (projectId, ids) => {
      await db.$transaction(ids.map((id, i) => db.projectView.updateMany({ where: { id, projectId }, data: { sortOrder: i } })));
      const rows: Row[] = await db.projectView.findMany({ where: { projectId }, orderBy: { sortOrder: "asc" } });
      return rows.map((v) => toView(v, []));
    },
    deleteView: async (projectId, id) => {
      const gone = await db.projectView.findFirst({ where: { id, projectId } });
      if (!gone) return false;
      await db.projectView.delete({ where: { id } }); // masks cascade
      if (gone.isDefault) {
        const next = await db.projectView.findFirst({ where: { projectId }, orderBy: { sortOrder: "asc" } });
        if (next) await db.projectView.update({ where: { id: next.id }, data: { isDefault: true } });
      }
      return true;
    },
    masks: async (projectId, viewId, frame) =>
      ((await db.mask.findMany({ where: { viewId, view: { projectId }, ...(frame !== undefined ? { frame } : {}) }, include: { unit: { select: { code: true } } } })) as Row[]).map((m) => ({
        unitId: m.unitId, code: m.unit?.code ?? "?", frame: m.frame ?? 0, points: m.points,
      })),
    setMasks: async (projectId, viewId, frame, list) => {
      const v = await db.projectView.findFirst({ where: { id: viewId, projectId }, select: { id: true } });
      if (!v) return 0;
      await db.$transaction([
        db.mask.deleteMany({ where: { viewId, frame } }),
        db.mask.createMany({ data: list.map((m) => ({ viewId, frame, unitId: m.unitId, points: m.points })) }),
      ]);
      return list.length;
    },
  };
}

function toView(v: Row, counts: Row[]): ViewRec {
  const f = (v.frames ?? {}) as Partial<ViewFrames>;
  const maskCounts: Record<string, number> = {};
  for (const c of counts) if (c.viewId === v.id) maskCounts[c.frame] = c._count._all;
  return {
    id: v.id, key: v.key, label: v.label, sortOrder: v.sortOrder ?? 0, isDefault: !!v.isDefault, version: v.version ?? 1,
    frames: { day: Array.isArray(f.day) ? f.day : [], night: Array.isArray(f.night) ? f.night : [] }, maskCounts,
  };
}
