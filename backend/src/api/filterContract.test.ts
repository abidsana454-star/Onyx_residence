/**
 * Contract test (roadmap day 80 — "filters call the API correctly").
 * The website filters the unit list with web/src/lib/unitFilters.ts and writes the same params into the URL.
 * Here every filter combination is run through BOTH the website code and the API (parseUnitQuery + queryUnits)
 * on the 480-unit seed: the API must accept the website's params and return exactly the same units, same order.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDataset } from "../seed/dataset.js";
import { parseUnitQuery } from "./query.js";
import { queryUnits } from "./filter.js";
import { createMemoryRepository } from "./memoryRepository.js";

// Imported at run time (it lives in the web app, outside this package's tsconfig rootDir).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Web = any;
const web: Web = await import(new URL("../../../web/src/lib/unitFilters.ts", import.meta.url).href);

const ds = buildDataset();
const snapshot = (await createMemoryRepository(ds).getProjectSnapshot(ds.project.slug))!;
const section = new Map(ds.buildings.map((b) => [b.id, b.name]));
const typeCode = new Map(ds.types.map((t) => [t.id, t.code]));
// the seed's units in the website's shape
const webUnits = ds.units.map((u) => ({
  id: u.id,
  code: u.code,
  building: section.get(u.buildingId)!,
  floor: u.floor,
  rooms: u.rooms,
  area: u.area,
  price: u.price,
  status: String(u.status).toLowerCase(),
  type: u.typeId ? typeCode.get(u.typeId) ?? null : null,
}));

/** Website: filters → URL params. API: those params → units. */
function apiCodes(params: URLSearchParams): string[] {
  const raw: Record<string, string> = Object.fromEntries(params);
  const parsed = parseUnitQuery({ ...raw, pageSize: "100" });
  assert.ok(parsed.ok, `API rejected the website's params ${params}: ${JSON.stringify(!parsed.ok && parsed.errors)}`);
  if (!parsed.ok) return [];
  const out: string[] = [];
  for (let page = 1; ; page++) {
    const { items, total } = queryUnits(snapshot, { ...parsed.query, page });
    out.push(...items.map((i) => i.code));
    if (out.length >= total || items.length === 0) break;
  }
  return out;
}

const F = (patch: Record<string, unknown>) => ({ ...web.EMPTY_FILTERS, ...patch });
const CASES: [string, Record<string, unknown>][] = [
  ["no filters", {}],
  ["status", { status: ["available"] }],
  ["two statuses", { status: ["reserved", "sold"] }],
  ["rooms", { rooms: [2, 3] }],
  ["floor", { floor: [1, 7, 12] }],
  ["section", { section: ["A", "C"] }],
  ["type", { type: ["T2"] }],
  ["area range", { areaMin: 60, areaMax: 90 }],
  ["price range (no-price units excluded)", { priceMin: 500000, priceMax: 800000 }],
  ["price min only", { priceMin: 900000 }],
  ["sort price asc (no price last)", { sort: { field: "price", dir: "asc" } }],
  ["sort price desc", { sort: { field: "price", dir: "desc" } }],
  ["sort area desc", { sort: { field: "area", dir: "desc" } }],
  ["sort floor", { sort: { field: "floor", dir: "asc" } }],
  ["everything at once", { status: ["available", "reserved"], rooms: [3], section: ["B", "D", "E"], type: ["T3"], areaMin: 70, sort: { field: "price", dir: "desc" } }],
  ["nothing matches", { areaMin: 5000 }],
];

for (const [name, patch] of CASES) {
  test(`website filters = API results: ${name}`, () => {
    const f = F(patch);
    const params = web.filtersToParams(f, { forApi: true });
    const fromWeb = web.applyFilters(webUnits, f).map((u: { code: string }) => u.code);
    assert.deepEqual(fromWeb, apiCodes(params));
  });
}

test("URL round-trip: parse(toParams(filters)) gives the same filters", () => {
  for (const [, patch] of CASES) {
    const f = F({ ...patch, q: "a.1" });
    assert.deepEqual(web.parseFilters(web.filtersToParams(f)), f);
  }
});

test("old links (before day 81) still work and broken values are ignored", () => {
  const f = web.parseFilters(new URLSearchParams("status=available&amin=1076&pmin=10000000&rooms=2,x,3&sort=nope&floor=-1"));
  assert.deepEqual(f.status, ["available"]);
  assert.equal(f.areaMin, 100);
  assert.equal(f.priceMin, 10000000);
  assert.deepEqual(f.rooms, [2, 3]);
  assert.equal(f.sort, null);
  assert.deepEqual(f.floor, []);
});

test("active filter count", () => {
  assert.equal(web.activeFilterCount(web.EMPTY_FILTERS), 0);
  assert.equal(web.activeFilterCount(F({ q: "a", rooms: [2], areaMin: 50, areaMax: 90, sort: { field: "price", dir: "asc" } })), 3);
});
