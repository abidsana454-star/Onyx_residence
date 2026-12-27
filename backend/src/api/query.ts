import type { UnitStatus } from "./types.js";

export const SORT_FIELDS = ["code", "price", "area", "rooms", "floor"] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export type UnitQuery = {
  areaMin?: number;
  areaMax?: number;
  priceMin?: number;
  priceMax?: number;
  rooms?: number[];
  floors?: number[];
  sections?: string[]; // lower-cased
  types?: string[]; // lower-cased
  statuses?: UnitStatus[];
  sort: { field: SortField; dir: "asc" | "desc" };
  page: number;
  pageSize: number;
};

export type QueryError = { param: string; message: string };
export type ParseResult = { ok: true; query: UnitQuery } | { ok: false; errors: QueryError[] };

export const DEFAULT_PAGE_SIZE = 24;
export const MAX_PAGE_SIZE = 100;

const KNOWN = new Set([
  "areaMin", "areaMax", "priceMin", "priceMax", "rooms", "floor", "section", "type", "status", "sort", "page", "pageSize",
]);
const STATUSES: UnitStatus[] = ["available", "reserved", "sold"];

/** Express gives string | string[] | object. Repeated params (?rooms=1&rooms=2) are joined like a CSV. */
function text(v: unknown): string | null | undefined {
  if (v === undefined) return undefined;
  if (typeof v === "string") return v.trim();
  if (Array.isArray(v) && v.every((x) => typeof x === "string")) return (v as string[]).join(",").trim();
  return null; // objects etc.
}

export function parseUnitQuery(raw: Record<string, unknown>): ParseResult {
  const errors: QueryError[] = [];
  const bad = (param: string, message: string) => errors.push({ param, message });

  for (const key of Object.keys(raw)) if (!KNOWN.has(key)) bad(key, "Unknown parameter");

  const get = (name: string): string | undefined => {
    const t = text(raw[name]);
    if (t === null) {
      bad(name, "Must be a plain value");
      return undefined;
    }
    return t === "" ? undefined : t;
  };

  const num = (name: string): number | undefined => {
    const t = get(name);
    if (t === undefined) return undefined;
    const n = Number(t);
    if (!Number.isFinite(n) || n < 0) {
      bad(name, "Must be a number >= 0");
      return undefined;
    }
    return n;
  };

  const ints = (name: string, min: number, max: number): number[] | undefined => {
    const t = get(name);
    if (t === undefined) return undefined;
    const out = new Set<number>();
    for (const part of t.split(",").map((s) => s.trim()).filter(Boolean)) {
      const n = /^\d+$/.test(part) ? Number(part) : NaN;
      if (!Number.isInteger(n) || n < min || n > max) {
        bad(name, `"${part}" is not an integer between ${min} and ${max}`);
        continue;
      }
      out.add(n);
    }
    return out.size ? [...out].sort((a, b) => a - b) : undefined;
  };

  const words = (name: string): string[] | undefined => {
    const t = get(name);
    if (t === undefined) return undefined;
    const parts = [...new Set(t.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean))];
    if (parts.length > 50 || parts.some((p) => p.length > 50)) {
      bad(name, "Too many values or value too long");
      return undefined;
    }
    return parts.length ? parts.sort() : undefined;
  };

  const areaMin = num("areaMin");
  const areaMax = num("areaMax");
  const priceMin = num("priceMin");
  const priceMax = num("priceMax");
  if (areaMin !== undefined && areaMax !== undefined && areaMin > areaMax) bad("areaMin", "areaMin cannot be greater than areaMax");
  if (priceMin !== undefined && priceMax !== undefined && priceMin > priceMax) bad("priceMin", "priceMin cannot be greater than priceMax");

  const rooms = ints("rooms", 1, 20);
  const floors = ints("floor", 0, 300);
  const sections = words("section");
  const types = words("type");

  let statuses: UnitStatus[] | undefined;
  const statusWords = words("status");
  if (statusWords) {
    const invalid = statusWords.filter((s) => !STATUSES.includes(s as UnitStatus));
    if (invalid.length) bad("status", `Unknown status "${invalid.join(", ")}". Allowed: ${STATUSES.join(", ")}`);
    else statuses = statusWords as UnitStatus[];
  }

  let sort: UnitQuery["sort"] = { field: "code", dir: "asc" };
  const sortRaw = get("sort");
  if (sortRaw !== undefined) {
    const m = /^([a-zA-Z]+)(?::(asc|desc))?$/.exec(sortRaw);
    const field = m?.[1] as SortField | undefined;
    if (!m || !field || !SORT_FIELDS.includes(field)) bad("sort", `Use <field>[:asc|desc]. Fields: ${SORT_FIELDS.join(", ")}`);
    else sort = { field, dir: (m[2] as "asc" | "desc" | undefined) ?? "asc" };
  }

  let page = 1;
  const pageRaw = get("page");
  if (pageRaw !== undefined) {
    if (!/^\d+$/.test(pageRaw) || Number(pageRaw) < 1) bad("page", "Must be an integer >= 1");
    else page = Number(pageRaw);
  }

  let pageSize = DEFAULT_PAGE_SIZE;
  const sizeRaw = get("pageSize");
  if (sizeRaw !== undefined) {
    const n = /^\d+$/.test(sizeRaw) ? Number(sizeRaw) : NaN;
    if (!(n >= 1 && n <= MAX_PAGE_SIZE)) bad("pageSize", `Must be an integer between 1 and ${MAX_PAGE_SIZE}`);
    else pageSize = n;
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, query: { areaMin, areaMax, priceMin, priceMax, rooms, floors, sections, types, statuses, sort, page, pageSize } };
}
