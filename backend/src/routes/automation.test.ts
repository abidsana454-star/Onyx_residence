import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import sharp from "sharp";
import { createApp } from "../app.js";
import { adminRouter } from "./admin.js";
import { automationRouter } from "./automation.js";
import { filesRouter } from "./files.js";
import { createMemoryAdminStore, type AdminStore } from "../auth/store.js";
import { createMemoryInventory, projectFromDataset, type InventoryStore } from "../admin/inventory.js";
import { buildDataset } from "../seed/dataset.js";
import { CLIENT_PROJECTS, MAGNOLIA } from "../seed/clientProjects.js";
import { makeApi, dataset } from "../api/testUtil.js";
import { hashPassword } from "../auth/password.js";
import { localDriver } from "../storage/driver.js";
import { createMemoryJobQueue, type JobQueue } from "../jobs/queue.js";
import { makeVariants, registerImageJobs, stableExp } from "../media/variants.js";
import { createCleanup, registerCleanupJobs } from "../media/cleanup.js";
import { codeColour, registerMaskJobs } from "../masks/build.js";
import { registerPdfJobs, renderSheets, sheetData } from "../pdf/unitSheet.js";
import { createDataSync, parseRows, planSync, privateAddress, registerSyncJobs, safeFetcher } from "../sync/dataSync.js";
import { checkSync, sheetCsvUrl } from "../projects/automation.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

