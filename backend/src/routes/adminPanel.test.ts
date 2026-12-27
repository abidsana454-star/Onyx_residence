import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import ExcelJS from "exceljs";
import { createApp } from "../app.js";
import { adminRouter } from "./admin.js";
import { platformRouter } from "./platform.js";
import { inventoryRouter, memoryUnitsRouter } from "./inventory.js";
import { createMemoryAdminStore } from "../auth/store.js";
import { createMemoryInventory, projectFromDataset, queryUnits, parseUnitQuery, checkStructure } from "../admin/inventory.js";
import { buildDataset } from "../seed/dataset.js";
import { makeApi, dataset } from "../api/testUtil.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";
process.env.WEB_URL = "http://localhost:3000";

/** Week 23 + 24 admin panel APIs, end to end on the memory stores. */
describe("admin panel API (P7)", () => {
  // a bigger demo so the units table is tested with > 1,000 units
  const ds = buildDataset({ buildings: ["A", "B", "C", "D", "E", "F"], floors: 12, unitsPerFloor: 14 });
  let server: Server;
  let base = "";
  let superTok = "";
  const H = (t?: string) => ({ "Content-Type": "application/json", Origin: "http://localhost:3000", ...(t ? { Authorization: `Bearer ${t}` } : {}) });
  const call = (method: string, path: string, body?: unknown, t = superTok) => fetch(base + path, { method, headers: H(t), body: body === undefined ? undefined : JSON.stringify(body) });
  const json = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
  const P = ds.project.id;

  before(async () => {
    const store = await createMemoryAdminStore([{ id: P, slug: ds.project.slug, name: ds.project.name }]);
    const inv = createMemoryInventory({ file: null, seed: (id) => (id === P ? projectFromDataset(ds) : null) });
    server = createApp(makeApi(dataset).api, (a) => {
      a.use("/api", adminRouter(store));
      a.use("/api", platformRouter(store));
      a.use("/api", inventoryRouter(store, inv));
      a.use("/api/units", memoryUnitsRouter(store, inv, P));
    }).listen(0);
    await new Promise((ok) => server.once("listening", ok));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const login = await json(await call("POST", "/api/auth/login", { email: "admin@onyxrenders.com", password: "Onyx@Admin2026" }, ""));
    superTok = login.body.token;
    assert.ok(superTok, "super admin can sign in");
  });
  after(() => server.close());

  /* ───── week 23 ───── */
  test("organisations + invite flow end to end", async () => {
    const created = await json(await call("POST", "/api/admin/organisations", { name: "Bahria Homes", adminEmail: "owner@bahria.pk" }));
    assert.equal(created.status, 201);
    assert.equal(created.body.organisation.slug, "bahria-homes");
    const link: string = created.body.invite.link;
    assert.match(link, /^http:\/\/localhost:3000\/invite\/[A-Za-z0-9_-]{40,}$/);
    const token = link.split("/").pop()!;

    const orgs = await json(await call("GET", "/api/admin/organisations"));
    const bahria = orgs.body.organisations.find((o: { slug: string }) => o.slug === "bahria-homes");
    assert.equal(bahria.pendingInvites, 1);

    // public: look at the invite, then accept it
    const look = await json(await fetch(`${base}/api/invites/${token}`));
    assert.equal(look.body.invite.email, "owner@bahria.pk");
    assert.equal(look.body.invite.organisation, "Bahria Homes");
    assert.equal(look.body.invite.status, "pending");
    const weak = await json(await call("POST", `/api/invites/${token}/accept`, { name: "Owner", password: "short" }, ""));
    assert.equal(weak.status, 422);
    const ok = await json(await call("POST", `/api/invites/${token}/accept`, { name: "Sara Owner", password: "a-long-password-1" }, ""));
    assert.equal(ok.status, 201);
    assert.equal(ok.body.user.role, "CLIENT_ADMIN");
    assert.equal(ok.body.user.organizationName, "Bahria Homes");
    // the link works once
    assert.equal((await call("POST", `/api/invites/${token}/accept`, { name: "Again", password: "a-long-password-1" }, "")).status, 410);

    // the new client admin invites an agent to THEIR company; can't make a super admin
    const ownerTok = ok.body.token;
    assert.equal((await call("POST", "/api/admin/invites", { email: "boss@x.pk", role: "SUPER_ADMIN" }, ownerTok)).status, 403);
    const agent = await json(await call("POST", "/api/admin/invites", { email: "agent@bahria.pk", role: "SALES_AGENT" }, ownerTok));
    assert.equal(agent.status, 201);
    assert.equal(agent.body.invite.organizationId, bahria.id);
    const mine = await json(await call("GET", "/api/admin/invites", undefined, ownerTok));
    assert.deepEqual(mine.body.invites.map((i: { email: string; status: string }) => `${i.email}:${i.status}`).sort(), ["agent@bahria.pk:pending", "owner@bahria.pk:accepted"]);
    // cancel → link stops working
    const cancel = await json(await call("DELETE", `/api/admin/invites/${agent.body.invite.id}`, undefined, ownerTok));
    assert.equal(cancel.body.invite.status, "revoked");
    const agentToken = agent.body.invite.link.split("/").pop();
    assert.equal((await call("POST", `/api/invites/${agentToken}/accept`, { name: "Agent", password: "a-long-password-1" }, "")).status, 410);
    // client admins can't list organisations
    assert.equal((await call("GET", "/api/admin/organisations", undefined, ownerTok)).status, 403);
    // unknown token
    assert.equal((await fetch(`${base}/api/invites/${"x".repeat(43)}`)).status, 404);
  });

  test("project settings: validation, unique link, show-price switch hides prices on the public units", async () => {
    const get = await json(await call("GET", `/api/admin/projects/${P}/settings`));
    assert.equal(get.body.settings.currency, "PKR");
    assert.ok(get.body.options.currencies.includes("USD"));
    const bad = await json(await call("PATCH", `/api/admin/projects/${P}/settings`, { slug: "Bad Link!", contact: { email: "nope" } }));
    assert.equal(bad.status, 422);
    assert.ok(bad.body.error.fields.slug && bad.body.error.fields["contact.email"]);
    const saved = await json(
      await call("PATCH", `/api/admin/projects/${P}/settings`, {
        slug: "onyx-residences", currency: "USD", languages: ["en", "ur"], defaultLanguage: "en", showPrices: false,
        contact: { name: "Sales office", phone: "+92 300 1234567", whatsapp: "+92 300 1234567", email: "Sales@Onyx.pk", address: "Gulberg, Lahore" },
      })
    );
    assert.equal(saved.status, 200);
    assert.equal(saved.body.settings.slug, "onyx-residences");
    assert.equal(saved.body.settings.contact.email, "sales@onyx.pk");
    const pub = await json(await fetch(`${base}/api/units`));
    assert.ok(pub.body.length > 1000 && pub.body.every((u: { price: unknown }) => u.price === null), "prices hidden for buyers");
    // admins still see prices
    const adminRows = await json(await call("GET", `/api/admin/projects/${P}/units?pageSize=25`));
    assert.ok(adminRows.body.items.some((u: { price: number | null }) => typeof u.price === "number"));
    await call("PATCH", `/api/admin/projects/${P}/settings`, { showPrices: true });
    assert.ok((await json(await fetch(`${base}/api/units`))).body.some((u: { price: unknown }) => typeof u.price === "number"));
  });

  test("structure editor: add, rename, reorder; can't drop a floor or section that has units", async () => {
    const { body } = await json(await call("GET", `/api/admin/projects/${P}/structure`));
    const secs = body.sections as { id: string; name: string; floors: { level: number; label: string }[]; unitCount: number }[];
    assert.equal(secs.length, 6);
    assert.equal(secs[0].floors.length, 12);
    // remove section A (has units) → refused with a clear reason
    const drop = await json(await call("PUT", `/api/admin/projects/${P}/structure`, { sections: secs.slice(1) }));
    assert.equal(drop.status, 422);
    assert.match(drop.body.error.message, /Section A still has \d+ units/);
    // remove floor 12 of B (has units) → refused
    const noTop = secs.map((s) => (s.name === "B" ? { ...s, floors: s.floors.filter((f) => f.level !== 12) } : s));
    assert.match((await json(await call("PUT", `/api/admin/projects/${P}/structure`, { sections: noTop }))).body.error.message, /floor 12 still has/);
    // valid: rename F → F1, add ground floor + rooftop to A, add new section G, reverse order
    const next = [
      { name: "G", floors: [{ level: 1, label: "Floor 1" }, { level: 2, label: "Floor 2" }] },
      ...secs.map((s) =>
        s.name === "F" ? { ...s, name: "F1" } : s.name === "A" ? { ...s, floors: [{ level: 0, label: "Ground floor" }, ...s.floors, { level: 13, label: "Rooftop" }] } : s
      ).reverse(),
    ];
    const ok = await json(await call("PUT", `/api/admin/projects/${P}/structure`, { sections: next }));
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.body.sections.map((s: { name: string }) => s.name), ["G", "F1", "E", "D", "C", "B", "A"]);
    assert.equal(ok.body.sections.at(-1).floors.length, 14);
    // duplicate names are refused
    assert.equal((await call("PUT", `/api/admin/projects/${P}/structure`, { sections: [...next, { name: "G", floors: [{ level: 1 }] }] })).status, 422);
  });

  test("unit types: create with plans, edit, delete (units keep existing)", async () => {
    const IMG = "data:image/png;base64,iVBORw0KGgo=";
    const bad = await json(await call("POST", `/api/admin/projects/${P}/unit-types`, { code: "t 9", name: "x", rooms: 99 }));
    assert.equal(bad.status, 422);
    const created = await json(await call("POST", `/api/admin/projects/${P}/unit-types`, { code: "PH", name: "Penthouse", rooms: 5, bathrooms: 4, area: 320, plans: [{ kind: "FLOOR_PLAN", url: IMG }, { kind: "FURNISHED_PLAN", url: "/plans/ph.webp" }] }));
    assert.equal(created.status, 201);
    assert.equal(created.body.type.plans.length, 2);
    assert.equal((await call("POST", `/api/admin/projects/${P}/unit-types`, { code: "PH", name: "Again", rooms: 1 })).status, 409);
    const edited = await json(await call("PATCH", `/api/admin/projects/${P}/unit-types/${created.body.type.id}`, { name: "Sky penthouse", plans: [] }));
    assert.equal(edited.body.type.name, "Sky penthouse");
    assert.equal(edited.body.type.plans.length, 0);
    const list = await json(await call("GET", `/api/admin/projects/${P}/unit-types`));
    const t2 = list.body.types.find((t: { code: string }) => t.code === "T2");
    assert.ok(t2.unitCount > 0);
    assert.equal((await call("DELETE", `/api/admin/projects/${P}/unit-types/${t2.id}`)).status, 204);
    const after = await json(await call("GET", `/api/admin/projects/${P}/units?type=none&pageSize=25`));
    assert.equal(after.body.total, t2.unitCount, "units of a deleted type stay, without a type");
  });

  /* ───── week 24 ───── */
  test("units table: search, filter, sort, pages — fast with 1,000+ units", async () => {
    const t0 = performance.now();
    const all = await json(await call("GET", `/api/admin/projects/${P}/units?pageSize=50`));
    assert.equal(all.body.total, 6 * 12 * 14);
    assert.equal(all.body.items.length, 50);
    assert.equal(all.body.pages, Math.ceil(1008 / 50));
    const sold = await json(await call("GET", `/api/admin/projects/${P}/units?status=sold&sort=price&dir=desc&pageSize=100&page=2`));
    assert.ok(sold.body.items.every((u: { status: string }) => u.status === "sold"));
    const prices = sold.body.items.map((u: { price: number | null }) => u.price).filter((x: number | null) => x !== null);
    assert.deepEqual(prices, [...prices].sort((a: number, b: number) => b - a));
    const search = await json(await call("GET", `/api/admin/projects/${P}/units?q=B.10.0`));
    assert.ok(search.body.total >= 9 && search.body.items.every((u: { code: string }) => u.code.startsWith("B.10.0")));
    assert.ok(performance.now() - t0 < 1500, "three queries on 1,008 units in well under 1.5 s");
    // natural order: A.2.x before A.10.x
    const order = queryUnits(
      [{ code: "A.10.01" }, { code: "A.2.01" }].map((u, i) => ({ ...u, id: String(i), sectionId: "s", section: "A", floor: 1, rooms: 1, area: 1, terrace: 0, price: 1, status: "available" as const, orientation: "N", typeId: null, typeCode: null, updatedAt: "" })),
      parseUnitQuery({})
    );
    assert.deepEqual(order.items.map((u) => u.code), ["A.2.01", "A.10.01"]);
  });

  test("inline editing: validation, bulk status, agents read-only, change visible on the public site", async () => {
    const page = await json(await call("GET", `/api/admin/projects/${P}/units?section=&q=C.3.&pageSize=25`));
    const [a, b, c] = page.body.items;
    const bad = await json(await call("PATCH", `/api/admin/projects/${P}/units`, { changes: [{ id: a.id, price: -1 }, { id: b.id, area: 0 }, { id: c.id, status: "gone" }] }));
    assert.equal(bad.status, 422);
    assert.equal(bad.body.error.errors.length, 3);
    const ok = await json(await call("PATCH", `/api/admin/projects/${P}/units`, { changes: [{ id: a.id, status: "sold", price: 31_500_000, area: 99.5 }, { id: b.id, status: "reserved" }, { id: c.id, status: "reserved" }] }));
    assert.equal(ok.status, 200);
    assert.equal(ok.body.saved, 3);
    const pub = (await json(await fetch(`${base}/api/units`))).body as { id: string; status: string; price: number; area: number }[];
    const pa = pub.find((u) => u.id === a.id)!;
    assert.deepEqual([pa.status, pa.price, pa.area], ["sold", 31_500_000, 99.5]);
    // agents can read the table but not edit
    const store = await json(await call("POST", "/api/admin/users", { name: "Agent Ali", email: "ali@onyx.pk", password: "agent-password-1", role: "SALES_AGENT" }));
    assert.equal(store.status, 201);
    const agentTok = (await json(await call("POST", "/api/auth/login", { email: "ali@onyx.pk", password: "agent-password-1" }, ""))).body.token;
    assert.equal((await call("GET", `/api/admin/projects/${P}/units`, undefined, agentTok)).status, 200);
    assert.equal((await call("PATCH", `/api/admin/projects/${P}/units`, { changes: [{ id: a.id, status: "available" }] }, agentTok)).status, 403);
    // unknown unit id → nothing saved
    assert.equal((await call("PATCH", `/api/admin/projects/${P}/units`, { changes: [{ id: "nope", status: "sold" }] })).status, 404);
  });

  test("Excel: export → edit → import preview → confirm; error report; re-import is idempotent", async () => {
    const exp = await fetch(`${base}/api/admin/projects/${P}/units/export`, { headers: H(superTok) });
    assert.equal(exp.status, 200);
    assert.match(exp.headers.get("content-disposition") ?? "", /onyx-residences-units-\d{4}-\d{2}-\d{2}\.xlsx/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await exp.arrayBuffer());
    const ws = wb.worksheets[0];
    assert.equal(ws.rowCount, 1009);
    const header = (ws.getRow(1).values as string[]).slice(1);
    assert.deepEqual(header, ["code", "building", "floor", "rooms", "area", "status", "orientation", "terrace", "price", "type"]);
    const col = (n: string) => header.indexOf(n) + 1;
    // edit: one price change + one new unit in a NEW section H
    ws.getRow(2).getCell(col("price")).value = 12_345_000;
    ws.getRow(2).getCell(col("status")).value = "reserved";
    ws.addRow(["H.1.01", "H", 1, 2, 80, "available", "S", 5, 20_000_000, ""]);
    const send = async (buf: ArrayBuffer | Buffer, qs: string) => {
      const fd = new FormData();
      fd.append("file", new Blob([new Uint8Array(buf as ArrayBuffer)]), "units.xlsx");
      return json(await fetch(`${base}/api/admin/projects/${P}/units/import?${qs}`, { method: "POST", headers: { Authorization: `Bearer ${superTok}`, Origin: "http://localhost:3000" }, body: fd }));
    };
    const edited = await wb.xlsx.writeBuffer();
    // without createSections the new section is an error
    const refused = await send(edited, "dryRun=1");
    assert.equal(refused.status, 422);
    assert.match(refused.body.errors[0].message, /unknown building "H"/);
    const preview = await send(edited, "dryRun=1&createSections=1");
    assert.equal(preview.status, 200);
    assert.deepEqual([preview.body.inserts, preview.body.updates, preview.body.newSections], [1, 1, ["H"]]);
    assert.equal(preview.body.unchanged, 1007);
    const upd = preview.body.rows.find((r: { action: string }) => r.action === "update");
    assert.deepEqual(Object.keys(upd.changes).sort(), ["price", "status"]);
    // preview saved nothing
    assert.equal((await json(await call("GET", `/api/admin/projects/${P}/units?q=H.1.01`))).body.total, 0);
    const done = await send(edited, "createSections=1");
    assert.deepEqual([done.body.inserted, done.body.updated, done.body.newSections], [1, 1, ["H"]]);
    assert.equal((await json(await call("GET", `/api/admin/projects/${P}/units?q=H.1.01`))).body.total, 1);
    // same file again → nothing to do
    const again = await send(edited, "dryRun=1&createSections=1");
    assert.deepEqual([again.body.inserts, again.body.updates], [0, 0]);
    // broken file → full error list with row numbers
    const broken = new ExcelJS.Workbook();
    const bs = broken.addWorksheet("Units");
    bs.addRow(header);
    bs.addRow(["A.1.01", "A", 1, 2, "80,5", "available", "S", 0, 100, ""]);
    bs.addRow(["Z.1.01", "Z", 1, 2, 80, "maybe", "S", 0, 100, "NOPE"]);
    const errs = await send(await broken.xlsx.writeBuffer(), "dryRun=1");
    assert.equal(errs.status, 422);
    const fields = errs.body.errors.map((e: { row: number; field: string }) => `${e.row}:${e.field}`);
    for (const f of ["2:area", "3:building", "3:status", "3:type"]) assert.ok(fields.includes(f), `${f} reported`);
    // not an Excel file
    assert.equal((await send(Buffer.from("hello"), "dryRun=1")).status, 400);
  });

  test("audit log records who changed what, newest first, scoped to the organisation", async () => {
    const log = await json(await call("GET", "/api/admin/audit?limit=200"));
    const actions = new Set(log.body.entries.map((e: { action: string }) => e.action));
    for (const a of ["auth.login", "org.create", "user.invite", "invite.accept", "invite.revoke", "project.settings", "structure.update", "unittype.create", "unittype.delete", "units.update", "units.import", "units.export", "user.add"]) {
      assert.ok(actions.has(a), `${a} logged`);
    }
    const unitsLine = log.body.entries.find((e: { action: string }) => e.action === "units.update");
    assert.match(unitsLine.summary, /status: available → sold|status: \w+ → sold/);
    assert.equal(unitsLine.actorEmail, "admin@onyxrenders.com");
    const times = log.body.entries.map((e: { createdAt: string }) => new Date(e.createdAt).getTime());
    assert.deepEqual(times, [...times].sort((a: number, b: number) => b - a));
    // filter + search + paging
    const onlyImport = await json(await call("GET", "/api/admin/audit?action=units.import"));
    assert.ok(onlyImport.body.entries.length >= 1 && onlyImport.body.entries.every((e: { action: string }) => e.action === "units.import"));
    const page1 = await json(await call("GET", "/api/admin/audit?limit=3"));
    assert.ok(page1.body.next);
    const page2 = await json(await call("GET", `/api/admin/audit?limit=3&before=${encodeURIComponent(page1.body.next)}`));
    assert.ok(page2.body.entries.every((e: { id: string }) => !page1.body.entries.some((x: { id: string }) => x.id === e.id)));
    // Bahria's admin sees only Bahria's lines
    const bahriaLogin = await json(await call("POST", "/api/auth/login", { email: "owner@bahria.pk", password: "a-long-password-1" }, ""));
    const theirs = await json(await call("GET", "/api/admin/audit?limit=200", undefined, bahriaLogin.body.token));
    assert.ok(theirs.body.entries.length >= 2);
    assert.ok(theirs.body.entries.every((e: { organizationId: string }) => e.organizationId === bahriaLogin.body.user.organizationId));
  });

  test("structure validation is pure and explains every problem", () => {
    const r = checkStructure({ sections: [{ name: "a b", floors: [] }, { name: "B", floors: [{ level: 1 }, { level: 1 }] }] }, []);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.errors.length, 2);
  });
});
