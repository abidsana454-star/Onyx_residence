import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildDataset } from "../seed/dataset.js";
import { dataset, makeApi, SLUG } from "./testUtil.js";
import type { HandlerResult } from "./types.js";

const body = (r: HandlerResult) => r.body as any;
const sec = new Map(dataset.buildings.map((b) => [b.id, b.name]));
const typ = new Map(dataset.types.map((t) => [t.id, t.code]));

/** Independent brute-force oracle (plain loops, no shared code with the API's filter engine). */
function oracle(f: {
  areaMin?: number; areaMax?: number; priceMin?: number; priceMax?: number; rooms?: number[]; floor?: number[];
  section?: string[]; type?: string[]; status?: string[];
}) {
  return dataset.units.filter((u) => {
    if (f.areaMin !== undefined && !(u.area >= f.areaMin)) return false;
    if (f.areaMax !== undefined && !(u.area <= f.areaMax)) return false;
    if (f.priceMin !== undefined && !(u.price !== null && u.price >= f.priceMin)) return false;
    if (f.priceMax !== undefined && !(u.price !== null && u.price <= f.priceMax)) return false;
    if (f.rooms && !f.rooms.includes(u.rooms)) return false;
    if (f.floor && !f.floor.includes(u.floor)) return false;
    if (f.section && !f.section.includes(sec.get(u.buildingId)!)) return false;
    if (f.type && !f.type.includes(typ.get(u.typeId)!)) return false;
    if (f.status && !f.status.includes(u.status.toLowerCase())) return false;
    return true;
  });
}

const toParams = (f: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) ? v.join(",") : String(v)]));

async function allIds(api: ReturnType<typeof makeApi>["api"], params: Record<string, string>) {
  const ids: string[] = [];
  for (let page = 1; ; page++) {
    const r = await api.listUnits(SLUG, { ...params, page: String(page), pageSize: "100" });
    assert.equal(r.status, 200);
    ids.push(...body(r).items.map((i: any) => i.id));
    if (page >= body(r).pagination.totalPages) return ids;
  }
}

describe("GET /projects/:slug", () => {
  test("returns branding, sections, floors, views, types and stats", async () => {
    const { api } = makeApi();
    const r = await api.getProject(SLUG);
    assert.equal(r.status, 200);
    const b = body(r);
    assert.equal(b.slug, "aurelia-residences");
    assert.equal(b.name, "Onyx Residences");
    assert.deepEqual(Object.keys(b.branding).sort(), ["accentColor", "heroImageUrl", "logoUrl", "primaryColor"]);
    assert.deepEqual(b.sections.map((s: any) => s.name), ["A", "B", "C", "D", "E"]);
    assert.equal(b.sections[0].floors, 12);
    assert.deepEqual(b.floors.map((f: any) => f.number), Array.from({ length: 12 }, (_, i) => i + 1));
    assert.deepEqual(b.views.map((v: any) => v.key), ["masterplan", "floor-plans"]);
    assert.deepEqual(b.types.map((t: any) => t.code), ["T1", "T2", "T3", "T4"]);
    assert.ok(typeof r.etag === "string");
  });

  test("numbers add up", async () => {
    const b = body(await makeApi().api.getProject(SLUG));
    const total = dataset.units.length;
    assert.equal(b.stats.unitCount, total);
    assert.equal(b.stats.available + b.stats.reserved + b.stats.sold, total);
    assert.equal(b.stats.available, dataset.units.filter((u) => u.status === "AVAILABLE").length);
    assert.equal(b.sections.reduce((n: number, s: any) => n + s.unitCount, 0), total);
    assert.equal(b.floors.reduce((n: number, f: any) => n + f.unitCount, 0), total);
    assert.equal(b.types.reduce((n: number, t: any) => n + t.unitCount, 0), total);
    assert.equal(b.stats.priceMin, Math.min(...dataset.units.map((u) => u.price!)));
    assert.equal(b.stats.areaMax, Math.max(...dataset.units.map((u) => u.area)));
    const a = b.sections.find((s: any) => s.name === "A");
    const cheapest = Math.min(...dataset.units.filter((u) => u.buildingId === "ar-b-A" && u.status === "AVAILABLE").map((u) => u.price!));
    assert.equal(a.fromPrice, cheapest);
  });

  test("slug is case-insensitive; unknown or malformed slugs are 404", async () => {
    const { api } = makeApi();
    assert.equal((await api.getProject("AURELIA-Residences")).status, 200);
    for (const slug of ["nope", "../etc/passwd", "", "a b", "x".repeat(200)]) {
      const r = await api.getProject(slug);
      assert.equal(r.status, 404, slug);
      assert.equal(body(r).error.code, "not_found");
    }
  });

  test("project with no units still works (nulls, empty lists)", async () => {
    const empty = { ...buildDataset(), units: [] as any[], masks: [] as any[] };
    const b = body(await makeApi(empty).api.getProject(SLUG));
    assert.equal(b.stats.unitCount, 0);
    assert.equal(b.stats.priceMin, null);
    assert.equal(b.stats.areaMin, null);
    assert.deepEqual(b.floors, []);
    assert.equal(b.sections[0].fromPrice, null);
  });
});

