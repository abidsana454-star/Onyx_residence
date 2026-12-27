import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { createApp } from "../app.js";
import { adminRouter } from "./admin.js";
import { platformRouter } from "./platform.js";
import { inventoryRouter } from "./inventory.js";
import { assetsRouter } from "./assets.js";
import { leadsRouter } from "./leads.js";
import { projectExtrasRouter } from "./projectExtras.js";
import { filesRouter } from "./files.js";
import { createMemoryAdminStore, type AdminStore } from "../auth/store.js";
import { createMemoryInventory, projectFromDataset } from "../admin/inventory.js";
import { localDriver } from "../storage/driver.js";
import { buildDataset } from "../seed/dataset.js";
import { makeApi, dataset } from "../api/testUtil.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

/** Roadmap P7 weeks 25–27 APIs on the memory stores: views, masks, safe replace, plans report, leads, branding, content, notifications, publish, preview, duplicate. */
describe("admin panel API (P7 weeks 25–27)", () => {
  const ds = buildDataset();
  const P = ds.project.id;
  const SLUG = ds.project.slug;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p7b-"));
  let store: AdminStore;
  let server: Server;
  let base = "";
  let tok = "";
  const H = (t?: string) => ({ "Content-Type": "application/json", Origin: "http://localhost:3000", ...(t ? { Authorization: `Bearer ${t}` } : {}) });
  const call = async (method: string, p: string, body?: unknown, t: string | null = tok) => {
    const r = await fetch(base + p, { method, headers: H(t ?? undefined), body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, any>, headers: r.headers }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  /** a READY frame file as if it had been uploaded */
  const frame = (name: string, width = 1920, height = 1080) =>
    store.createFile({ id: `fil_${name}`, projectId: P, organizationId: "org_demo", kind: "FRAME", name: `${name}.webp`, contentType: "image/webp", size: 1000, key: `projects/${P}/frame/${name}.webp`, status: "READY", uploadId: null, partSize: 1000, meta: { width, height } });

  before(async () => {
    store = await createMemoryAdminStore([{ id: P, slug: SLUG, name: ds.project.name }], new Map(ds.units.map((u) => [u.id, u.code])));
    const inv = createMemoryInventory({ file: null, seed: (id) => (id === P ? projectFromDataset(ds) : null) });
    const drv = localDriver(dir);
    server = createApp(makeApi(dataset).api, (a) => {
      a.use("/api", filesRouter(store, drv));
      a.use("/api", adminRouter(store));
      a.use("/api", platformRouter(store));
      a.use("/api", inventoryRouter(store, inv));
      a.use("/api", assetsRouter(store, inv, drv));
      a.use("/api", leadsRouter(store));
      a.use("/api", projectExtrasRouter(store, inv));
    }).listen(0);
    await new Promise((ok) => server.once("listening", ok));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    tok = (await call("POST", "/api/auth/login", { email: "admin@onyxrenders.com", password: "Onyx@Admin2026" }, null)).body.token;
    assert.ok(tok);
  });
  after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  /* ───── week 25 ───── */
  test("views manager: create, frames day/night, same-size rule, default, order", async () => {
    const a = await call("POST", `/api/admin/projects/${P}/views`, { label: "Aerial south" });
    assert.equal(a.status, 201);
    assert.equal(a.body.view.key, "aerial-south");
    assert.equal(a.body.view.isDefault, true, "first view is the default");
    const b = await call("POST", `/api/admin/projects/${P}/views`, { label: "Aerial south" });
    assert.equal(b.body.view.key, "aerial-south-2", "keys stay unique");
    for (let i = 0; i < 4; i++) await frame(`d${i}`);
    for (let i = 0; i < 4; i++) await frame(`n${i}`);
    await frame("small", 800, 600);
    const mixed = await call("PATCH", `/api/admin/projects/${P}/views/${a.body.view.id}`, { frames: { day: ["fil_d0", "fil_small"], night: [] } });
    assert.equal(mixed.status, 422);
    assert.equal(mixed.body.error.code, "mixed_sizes");
    const uneven = await call("PATCH", `/api/admin/projects/${P}/views/${a.body.view.id}`, { frames: { day: ["fil_d0", "fil_d1"], night: ["fil_n0"] } });
    assert.equal(uneven.status, 422);
    const ok = await call("PATCH", `/api/admin/projects/${P}/views/${a.body.view.id}`, { frames: { day: ["fil_d0", "fil_d1", "fil_d2", "fil_d3"], night: ["fil_n0", "fil_n1", "fil_n2", "fil_n3"] } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.view.frames.day.length, 4);
    assert.equal((await call("PATCH", `/api/admin/projects/${P}/views/${b.body.view.id}`, { isDefault: true })).body.view.isDefault, true);
    const list = await call("GET", `/api/admin/projects/${P}/views`);
    assert.deepEqual(list.body.views.map((v: { isDefault: boolean }) => v.isDefault), [false, true], "only one default");
    assert.ok(list.body.views[0].frameFiles.day[0].url.includes("&v=1"));
    const order = await call("PUT", `/api/admin/projects/${P}/views/order`, { ids: [b.body.view.id, a.body.view.id] });
    assert.deepEqual(order.body.views.map((v: { label: string; key: string }) => v.key), ["aerial-south-2", "aerial-south"]);
    assert.equal((await call("DELETE", `/api/admin/projects/${P}/views/${b.body.view.id}`)).status, 204);
    const after = await call("GET", `/api/admin/projects/${P}/views`);
    assert.equal(after.body.views.length, 1);
    assert.equal(after.body.views[0].isDefault, true, "default moves to the remaining view");
  });

  test("masks: unit codes checked, saved per frame, public views carry them", async () => {
    const view = (await call("GET", `/api/admin/projects/${P}/views`)).body.views[0];
    const sq = (x: number) => [[x, 10], [x + 5, 10], [x + 5, 20], [x, 20]];
    const bad = await call("PUT", `/api/admin/projects/${P}/views/${view.id}/masks`, { frame: 0, masks: [{ code: "Z.9.99", points: sq(1) }, { code: "A.1.01", points: sq(2) }, { code: "A.1.01", points: sq(3) }, { code: "A.1.02", points: [[1, 1]] }] });
    assert.equal(bad.status, 422);
    assert.equal(bad.body.error.errors.length, 3);
    assert.equal((await call("PUT", `/api/admin/projects/${P}/views/${view.id}/masks`, { frame: 9, masks: [] })).status, 422, "frame out of range");
    const ok = await call("PUT", `/api/admin/projects/${P}/views/${view.id}/masks`, { frame: 0, masks: [{ code: "a.1.01", points: sq(1) }, { code: "A.1.02", points: sq(10) }] });
    assert.equal(ok.body.saved, 2);
    await call("PUT", `/api/admin/projects/${P}/views/${view.id}/masks`, { frame: 2, masks: [{ code: "A.1.03", points: sq(30) }] });
    const f0 = await call("GET", `/api/admin/projects/${P}/views/${view.id}/masks?frame=0`);
    assert.deepEqual(f0.body.masks.map((m: { code: string }) => m.code).sort(), ["A.1.01", "A.1.02"]);
    const pub = await call("GET", `/api/projects/${SLUG}/views`, undefined, null);
    assert.equal(pub.status, 200);
    assert.equal(pub.body.views[0].masks.length, 3);
    assert.equal(pub.body.views[0].frames.day.length, 4);
    assert.ok(!JSON.stringify(pub.body).includes("unitId"), "no internal ids in the public answer");
  });

  test("safe replace keeps masks, refuses a different size, bumps the cache version", async () => {
    const view = (await call("GET", `/api/admin/projects/${P}/views`)).body.views[0];
    await frame("wrong", 1280, 720);
    const refused = await call("POST", `/api/admin/projects/${P}/views/${view.id}/replace`, { slot: "day", index: 0, fileId: "fil_wrong" });
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.code, "size_mismatch");
    assert.equal(await store.getFile("fil_wrong"), null, "the wrong upload is cleaned up");
    await frame("d0v2");
    const ok = await call("POST", `/api/admin/projects/${P}/views/${view.id}/replace`, { slot: "day", index: 0, fileId: "fil_d0v2" });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.view.frames.day[0], "fil_d0v2");
    assert.equal(ok.body.view.version, view.version + 1);
    assert.equal(await store.getFile("fil_d0"), null, "old render removed");
    assert.equal(ok.body.view.maskCounts["0"], 2, "masks of frame 1 still there");
    const cleared = await call("POST", `/api/admin/projects/${P}/cache/clear`);
    assert.equal(cleared.status, 200);
    assert.equal((await call("GET", `/api/admin/projects/${P}/views`)).body.views[0].version, view.version + 2);
  });

  test("plans report: coverage per type, wrong links, missing key plans", async () => {
    const plan = (id: string, title: string, forList: string[], type = "plan", width = 2400) =>
      store.createFile({ id, projectId: P, organizationId: "org_demo", kind: "PLAN", name: `${id}.png`, contentType: "image/png", size: 5000, key: `projects/${P}/plan/${id}.png`, status: "READY", uploadId: null, partSize: 5000, meta: { title, for: forList, order: 0, type, width, height: width } });
    await plan("p1", "T2 plan", ["T2"]);
    await plan("p2", "Odd plan", ["Q9"], "plan", 600);
    await plan("p3", "Key plan A", ["A.1.01"], "key");
    const r = await call("GET", `/api/admin/projects/${P}/plans/report`);
    assert.equal(r.status, 200);
    const msgs = r.body.issues.map((i: { message: string }) => i.message).join("\n");
    assert.match(msgs, /“Odd plan” is linked to Q9/);
    assert.match(msgs, /only 600×600 px/);
    assert.equal(r.body.summary.keyPlans, 1);
    const t2 = r.body.types.find((t: { code: string }) => t.code === "T2");
    assert.ok(t2.plans >= 1);
    assert.ok(r.body.summary.unitsWithPlan > 0);
  });

  /* ───── week 26 ───── */
  test("leads inbox: filters, assign, agent rules, notes, export CSV + Excel", async () => {
    const lead = (name: string, unitId?: string) => call("POST", `/api/projects/${SLUG}/leads`, { name, phone: "0300 1234567", email: `${name.toLowerCase().replace(/\W/g, "")}@x.pk`, message: "Interested", ts: Date.now() - 5000, website: "", unitId }, null);
    const made = [];
    for (const n of ["Ali Khan", "Sara Malik", "=cmd|calc"]) made.push((await lead(n)).body.id);
    assert.ok(made.every(Boolean));
    const agent = await call("POST", "/api/admin/users", { name: "Agent Bilal", email: "bilal@onyx.pk", password: "agent-password-1", role: "SALES_AGENT" });
    const agentTok = (await call("POST", "/api/auth/login", { email: "bilal@onyx.pk", password: "agent-password-1" }, null)).body.token;
    // admin assigns lead 1 to the agent, lead 2 contacted
    const as = await call("PATCH", `/api/admin/leads/${made[0]}`, { assigneeId: agent.body.user.id, status: "CONTACTED" });
    assert.equal(as.body.lead.assigneeName, "Agent Bilal");
    assert.equal(as.body.lead.status, "CONTACTED");
    // agent can't give a lead to someone else, but can take an unassigned one
    assert.equal((await call("PATCH", `/api/admin/leads/${made[1]}`, { assigneeId: "someone" }, agentTok)).status, 403);
    assert.equal((await call("PATCH", `/api/admin/leads/${made[1]}`, { assigneeId: agent.body.user.id }, agentTok)).status, 200);
    assert.equal((await call("PATCH", `/api/admin/leads/${made[2]}`, { status: "maybe" })).status, 422);
    // filters
    const mine = await call("GET", "/api/admin/leads?assignee=me", undefined, agentTok);
    assert.equal(mine.body.total, 2);
    const contacted = await call("GET", "/api/admin/leads?status=contacted");
    assert.equal(contacted.body.total, 1);
    assert.equal(contacted.body.counts.NEW, 2);
    assert.equal((await call("GET", "/api/admin/leads?q=sara")).body.total, 1);
    assert.equal((await call("GET", "/api/admin/leads?assignee=none")).body.total, 1);
    // notes
    assert.equal((await call("POST", `/api/admin/leads/${made[0]}/notes`, { text: "  " })).status, 422);
    await call("POST", `/api/admin/leads/${made[0]}/notes`, { text: "Called — visit on Saturday" }, agentTok);
    const detail = await call("GET", `/api/admin/leads/${made[0]}`);
    assert.equal(detail.body.notes[0].authorName, "Agent Bilal");
    assert.equal(detail.body.lead.noteCount, 1);
    // export
    const csvRes = await fetch(`${base}/api/admin/leads/export?format=csv`, { headers: H(tok) });
    const csvBytes = new Uint8Array(await csvRes.arrayBuffer());
    assert.deepEqual([...csvBytes.slice(0, 3)], [0xef, 0xbb, 0xbf], "UTF-8 BOM for Excel");
    const csv = "\ufeff" + new TextDecoder().decode(csvBytes);
    assert.match(csvRes.headers.get("content-disposition") ?? "", /leads-\d{4}-\d{2}-\d{2}\.csv/);
    assert.ok(csv.startsWith("﻿\"Date\""));
    assert.ok(csv.includes(`"'=cmd|calc"`), "formula-looking cells are neutralised");
    assert.equal(csv.trim().split("\r\n").length, 4);
    const x = await fetch(`${base}/api/admin/leads/export?format=xlsx&status=contacted`, { headers: H(tok) });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await x.arrayBuffer());
    assert.equal(wb.worksheets[0].rowCount, 2);
    assert.equal(wb.worksheets[0].getRow(2).getCell(2).value, "Ali Khan");
    // P11 privacy: delete-on-request — agents may not, admins may; the lead, its notes and its name disappear
    assert.equal((await call("DELETE", `/api/admin/leads/${made[0]}`, undefined, agentTok)).status, 403);
    assert.equal((await call("DELETE", `/api/admin/leads/${made[0]}`)).status, 204);
    assert.equal((await call("GET", `/api/admin/leads/${made[0]}`)).status, 404);
    assert.deepEqual(await store.listLeadNotes(made[0]), []);
    const log = await call("GET", "/api/admin/audit?action=lead.delete");
    assert.ok(JSON.stringify(log.body).includes("deleted on the buyer"), "audit line written");
    assert.ok(!JSON.stringify(log.body).includes("Ali Khan, deleted"), "no personal data in the audit line");
  });

  test("branding, content per language, notifications — validated and saved", async () => {
    const svgBad = "data:image/svg+xml;base64," + Buffer.from('<svg onload="alert(1)"></svg>').toString("base64");
    const bad = await call("PUT", `/api/admin/projects/${P}/branding`, { primaryColor: "red", logoUrl: svgBad, headingFont: "comic" });
    assert.equal(bad.status, 422);
    assert.ok(bad.body.error.fields.primaryColor && bad.body.error.fields.logoUrl && bad.body.error.fields.headingFont);
    const ok = await call("PUT", `/api/admin/projects/${P}/branding`, { primaryColor: "#123456", accentColor: "#abcdef", headingFont: "cormorant", logoUrl: "data:image/png;base64,iVBORw0KGgo=" });
    assert.equal(ok.body.branding.accentColor, "#ABCDEF");
    // content: only switched-on languages
    const wrongLang = await call("PUT", `/api/admin/projects/${P}/content`, { content: { ar: { headline: "x" } } });
    assert.equal(wrongLang.status, 422);
    await call("PATCH", `/api/admin/projects/${P}/settings`, { languages: ["en", "ur"] });
    const html = await call("PUT", `/api/admin/projects/${P}/content`, { content: { en: { headline: "<b>Hi</b>" } } });
    assert.equal(html.status, 422);
    const saved = await call("PUT", `/api/admin/projects/${P}/content`, { content: { en: { headline: "Live above Lahore", disclaimer: "Images are illustrative." }, ur: { headline: "لاہور کے اوپر رہیں" } } });
    assert.equal(saved.body.content.ur.headline, "لاہور کے اوپر رہیں");
    // notifications
    const members = (await call("GET", `/api/admin/projects/${P}/notifications`)).body.members;
    const nbad = await call("PUT", `/api/admin/projects/${P}/notifications`, { emails: "ok@x.pk, nope", whatsapp: "abc" });
    assert.equal(nbad.status, 422);
    assert.ok(nbad.body.error.fields.emails && nbad.body.error.fields.whatsapp);
    const nok = await call("PUT", `/api/admin/projects/${P}/notifications`, { emails: "sales@x.pk; Owner@X.pk", memberIds: [members[0].id], whatsapp: "+92 300 1234567" });
    assert.deepEqual(nok.body.notifications.emails, ["sales@x.pk", "owner@x.pk"]);
    const profile = await call("GET", `/api/projects/${SLUG}/profile`, undefined, null);
    assert.equal(profile.body.project.branding.primaryColor, "#123456");
    assert.match(profile.body.project.whatsapp, /^https:\/\/wa\.me\/923001234567\?text=/);
    assert.equal(profile.body.project.content.en.headline, "Live above Lahore");
  });

  /* ───── week 27 ───── */
  test("draft / published + private preview link", async () => {
    assert.equal((await call("PUT", `/api/admin/projects/${P}/publish`, { published: false })).body.published, false);
    assert.equal((await call("GET", `/api/projects/${SLUG}/profile`, undefined, null)).status, 404, "draft hidden from buyers");
    assert.equal((await call("GET", `/api/projects/${SLUG}/views`, undefined, null)).status, 404);
    assert.equal((await call("POST", `/api/projects/${SLUG}/leads`, { name: "X Y", phone: "0300 1234567", ts: Date.now() - 5000 }, null)).status, 404);
    assert.equal((await call("GET", `/api/projects/${SLUG}/profile`)).status, 200, "members still see the draft");
    const link = await call("POST", `/api/admin/projects/${P}/preview-link`);
    const t1 = link.body.previewToken;
    const prev = await call("GET", `/api/preview/${t1}`, undefined, null);
    assert.equal(prev.status, 200);
    assert.equal(prev.body.project.published, false);
    assert.ok(prev.body.project.units.total > 0);
    assert.ok(!JSON.stringify(prev.body).includes(t1), "token not echoed");
    assert.equal((await call("GET", `/api/projects/${SLUG}/views?preview=${t1}`, undefined, null)).status, 200, "preview link opens the views too");
    const t2 = (await call("POST", `/api/admin/projects/${P}/preview-link`)).body.previewToken;
    assert.equal((await call("GET", `/api/preview/${t1}`, undefined, null)).status, 404, "old link stops working");
    assert.equal((await call("GET", `/api/preview/${t2}`, undefined, null)).status, 200);
    await call("DELETE", `/api/admin/projects/${P}/preview-link`);
    assert.equal((await call("GET", `/api/preview/${t2}`, undefined, null)).status, 404);
    await call("PUT", `/api/admin/projects/${P}/publish`, { published: true });
    assert.equal((await call("GET", `/api/projects/${SLUG}/profile`, undefined, null)).status, 200);
  });

  test("duplicate project: draft copy with structure, types, units reset to available", async () => {
    await call("PATCH", `/api/admin/projects/${P}/units`, { changes: [{ id: ds.units[0].id, status: "sold" }] });
    assert.equal((await call("POST", `/api/admin/projects/${P}/duplicate`, { name: ds.project.name })).status, 409);
    const d = await call("POST", `/api/admin/projects/${P}/duplicate`, { name: "Onyx Residences II", units: "available" });
    assert.equal(d.status, 201);
    assert.equal(d.body.project.published, false);
    const id = d.body.project.id;
    const units = await call("GET", `/api/admin/projects/${id}/units?pageSize=25`);
    assert.equal(units.body.total, ds.units.length);
    assert.equal(units.body.counts.sold, 0);
    assert.equal((await call("GET", `/api/admin/projects/${id}/structure`)).body.sections.length, ds.buildings.length);
    assert.equal((await call("GET", `/api/admin/projects/${id}/unit-types`)).body.types.length, ds.types.length);
    const b = await call("GET", `/api/admin/projects/${id}/branding`);
    assert.equal(b.body.branding.primaryColor, "#123456", "branding copied");
    const s = await call("GET", `/api/admin/projects/${id}/settings`);
    assert.equal(s.body.settings.slug, "onyx-residences-ii");
    // the audit log has the week 25–27 actions
    const log = await call("GET", "/api/admin/audit?limit=200");
    const actions = new Set(log.body.entries.map((e: { action: string }) => e.action));
    for (const a of ["view.create", "view.update", "masks.update", "asset.replace", "cache.clear", "lead.update", "lead.note", "leads.export", "branding.update", "content.update", "notifications.update", "project.unpublish", "project.publish", "preview.link", "project.duplicate"]) assert.ok(actions.has(a), `${a} logged`);
  });
});
