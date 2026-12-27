/**
 * Unit list filters — one model shared by the filter bar, the URL and the backend API.
 *
 * Parameter names and meaning are exactly those of `GET /api/projects/:slug/units`
 * (backend/docs/api-contract.md): areaMin / areaMax (m²), priceMin / priceMax (PKR), rooms, floor, section,
 * type, status (lists = OR inside one filter, AND between filters), sort=field:dir.
 * `applyFilters` gives the same result as the API's `queryUnits` (checked by backend/src/api/filterContract.test.ts),
 * so the list can filter instantly in the browser and a copied URL / API call returns the same units.
 *
 * Pure TypeScript, no imports — the backend test imports this file directly.
 */

export type FilterStatus = "available" | "reserved" | "sold";
export type SortField = "code" | "price" | "area" | "rooms" | "floor";
export type SortDir = "asc" | "desc";

/** The fields of a unit the filters look at (the web `Unit` type has all of them). */
export type FilterableUnit = {
  id: string;
  code: string;
  building: string;
  floor: number;
  rooms: number;
  area: number; // m²
  price: number | null;
  status: FilterStatus;
  type?: string | null;
};

export type UnitFilters = {
  q: string;
  status: FilterStatus[];
  rooms: number[];
  floor: number[];
  section: string[];
  type: string[];
  areaMin: number | null; // m²
  areaMax: number | null; // m²
  priceMin: number | null;
  priceMax: number | null;
  sort: { field: SortField; dir: SortDir } | null; // null = recommended (code order)
};

export const EMPTY_FILTERS: UnitFilters = {
  q: "",
  status: [],
  rooms: [],
  floor: [],
  section: [],
  type: [],
  areaMin: null,
  areaMax: null,
  priceMin: null,
  priceMax: null,
  sort: null,
};

/** Unit types used across the platform (same codes as the backend seed). */
export const UNIT_TYPES = [
  { code: "T1", name: "Studio" },
  { code: "T2", name: "Two-room" },
  { code: "T3", name: "Three-room" },
  { code: "T4", name: "Four-room+" },
] as const;

/** Type code of a unit: the real one when the backend sent it, otherwise derived from the rooms (T1–T4). */
export function unitTypeCode(u: Pick<FilterableUnit, "rooms" | "type">): string {
  if (u.type) return u.type;
  return `T${Math.min(4, Math.max(1, Math.round(u.rooms) || 1))}`;
}
/** Named types of bundled projects (Onyx Villa) — shown next to the code on unit cards. */
const EXTRA_TYPE_NAMES: Record<string, string> = { "OV-A": "Courtyard", "OV-B": "Courtyard Grand" };
export function unitTypeName(code: string): string {
  return UNIT_TYPES.find((t) => t.code === code)?.name ?? EXTRA_TYPE_NAMES[code] ?? code;
}

const STATUSES: FilterStatus[] = ["available", "reserved", "sold"];
const SORT_FIELDS: SortField[] = ["code", "price", "area", "rooms", "floor"];
/** Filter params kept in the URL (API names) + `q` for the search box. */
export const FILTER_KEYS = ["q", "status", "rooms", "floor", "section", "type", "areaMin", "areaMax", "priceMin", "priceMax", "sort"] as const;

const collator = new Intl.Collator("en", { numeric: true });

/* ------------------------------------------------------------------ URL / API params */