describe("GET /projects/:slug/units – filters", () => {
  test("no filters: first page of the default sort", async () => {
    const { api } = makeApi();
    const b = body(await api.listUnits(SLUG, {}));
    assert.equal(b.pagination.total, dataset.units.length);
    assert.equal(b.pagination.pageSize, 24);
    assert.equal(b.pagination.totalPages, Math.ceil(dataset.units.length / 24));
    assert.equal(b.items.length, 24);
    assert.equal(b.items[0].code, "A.1.01");
    assert.equal(b.items[2].code, "A.1.03");
    assert.deepEqual(Object.keys(b.items[0]).sort(),
      ["area", "code", "floor", "id", "orientation", "price", "pricePerM2", "rooms", "section", "status", "terrace", "type"]);
  });

  const single: [string, Record<string, unknown>][] = [
    ["area range", { areaMin: 60, areaMax: 95 }],
    ["areaMin only", { areaMin: 120 }],
    ["areaMax only", { areaMax: 45 }],
    ["rooms", { rooms: [2, 3] }],
    ["floor", { floor: [1, 6, 12] }],
    ["section", { section: ["B"] }],
    ["type", { type: ["T1", "T4"] }],
    ["status", { status: ["reserved"] }],
    ["price range", { priceMin: 500000, priceMax: 800000 }],
    ["priceMin only", { priceMin: 1000000 }],
  ];
  for (const [name, f] of single) {
    test(`single filter: ${name}`, async () => {
      const { api } = makeApi();
      const got = (await allIds(api, toParams(f))).sort();
      const want = oracle(f as any).map((u) => u.id).sort();
      assert.ok(want.length > 0, "fixture should match something");
      assert.deepEqual(got, want);
    });
  }

  test("filter combinations match the oracle (every pair + triples + everything at once)", async () => {
    const { api } = makeApi();
    const combos: Record<string, unknown>[] = [];
    for (let i = 0; i < single.length; i++)
      for (let j = i + 1; j < single.length; j++) {
        const f: any = { ...single[i][1], ...single[j][1] };
        // skip self-contradicting merges (e.g. areaMin 120 + areaMax 95): those are covered as 400s elsewhere
        if (f.areaMin > f.areaMax || f.priceMin > f.priceMax) continue;
        combos.push(f);
      }
    combos.push({ ...single[0][1], ...single[3][1], ...single[5][1] });
    combos.push({ rooms: [2], floor: [3, 4, 5], section: ["A", "C"], status: ["available"], priceMax: 900000 });
    combos.push({ areaMin: 50, areaMax: 120, rooms: [2, 3], floor: [2, 3, 4, 5, 6], section: ["A", "B", "C"], type: ["T2", "T3"], status: ["available", "reserved"], priceMin: 300000, priceMax: 1200000 });

    let nonEmpty = 0;
    for (const f of combos) {
      const got = (await allIds(api, toParams(f))).sort();
      const want = oracle(f as any).map((u) => u.id).sort();
      assert.deepEqual(got, want, JSON.stringify(f));
      if (want.length) nonEmpty++;
    }
    assert.ok(combos.length >= 35, `only ${combos.length} combos`);
    assert.ok(nonEmpty >= 20, `only ${nonEmpty} combos matched anything`);
  });

  test("a combination with no match gives an empty page, not an error", async () => {
    const b = body(await makeApi().api.listUnits(SLUG, { rooms: "1", areaMin: "150" }));
    assert.deepEqual(b.items, []);
    assert.equal(b.pagination.total, 0);
    assert.equal(b.pagination.totalPages, 0);
  });

  test("filter values are case-insensitive (section, type, status)", async () => {
    const { api } = makeApi();
    const a = body(await api.listUnits(SLUG, { section: "b", type: "t2", status: "AVAILABLE" }));
    const b = body(await api.listUnits(SLUG, { section: "B", type: "T2", status: "available" }));
    assert.deepEqual(a, b);
    assert.ok(a.pagination.total > 0);
  });

  test("units without a price never match a price filter", async () => {
    const ds = buildDataset();
    ds.units[0].price = null;
    const { api } = makeApi(ds);
    const b = body(await api.listUnits(SLUG, { priceMin: "0", pageSize: "100", sort: "code" }));
    assert.equal(b.pagination.total, ds.units.length - 1);
    assert.ok(b.items.every((i: any) => i.price !== null));
  });

  test("invalid query -> 400 listing every problem", async () => {
    const r = await makeApi().api.listUnits(SLUG, { areaMin: "x", status: "gone", foo: "1" });
    assert.equal(r.status, 400);
    assert.equal(body(r).error.code, "invalid_query");
    assert.deepEqual(body(r).error.details.map((d: any) => d.param).sort(), ["areaMin", "foo", "status"]);
  });

  test("unknown project -> 404 (even with a valid query)", async () => {
    const r = await makeApi().api.listUnits("nope", { rooms: "2" });
    assert.equal(r.status, 404);
  });
});