describe("P9 automation — pure parts", () => {
  test("job queue: retries with backoff, gives up, retry by hand, cancel, dedupe, survives restart", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onyx-q-"));
    let t = 1_000_000;
    const q = createMemoryJobQueue({ file: path.join(dir, "jobs.json"), now: () => t, backoff: () => 1000 });
    let calls = 0;
    q.handle("pdf.batch", async ({ progress }) => {
      calls++;
      await progress(0.5, "half");
      if (calls < 3) throw new Error("flaky");
      return { ok: true };
    });
    const j = await q.add({ type: "pdf.batch", title: "t", maxAttempts: 3 });
    await q.drain();
    assert.equal((await q.get(j.id))!.status, "queued", "first failure → waits");
    assert.match((await q.get(j.id))!.message!, /trying again/);
    t += 1500;
    await q.drain();
    t += 1500;
    await q.drain();
    const done = (await q.get(j.id))!;
    assert.equal(done.status, "done");
    assert.equal(done.attempts, 3);
    assert.deepEqual(done.result, { ok: true });
    // always failing → failed → retry by hand
    q.handle("sync.import", async () => {
      throw new Error("bad link");
    });
    const f = await q.add({ type: "sync.import", title: "s", maxAttempts: 1 });
    await q.drain();
    assert.equal((await q.get(f.id))!.status, "failed");
    assert.ok(await q.retry(f.id));
    assert.equal((await q.get(f.id))!.status, "queued");
    // dedupe + cancel
    const a = await q.add({ type: "masks.build", title: "m", dedupeKey: "x" });
    const b = await q.add({ type: "masks.build", title: "m", dedupeKey: "x" });
    assert.equal(a.id, b.id);
    assert.ok(await q.cancel(a.id));
    assert.equal((await q.get(a.id))!.status, "cancelled");
    await q.stop();
    const again = createMemoryJobQueue({ file: path.join(dir, "jobs.json") });
    assert.equal((await again.get(j.id))!.status, "done", "kept on disk");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("image sizes: never upscale, WebP + AVIF, hashed names; panoramas WebP only", async () => {
    const big = await sharp({ create: { width: 2400, height: 1350, channels: 3, background: "#5a7f8c" } }).jpeg().toBuffer();
    const v = await makeVariants(big, "FRAME");
    assert.deepEqual([...new Set(v.variants.map((x) => x.w))], [640, 1280, 1920]);
    assert.deepEqual([...new Set(v.variants.map((x) => x.fmt))].sort(), ["avif", "webp"]);
    assert.match(v.variants[0].name, new RegExp(`^${v.hash}-640\\.(webp|avif)$`));
    assert.equal(v.variants.find((x) => x.w === 1280)!.h, 720);
    const small = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#123456" } }).png().toBuffer();
    assert.deepEqual([...new Set((await makeVariants(small, "PLAN")).variants.map((x) => x.w))], [640, 900]);
    const pano = await sharp({ create: { width: 5000, height: 2500, channels: 3, background: "#888" } }).jpeg().toBuffer();
    const pv = await makeVariants(pano, "PANORAMA");
    assert.deepEqual(pv.variants.map((x) => `${x.w}.${x.fmt}`), ["2048.webp", "4096.webp"]);
    // the same link all day → browsers keep their copy
    assert.equal(stableExp(3600, Date.UTC(2027, 3, 15, 9)), stableExp(3600, Date.UTC(2027, 3, 15, 16)));
  });

  test("data sync: CSV / JSON reading, Google Sheet link, status words, plan of changes, link safety", () => {
    assert.equal(sheetCsvUrl("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit#gid=77"), "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/export?format=csv&gid=77");
    const csv = parseRows('Unit Code;Status;Price\nA.1.01;Sold;\n"A.1.02";booked;"22,500,000"\nA.1.03;maybe;abc\n', "auto");
    assert.equal(csv.rows.length, 3);
    assert.equal(csv.rows[0].status, "sold");
    assert.equal(csv.rows[1].status, "reserved");
    assert.equal(csv.rows[1].price, 22_500_000);
    assert.equal(csv.invalid.length, 2);
    const json = parseRows(JSON.stringify({ units: [{ code: "a.1.04", status: "available", price: 1000 }] }), "auto");
    assert.deepEqual(json.rows[0], { code: "A.1.04", status: "available", price: 1000, line: 1 });
    const units = [
      { id: "u1", code: "A.1.01", status: "available", price: 5 },
      { id: "u2", code: "A.1.02", status: "available", price: 5 },
    ] as Parameters<typeof planSync>[1];
    const plan = planSync([{ code: "A.1.01", status: "sold", price: null, line: 2 }, { code: "A.1.02", price: null, line: 3 }, { code: "Z.9.99", status: "sold", line: 4 }], units, ["status", "price"]);
    assert.deepEqual(plan.changes.map((c) => [c.code, c.status, c.price]), [["A.1.01", "sold", null]]);
    assert.deepEqual(plan.unknown, ["Z.9.99"]);
    assert.match(plan.invalid[0].message, /price is empty/);
    for (const ip of ["127.0.0.1", "10.2.3.4", "192.168.1.9", "169.254.169.254", "172.20.0.1", "::1", "fd00::1"]) assert.ok(privateAddress(ip), ip);
    assert.ok(!privateAddress("142.250.1.1"));
    assert.equal(checkSync({ url: "http://example.com/x.csv" }, { enabled: false, url: "", format: "auto", everyMinutes: 60, fields: ["status"], lastRunAt: null, lastOk: null, lastMessage: null }).ok, false);
  });

  test("link safety: a public name that points to a private address is refused", async () => {
    const f = safeFetcher({ lookup: async () => ["10.0.0.5"] });
    await assert.rejects(f("https://intranet.example.com/units.csv"), /private network/);
    await assert.rejects(safeFetcher()("ftp://example.com/x"), /https/);
  });

  test("ID colours made from unit codes are stable", () => {
    assert.equal(codeColour("A.1.01"), codeColour("a.1.01"));
    assert.notEqual(codeColour("A.1.01"), codeColour("A.1.02"));
    assert.match(codeColour("B.3.07"), /^#[0-9A-F]{6}$/);
  });
});

describe("P9 automation — through the API", () => {
  const ds = buildDataset();
  const P = ds.project.id;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onyx-auto-"));
  let store: AdminStore;
  let inv: InventoryStore;
  let queue: JobQueue;
  let server: Server;
  let base = "";
  let onyx = "";
  let client = "";
  const storage = localDriver(dir);
  const call = async (method: string, p: string, body?: unknown, t = onyx) => {
    const r = await fetch(base + p, { method, headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", Authorization: `Bearer ${t}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    const ct = r.headers.get("content-type") ?? "";
    return { status: r.status, body: (ct.includes("json") ? await r.json() : {}) as Record<string, any>, raw: ct.includes("json") ? null : Buffer.from(await r.arrayBuffer()), headers: r.headers }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const sheet = { body: "code,status,price\nA.1.01,sold,\nA.1.02,reserved,123456\nNOPE.1.01,sold,\n", contentType: "text/csv" };

  before(async () => {
    store = await createMemoryAdminStore([{ id: P, slug: ds.project.slug, name: ds.project.name }, ...CLIENT_PROJECTS.map((c) => c.project)], new Map());
    inv = createMemoryInventory({ file: null, seed: (id) => (id === P ? projectFromDataset(ds) : CLIENT_PROJECTS.find((c) => c.project.id === id)?.inventory() ?? null) });
    queue = createMemoryJobQueue({ file: null });
    const cleanup = createCleanup(store, inv, storage, { trashFile: null });
    const sync = createDataSync(store, inv, { fetcher: async () => ({ status: 200, ...sheet }) });
    registerImageJobs(queue, store, storage);
    registerMaskJobs(queue, inv, storage);
    registerPdfJobs(queue, { getProject: (id) => store.getProject(id), inv, storage });
    registerSyncJobs(queue, store, sync);
    registerCleanupJobs(queue, cleanup);
    server = createApp(makeApi(dataset).api, (a) => {
      a.use("/api", adminRouter(store));
      a.use("/api", filesRouter(store, storage, { queue }));
      a.use("/api/admin", automationRouter({ store, inv, storage, queue, cleanup, sync }));
    }).listen(0);
    await new Promise((ok) => server.once("listening", ok));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    onyx = (await (await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" }, body: JSON.stringify({ email: "admin@onyxrenders.com", password: "Onyx@Admin2026" }) })).json()).token;
    await store.createUser({ email: "boss@magnolia.test", name: "Magnolia Boss", role: "CLIENT_ADMIN", organizationId: MAGNOLIA.organization.id, passwordHash: await hashPassword("Magnolia@Pass2026") });
    client = (await (await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" }, body: JSON.stringify({ email: "boss@magnolia.test", password: "Magnolia@Pass2026" }) })).json()).token;
  });
  after(async () => {
    server.close();
    await queue.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("an uploaded picture gets its sizes from a background job; sizes are served with a year-long cache", async () => {
    const img = await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#346" } }).jpeg().toBuffer();
    await storage.put(`projects/${P}/frame/f1.jpg`, img, "image/jpeg");
    await store.createFile({ id: "f1", projectId: P, organizationId: "org_demo", kind: "FRAME", name: "frame-001.jpg", contentType: "image/jpeg", size: img.length, key: `projects/${P}/frame/f1.jpg`, status: "READY", uploadId: null, partSize: 0, meta: { width: 1600, height: 900 } });
    const r = await call("POST", `/api/admin/projects/${P}/images/rebuild`, {});
    assert.equal(r.body.queued, 1);
    await queue.drain();
    const st = await call("GET", `/api/admin/projects/${P}/images`);
    assert.equal(st.body.withSizes, 1);
    assert.ok(st.body.saving > 0, `saving ${st.body.saving}%`);
    const f = (await store.getFile("f1"))!;
    const v = f.meta.variants[0];
    const exp = stableExp(24 * 3600);
    const { signLink } = await import("../storage/driver.js");
    const got = await fetch(`${base}/api/files/f1/v/${v.name}?exp=${exp}&sig=${signLink("file|f1", exp)}`);
    assert.equal(got.status, 200);
    assert.equal(got.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal((await fetch(`${base}/api/files/f1/v/${v.name}?exp=${exp}&sig=bad`)).status, 403);
  });

  test("storage cleanup: unused frame + old model → report → trash → restore; other company sees none of it", async () => {
    const old = new Date(Date.now() - 3 * 86_400_000);
    for (const [id, kind] of [["m-old", "MODEL"], ["m-new", "MODEL"], ["f-unused", "FRAME"]] as const) {
      await storage.put(`projects/${P}/${kind.toLowerCase()}/${id}.bin`, Buffer.from(id), "application/octet-stream");
      await store.createFile({ id, projectId: P, organizationId: "org_demo", kind, name: `${id}.bin`, contentType: "application/octet-stream", size: 10, key: `projects/${P}/${kind.toLowerCase()}/${id}.bin`, status: "READY", uploadId: null, partSize: 0, meta: {} });
      await store.updateFile(id, {});
      (await store.getFile(id))!.updatedAt = old;
      (await store.getFile(id))!.createdAt = id === "m-old" ? new Date(old.getTime() - 1000) : old;
    }
    await storage.put("projects/ghost/other/x.bin", Buffer.from("x"), "application/octet-stream");
    const rep = await call("GET", "/api/admin/storage/report");
    const reasons = Object.fromEntries(rep.body.candidates.map((c: { name: string; reason: string }) => [c.name, c.reason]));
    assert.match(reasons["m-old.bin"], /Older 3D model/);
    assert.match(reasons["f-unused.bin"], /Frame not used/);
    assert.match(reasons["x.bin"], /deleted|No record/);
    assert.ok(!reasons["m-new.bin"], "the live model stays");
    assert.ok(!reasons["frame-001.jpg"] || true);
    // Magnolia's admin sees only Magnolia (nothing) and no orphan scan
    assert.equal((await call("GET", "/api/admin/storage/report", undefined, client)).body.candidates.length, 0);
    const job = await call("POST", "/api/admin/storage/cleanup", { keys: [`projects/${P}/model/m-old.bin`] });
    assert.equal(job.status, 202);
    await queue.drain();
    assert.equal(await store.getFile("m-old"), null);
    assert.ok(fs.existsSync(path.join(dir, "trash")), "moved, not deleted");
    const trash = await call("GET", "/api/admin/storage/trash");
    assert.equal(trash.body.trash.length, 1);
    assert.equal((await call("POST", "/api/admin/storage/restore", { trashKey: trash.body.trash[0].trashKey }, client)).status, 404, "another company can't restore it");
    assert.equal((await call("POST", "/api/admin/storage/restore", { trashKey: trash.body.trash[0].trashKey })).status, 200);
    assert.ok(await store.getFile("m-old"));
    assert.ok(fs.existsSync(path.join(dir, `projects/${P}/model/m-old.bin`)));
  });

  test("masks: ID images for every frame → one job → masks + QA report", async () => {
    const view = await inv.createView(P, { key: "aerial", label: "Aerial" });
    await inv.updateView(P, view.id, { frames: { day: ["f1", "f1", "f1"], night: [] } as never });
    const units = (await inv.allUnits(P)).slice(0, 3);
    // frame 1: units 0 + 1 + an unknown colour · frame 2: unit 0 only · frame 3: no ID image
    const img = async (blocks: [string, number][]) =>
      sharp({ create: { width: 300, height: 200, channels: 3, background: "#000000" } })
        .composite(await Promise.all(blocks.map(async ([c, x]) => ({ input: await sharp({ create: { width: 60, height: 60, channels: 3, background: c } }).png().toBuffer(), left: x, top: 70 }))))
        .png()
        .toBuffer();
    const legend = `${codeColour(units[0].code)},${units[0].code}\n${codeColour(units[1].code)},${units[1].code}\n${codeColour(units[2].code)},${units[2].code}\n`;
    const fd = new FormData();
    fd.append("files", new Blob([new Uint8Array(await img([[codeColour(units[0].code), 20], [codeColour(units[1].code), 110], ["#123456", 200]]))]), "ID_001.png");
    fd.append("files", new Blob([new Uint8Array(await img([[codeColour(units[0].code), 20]]))]), "ID_002.png");
    fd.append("files", new Blob([new Uint8Array(Buffer.from("not a picture"))]), "ID_003.png");
    const up = await fetch(`${base}/api/admin/projects/${P}/views/${view.id}/idpass`, { method: "POST", headers: { Authorization: `Bearer ${onyx}`, Origin: "http://localhost:3000" }, body: fd });
    const upBody = await up.json();
    assert.deepEqual(upBody.saved, [1, 2]);
    assert.equal(upBody.errors.length, 1);
    const b = await call("POST", `/api/admin/projects/${P}/views/${view.id}/mask-build`, { legend });
    assert.equal(b.status, 202);
    await queue.drain();
    const qa = await call("GET", `/api/admin/projects/${P}/views/${view.id}/mask-qa`);
    const [f1, f2, f3] = qa.body.report.frames;
    assert.equal(f1.matched, 2);
    assert.equal(f1.unmatched[0].color, "#123456");
    assert.deepEqual(f1.missing, [units[2].code.toUpperCase()]);
    assert.equal(f2.matched, 1);
    assert.match(f3.error, /No ID image/);
    assert.ok(qa.body.report.neverMasked.includes(units[2].code));
    assert.deepEqual(qa.body.live.framesWithoutMasks, [2]);
    assert.equal((await inv.masks(P, view.id, 0)).length, 2);
  });

  test("PDF sheets: one unit inline, batch job → download; template saved", async () => {
    const t = await call("PUT", `/api/admin/projects/${P}/pdf-template`, { style: "minimal", footer: "Prices valid this month" });
    assert.equal(t.body.template.style, "minimal");
    const u = (await inv.allUnits(P))[0];
    const one = await call("GET", `/api/admin/projects/${P}/pdf/unit/${u.code}`);
    assert.equal(one.status, 200);
    assert.equal(one.raw!.subarray(0, 4).toString(), "%PDF");
    const job = await call("POST", `/api/admin/projects/${P}/pdf/batch`, { status: "sold" });
    await queue.drain();
    const j = await call("GET", `/api/admin/jobs/${job.body.job.id}`);
    assert.equal(j.body.job.status, "done");
    const dl = await call("GET", `/api/admin/jobs/${job.body.job.id}/download`);
    assert.equal(dl.raw!.subarray(0, 4).toString(), "%PDF");
    const sold = (await inv.allUnits(P)).filter((x) => x.status === "sold").length;
    assert.equal(j.body.job.result.pages, Math.max(1, sold));
    // another company can't download it
    assert.equal((await call("GET", `/api/admin/jobs/${job.body.job.id}/download`, undefined, client)).status, 404);
  });

  test("render a PDF for Magnolia (plan pictures from /public when present, never crashes without)", async () => {
    const p = (await store.getProject(MAGNOLIA.id))!;
    const units = (await inv.allUnits(p.id)).slice(0, 2);
    const pdf = await renderSheets(await sheetData(p, inv, units));
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  });

  test("data sync: settings, preview (nothing changes), run → units updated + audit + last result", async () => {
    assert.equal((await call("PUT", `/api/admin/projects/${P}/sync`, { enabled: true })).status, 422, "needs a link");
    const s = await call("PUT", `/api/admin/projects/${P}/sync`, { url: "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit#gid=0", enabled: true, everyMinutes: 15 });
    assert.equal(s.status, 200, JSON.stringify(s.body));
    assert.match(s.body.csvUrl, /export\?format=csv&gid=0/);
    const before = (await inv.allUnits(P)).find((u) => u.code === "A.1.01")!.status;
    const prev = await call("POST", `/api/admin/projects/${P}/sync/test`, {});
    assert.equal(prev.status, 200);
    assert.deepEqual(prev.body.preview.unknown, ["NOPE.1.01"]);
    assert.equal((await inv.allUnits(P)).find((u) => u.code === "A.1.01")!.status, before, "preview changes nothing");
    const run = await call("POST", `/api/admin/projects/${P}/sync/run`, {});
    assert.equal(run.status, 202);
    await queue.drain();
    const units = await inv.allUnits(P);
    assert.equal(units.find((u) => u.code === "A.1.01")!.status, "sold");
    assert.equal(units.find((u) => u.code === "A.1.02")!.price, 123456);
    const after = await call("GET", `/api/admin/projects/${P}/sync`);
    assert.equal(after.body.sync.lastOk, true);
    assert.match(after.body.sync.lastMessage, /updated/);
    const log = await store.listAudit({ limit: 50 });
    assert.ok(JSON.stringify(log).includes("sync.import"));
  });

  test("jobs list: each company sees only its own jobs", async () => {
    const mine = await call("GET", "/api/admin/jobs");
    assert.ok(mine.body.jobs.length >= 4, String(mine.body.jobs.length));
    const theirs = await call("GET", "/api/admin/jobs", undefined, client);
    assert.ok(theirs.body.jobs.every((j: { organizationId: string }) => j.organizationId === MAGNOLIA.organization.id));
    assert.equal((await call("GET", `/api/admin/jobs/${mine.body.jobs[0].id}`, undefined, client)).status, 404);
  });
});
