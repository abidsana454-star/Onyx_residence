import type { ProjectSnapshot, UnitRecord } from "./types.js";
import type { UnitQuery } from "./query.js";

const collator = new Intl.Collator("en", { numeric: true });

export type UnitListItem = {
  id: string; code: string; section: string; floor: number; rooms: number; area: number; terrace: number;
  price: number | null; pricePerM2: number | null; status: string; orientation: string; type: string | null;
};

export function toListItem(u: UnitRecord, section: string, type: string | null): UnitListItem {
  return {
    id: u.id, code: u.code, section, floor: u.floor, rooms: u.rooms, area: u.area, terrace: u.terrace,
    price: u.price, pricePerM2: u.price != null && u.area > 0 ? Math.round(u.price / u.area) : null,
    status: u.status, orientation: u.orientation, type,
  };
}

/** Filter + sort + paginate the snapshot. Pure function. */
export function queryUnits(s: ProjectSnapshot, q: UnitQuery): { items: UnitListItem[]; total: number } {
  const sectionName = new Map(s.buildings.map((b) => [b.id, b.name]));
  const typeCode = new Map(s.types.map((t) => [t.id, t.code]));

  const rooms = q.rooms && new Set(q.rooms);
  const floors = q.floors && new Set(q.floors);
  const sections = q.sections && new Set(q.sections);
  const types = q.types && new Set(q.types);
  const statuses = q.statuses && new Set(q.statuses);
  const hasPrice = q.priceMin !== undefined || q.priceMax !== undefined;

  const rows: { u: UnitRecord; section: string; type: string | null }[] = [];
  for (const u of s.units) {
    const section = sectionName.get(u.buildingId) ?? "";
    const type = u.typeId ? typeCode.get(u.typeId) ?? null : null;
    if (q.areaMin !== undefined && u.area < q.areaMin) continue;
    if (q.areaMax !== undefined && u.area > q.areaMax) continue;
    if (hasPrice) {
      if (u.price == null) continue; // no price -> cannot match a price range
      if (q.priceMin !== undefined && u.price < q.priceMin) continue;
      if (q.priceMax !== undefined && u.price > q.priceMax) continue;
    }
    if (rooms && !rooms.has(u.rooms)) continue;
    if (floors && !floors.has(u.floor)) continue;
    if (sections && !sections.has(section.toLowerCase())) continue;
    if (types && !(type && types.has(type.toLowerCase()))) continue;
    if (statuses && !statuses.has(u.status)) continue;
    rows.push({ u, section, type });
  }

  const { field, dir } = q.sort;
  const sign = dir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    let c = 0;
    if (field === "code") c = collator.compare(a.u.code, b.u.code);
    else if (field === "price") {
      // units without a price always go last, whatever the direction
      if (a.u.price == null || b.u.price == null) {
        if (a.u.price == null && b.u.price == null) c = 0;
        else return a.u.price == null ? 1 : -1;
      } else c = a.u.price - b.u.price;
    } else c = a.u[field] - b.u[field];
    if (c !== 0) return c * sign;
    return collator.compare(a.u.code, b.u.code) || (a.u.id < b.u.id ? -1 : a.u.id > b.u.id ? 1 : 0);
  });

  const start = (q.page - 1) * q.pageSize;
  const items = rows.slice(start, start + q.pageSize).map((r) => toListItem(r.u, r.section, r.type));
  return { items, total: rows.length };
}