describe("GET /projects/:slug/units – sorting and pagination", () => {
  for (const field of ["price", "area", "rooms", "floor", "code"] as const) {
    for (const dir of ["asc", "desc"] as const) {
      test(`sort ${field}:${dir}`, async () => {
        const { api } = makeApi();
        const ids = await allIds(api, { sort: `${field}:${dir}` });
        const byId = new Map(dataset.units.map((u) => [u.id, u]));
        assert.equal(ids.length, dataset.units.length);
        assert.equal(new Set(ids).size, ids.length);
        if (field === "code") return;
        const vals = ids.map((id) => byId.get(id)![field] as number);
        for (let i = 1; i < vals.length; i++) assert.ok(dir === "asc" ? vals[i - 1] <= vals[i] : vals[i - 1] >= vals[i], `${field} ${dir} @${i}`);
      });
    }
  }

  test("natural code order (A.2.01 before A.10.01), desc reverses it", async () => {
    const { api } = makeApi();
    const asc = body(await api.listUnits(SLUG, { sort: "code", section: "A", pageSize: "100" })).items.map((i: any) => i.code);
    assert.ok(asc.indexOf("A.2.01") < asc.indexOf("A.10.01"));
    const desc = body(await api.listUnits(SLUG, { sort: "code:desc", section: "A", pageSize: "100" })).items.map((i: any) => i.code);
    assert.deepEqual(desc, [...asc].reverse());
  });

  test("units without a price are last in both directions", async () => {
    const ds = buildDataset();
    ds.units[5].price = null;
    ds.units[9].price = null;
    const { api } = makeApi(ds);
    for (const dir of ["asc", "desc"]) {
      const ids = await allIds(api, { sort: `price:${dir}` });
      const byId = new Map(ds.units.map((u) => [u.id, u]));
      const tail = ids.slice(-2).map((id) => byId.get(id)!.price);
      assert.deepEqual(tail, [null, null], dir);
    }
  });

  test("ties are broken by code, so paging is stable", async () => {
    const { api } = makeApi();
    const b = body(await api.listUnits(SLUG, { sort: "rooms", pageSize: "100" }));
    const ones = b.items.filter((i: any) => i.rooms === 1).map((i: any) => i.code);
    assert.deepEqual(ones, [...ones].sort(new Intl.Collator("en", { numeric: true }).compare));
  });

  test("pages are disjoint and cover everything; page size respected", async () => {
    const { api } = makeApi();
    const seen = new Set<string>();
    const first = body(await api.listUnits(SLUG, { pageSize: "50" }));
    assert.equal(first.pagination.totalPages, Math.ceil(dataset.units.length / 50));
    for (let p = 1; p <= first.pagination.totalPages; p++) {
      const b = body(await api.listUnits(SLUG, { pageSize: "50", page: String(p) }));
      assert.ok(b.items.length <= 50);
      for (const i of b.items) { assert.ok(!seen.has(i.id)); seen.add(i.id); }
    }
    assert.equal(seen.size, dataset.units.length);
  });

  test("page past the end -> empty items, totals still correct", async () => {
    const b = body(await makeApi().api.listUnits(SLUG, { page: "999" }));
    assert.deepEqual(b.items, []);
    assert.equal(b.pagination.total, dataset.units.length);
    assert.equal(b.pagination.page, 999);
  });
});