function list(p: URLSearchParams, k: string): string[] {
  return p
    .getAll(k)
    .flatMap((v) => v.split(","))
    .map((s) => s.trim())
    .filter(Boolean);
}
function ints(p: URLSearchParams, k: string, max: number): number[] {
  return [...new Set(list(p, k).filter((s) => /^\d+$/.test(s)).map(Number).filter((n) => n <= max))].sort((a, b) => a - b);
}
function num(p: URLSearchParams, k: string): number | null {
  const v = p.get(k);
  if (v == null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** URL (or API) query → filters. Unknown / broken values are ignored, never thrown. */
export function parseFilters(p: URLSearchParams): UnitFilters {
  const sortRaw = (p.get("sort") ?? "").split(":");
  const field = SORT_FIELDS.find((f) => f === sortRaw[0]);
  const f: UnitFilters = {
    q: (p.get("q") ?? "").slice(0, 100),
    status: STATUSES.filter((s) => list(p, "status").map((x) => x.toLowerCase()).includes(s)),
    rooms: ints(p, "rooms", 20),
    floor: ints(p, "floor", 200),
    section: [...new Set(list(p, "section").map((s) => s.toUpperCase()))].sort(),
    type: [...new Set(list(p, "type").map((s) => s.toUpperCase()))].sort(),
    areaMin: num(p, "areaMin"),
    areaMax: num(p, "areaMax"),
    priceMin: num(p, "priceMin"),
    priceMax: num(p, "priceMax"),
    sort: field ? { field, dir: sortRaw[1] === "desc" ? "desc" : "asc" } : null,
  };
  // links made before day 81 (?amin=<sq ft>, ?pmin, ?pmax, ?status=available single value) keep working
  if (f.areaMin == null && num(p, "amin") != null) f.areaMin = Math.round((num(p, "amin")! / 10.7639) * 10) / 10;
  if (f.priceMin == null) f.priceMin = num(p, "pmin");
  if (f.priceMax == null) f.priceMax = num(p, "pmax");
  return f;
}

/**
 * Filters → query params. With `forApi` the result is exactly what `GET /api/projects/:slug/units` accepts
 * (no `q` — the API has no text search; the list applies it on top).
 */
export function filtersToParams(f: UnitFilters, opts: { forApi?: boolean } = {}): URLSearchParams {
  const p = new URLSearchParams();
  if (!opts.forApi && f.q.trim()) p.set("q", f.q.trim());
  if (f.status.length) p.set("status", f.status.join(","));
  if (f.rooms.length) p.set("rooms", f.rooms.join(","));
  if (f.floor.length) p.set("floor", f.floor.join(","));
  if (f.section.length) p.set("section", f.section.join(","));
  if (f.type.length) p.set("type", f.type.join(","));
  if (f.areaMin != null) p.set("areaMin", String(f.areaMin));
  if (f.areaMax != null) p.set("areaMax", String(f.areaMax));
  if (f.priceMin != null) p.set("priceMin", String(f.priceMin));
  if (f.priceMax != null) p.set("priceMax", String(f.priceMax));
  if (f.sort) p.set("sort", `${f.sort.field}:${f.sort.dir}`);
  return p;
}

/** How many filters are switched on (search counts as one). Shown on the filter bar and the reset button. */
export function activeFilterCount(f: UnitFilters): number {
  return (
    (f.q.trim() ? 1 : 0) +
    (f.status.length ? 1 : 0) +
    (f.rooms.length ? 1 : 0) +
    (f.floor.length ? 1 : 0) +
    (f.section.length ? 1 : 0) +
    (f.type.length ? 1 : 0) +
    (f.areaMin != null || f.areaMax != null ? 1 : 0) +
    (f.priceMin != null || f.priceMax != null ? 1 : 0)
  );
}

/* ------------------------------------------------------------------ filtering */

/** Same rules as the backend's queryUnits: AND between filters, OR inside one, units without a price never match a price range. */
export function matchesFilters(u: FilterableUnit, f: UnitFilters): boolean {
  if (f.areaMin != null && u.area < f.areaMin) return false;
  if (f.areaMax != null && u.area > f.areaMax) return false;
  if (f.priceMin != null || f.priceMax != null) {
    if (u.price == null) return false;
    if (f.priceMin != null && u.price < f.priceMin) return false;
    if (f.priceMax != null && u.price > f.priceMax) return false;
  }
  if (f.rooms.length && !f.rooms.includes(u.rooms)) return false;
  if (f.floor.length && !f.floor.includes(u.floor)) return false;
  if (f.section.length && !f.section.includes(u.building.toUpperCase())) return false;
  if (f.type.length && !f.type.includes(unitTypeCode(u).toUpperCase())) return false;
  if (f.status.length && !f.status.includes(u.status)) return false;
  const q = f.q.trim().toLowerCase();
  if (q && !`${u.code} ${u.building} ${unitTypeCode(u)} ${unitTypeName(unitTypeCode(u))}`.toLowerCase().includes(q)) return false;
  return true;
}

/** Sort like the API: units without a price always last; ties in natural code order. */
export function sortUnits<T extends FilterableUnit>(units: T[], sort: UnitFilters["sort"]): T[] {
  const field = sort?.field ?? "code";
  const sign = sort?.dir === "desc" ? -1 : 1;
  return [...units].sort((a, b) => {
    let c = 0;
    if (field === "code") c = collator.compare(a.code, b.code);
    else if (field === "price") {
      if (a.price == null || b.price == null) {
        if (a.price == null && b.price == null) c = 0;
        else return a.price == null ? 1 : -1;
      } else c = a.price - b.price;
    } else c = a[field] - b[field];
    if (c !== 0) return c * sign;
    return collator.compare(a.code, b.code) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
}

export function applyFilters<T extends FilterableUnit>(units: T[], f: UnitFilters): T[] {
  return sortUnits(
    units.filter((u) => matchesFilters(u, f)),
    f.sort
  );
}