describe("GET /projects/:slug/units/:id", () => {
  test("returns type, plans, section, floor and masks per view", async () => {
    const { api } = makeApi();
    const r = await api.getUnit(SLUG, "ar-u-C-7-03");
    assert.equal(r.status, 200);
    const u = body(r);
    const src = dataset.units.find((x) => x.id === "ar-u-C-7-03")!;
    assert.equal(u.code, "C.7.03");
    assert.equal(u.floor, 7);
    assert.deepEqual(u.section, { id: "ar-b-C", name: "C", floors: 12 });
    assert.equal(u.type.code, `T${src.rooms}`);
    assert.equal(u.area, src.area);
    assert.equal(u.status, src.status.toLowerCase());
    assert.equal(u.pricePerM2, Math.round(src.price! / src.area));
    assert.deepEqual(u.plans.map((p: any) => p.kind), ["floor_plan", "furnished_plan"]);
    assert.ok(u.plans.every((p: any) => p.url.startsWith("/assets/plans/")));
    assert.deepEqual(Object.keys(u.masks).sort(), ["floor-plans", "masterplan"]);
    for (const polys of Object.values<any>(u.masks)) {
      assert.equal(polys.length, 1);
      assert.ok(polys[0].length >= 3);
      for (const [x, y] of polys[0]) assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100);
    }
  });

  test("a unit with several polygons in one view keeps them all", async () => {
    const ds = buildDataset();
    const extra = { ...ds.masks[0], id: "extra", points: [[1, 1], [2, 1], [2, 2]] as [number, number][] };
    ds.masks.push(extra);
    const u = body(await makeApi(ds).api.getUnit(SLUG, ds.masks[0].unitId));
    const view = ds.views.find((v) => v.id === ds.masks[0].viewId)!.key;
    assert.equal(u.masks[view].length, 2);
  });

  test("unit without a type / plans / masks / price", async () => {
    const ds = buildDataset();
    const target = ds.units[0];
    (target as any).typeId = null;
    target.price = null;
    ds.masks = ds.masks.filter((m) => m.unitId !== target.id);
    const u = body(await makeApi(ds).api.getUnit(SLUG, target.id));
    assert.equal(u.type, null);
    assert.deepEqual(u.plans, []);
    assert.deepEqual(u.masks, {});
    assert.equal(u.price, null);
    assert.equal(u.pricePerM2, null);
  });

  test("404 for unknown id, malformed id, unknown project", async () => {
    const { api } = makeApi();
    assert.equal((await api.getUnit(SLUG, "nope")).status, 404);
    assert.equal((await api.getUnit(SLUG, "a/b")).status, 404);
    assert.equal((await api.getUnit(SLUG, "")).status, 404);
    assert.equal((await api.getUnit("other", "ar-u-A-1-01")).status, 404);
    assert.equal((await api.getUnit("../x", "ar-u-A-1-01")).status, 404);
  });
});

describe("caching", () => {
  test("repeat requests hit the cache (one repository call)", async () => {
    const { api, calls } = makeApi();
    for (let i = 0; i < 5; i++) await api.getProject(SLUG);
    for (let i = 0; i < 5; i++) await api.listUnits(SLUG, { rooms: "2" });
    for (let i = 0; i < 5; i++) await api.listUnits(SLUG, { rooms: "3" });
    assert.equal(calls.snapshot, 1); // snapshot is shared by project + all list queries
    for (let i = 0; i < 5; i++) await api.getUnit(SLUG, "ar-u-A-1-01");
    assert.equal(calls.detail, 1);
  });

  test("equivalent queries share one cache entry (param order, case, duplicates)", async () => {
    const { api, cache } = makeApi();
    await api.listUnits(SLUG, { rooms: "3,2", section: "B" });
    const size = cache.size;
    await api.listUnits(SLUG, { section: "b", rooms: "2,3,3" });
    assert.equal(cache.size, size);
  });

  test("invalidateProject makes the next request reload (admin change shows up at once)", async () => {
    const ds = buildDataset();
    const { api, calls } = makeApi(ds);
    const before = body(await api.listUnits(SLUG, { status: "available" })).pagination.total;
    await api.getUnit(SLUG, ds.units[0].id);

    // admin marks a unit as sold
    const u = ds.units.find((x) => x.status === "AVAILABLE")!;
    u.status = "SOLD";
    // repository snapshot objects are built from ds at creation; rebuild the api to emulate a fresh DB read
    const fresh = makeApi(ds);
    assert.equal(body(await fresh.api.listUnits(SLUG, { status: "available" })).pagination.total, before - 1);

    // and on the original api: still cached until invalidated
    assert.equal(calls.snapshot, 1);
    api.invalidateProject(SLUG);
    await api.getProject(SLUG);
    assert.equal(calls.snapshot, 2);
    await api.getUnit(SLUG, ds.units[0].id);
    assert.equal(calls.detail, 2);
  });

  test("invalidation is per project and slug-case-insensitive", async () => {
    const { api, calls } = makeApi();
    await api.getProject(SLUG);
    api.invalidateProject("Some-Other-Project");
    await api.getProject(SLUG);
    assert.equal(calls.snapshot, 1);
    api.invalidateProject("AURELIA-RESIDENCES");
    await api.getProject(SLUG);
    assert.equal(calls.snapshot, 2);
  });

  test("entries expire after the ttl", async () => {
    let t = 0;
    const { api, calls } = makeApi(dataset, { now: () => t, ttlMs: 1000 });
    await api.getProject(SLUG);
    t = 999;
    await api.getProject(SLUG);
    assert.equal(calls.snapshot, 1);
    t = 1001;
    await api.getProject(SLUG);
    assert.equal(calls.snapshot, 2);
  });

  test("'not found' is cached briefly, then retried", async () => {
    let t = 0;
    const { api, calls } = makeApi(dataset, { now: () => t, notFoundTtlMs: 100 });
    await api.getProject("ghost");
    await api.getProject("ghost");
    assert.equal(calls.snapshot, 1);
    t = 101;
    await api.getProject("ghost");
    assert.equal(calls.snapshot, 2);
  });

  test("validation errors are never cached", async () => {
    const { api, cache } = makeApi();
    await api.listUnits(SLUG, { rooms: "x" });
    assert.equal(cache.size, 0);
  });
});

describe("performance (in memory, 4800 units)", () => {
  test("every uncached list query answers in well under 200 ms", async () => {
    const big = buildDataset({ buildings: Array.from({ length: 50 }, (_, i) => `B${i + 1}`) });
    assert.equal(big.units.length, 4800);
    const { api } = makeApi(big);
    await api.getProject(SLUG); // warm snapshot like a running server
    const queries = [
      {}, { rooms: "2" }, { sort: "price:desc" }, { areaMin: "50", areaMax: "100", sort: "area" },
      { status: "available", rooms: "2,3", floor: "1,2,3,4", sort: "price" }, { section: "B7,B9", page: "3" },
    ];
    let worst = 0;
    for (const q of queries) {
      const t0 = performance.now();
      assert.equal((await api.listUnits(SLUG, q)).status, 200);
      worst = Math.max(worst, performance.now() - t0);
    }
    assert.ok(worst < 200, `slowest query took ${worst.toFixed(1)} ms`);
  });
});
