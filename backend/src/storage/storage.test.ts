import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApp } from "../app.js";
import { adminRouter } from "../routes/admin.js";
import { filesRouter } from "../routes/files.js";
import { createMemoryAdminStore } from "../auth/store.js";
import { signSession } from "../auth/token.js";
import { makeApi, dataset, SLUG } from "../api/testUtil.js";
import { localDriver } from "./driver.js";
import { glbNames, unitCodeFromName } from "./glb.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";
const MB = 1024 * 1024;

/** A tiny but valid GLB with named nodes, padded with a BIN chunk to `total` bytes. */
function makeGlb(names: string[], total: number) {
  let json = Buffer.from(JSON.stringify({ asset: { version: "2.0" }, nodes: names.map((name) => ({ name })), meshes: [{ name: "Ground" }] }));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const binLen = Math.max(0, total - 12 - 8 - json.length - 8);
  const out = Buffer.alloc(12 + 8 + json.length + 8 + binLen);
  out.write("glTF", 0, "ascii");
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  json.copy(out, 20);
  const b = 20 + json.length;
  out.writeUInt32LE(binLen, b);
  out.writeUInt32LE(0x004e4942, b + 4);
  for (let i = b + 8; i < out.length; i++) out[i] = i % 251;
  return out;
}

describe("unit names inside 3D models", () => {
  test("recognises unit codes in many export styles", () => {
    assert.equal(unitCodeFromName("A.1.01"), "A-1-01");
    assert.equal(unitCodeFromName("a_01_01_glass"), "A-1-01");
    assert.equal(unitCodeFromName("Tower B-12-3"), "B-12-03");
    assert.equal(unitCodeFromName("PA-G-02"), "PA-0-02");
    assert.equal(unitCodeFromName("Window_frame"), null);
    assert.equal(unitCodeFromName("Ground"), null);
  });
  test("reads names from a GLB header", () => {
    const g = makeGlb(["A.1.01", "A.1.02", "Roof"], 4096);
    const info = glbNames(g);
    assert.deepEqual(info?.names.sort(), ["A.1.01", "A.1.02", "Ground", "Roof"]);
  });
});

describe("big file upload (local storage, multipart + resume)", () => {
  let server: Server;
  let base = "";
  let dir = "";
  const token = (org = "org_demo", role: "CLIENT_ADMIN" | "SALES_AGENT" = "CLIENT_ADMIN") => signSession({ sub: "u1", email: "a@b.c", role, org });
  const api = (method: string, p: string, body?: unknown, tok = token()) =>
    fetch(base + p, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` }, body: body === undefined ? undefined : JSON.stringify(body) });

  before(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "onyx-storage-"));
    const store = await createMemoryAdminStore([{ id: dataset.project.id, slug: dataset.project.slug, name: dataset.project.name }]);
    const app = createApp(makeApi().api, (a) => {
      a.use("/api", filesRouter(store, localDriver(dir)));
      a.use("/api", adminRouter(store));
    });
    await new Promise<void>((ok) => {
      server = app.listen(0, () => ok());
    });
    const addr = server.address();
    base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  });
  after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const putPart = async (url: string, bytes: Buffer) => fetch(url, { method: "PUT", body: new Uint8Array(bytes), headers: { "Content-Type": "application/octet-stream" } });

  test("rejects wrong types, other companies and sales agents", async () => {
    assert.equal((await api("POST", `/api/admin/projects/${SLUG}/uploads`, { kind: "MODEL", name: "tower.fbx", size: 10 })).status, 422);
    assert.equal((await api("POST", `/api/admin/projects/${SLUG}/uploads`, { kind: "MODEL", name: "tower.glb", size: 10 }, token("org_other"))).status, 404);
    assert.equal((await api("POST", `/api/admin/projects/${SLUG}/uploads`, { kind: "MODEL", name: "tower.glb", size: 10 }, token("org_demo", "SALES_AGENT"))).status, 403);
    assert.equal((await api("POST", `/api/admin/projects/${SLUG}/uploads`, { kind: "PANORAMA", name: "lounge.jpg", size: 400 * MB })).status, 422, "360 images have a sensible max");
  });

  test("uploads a 20 MB model in parts, resumes after a break, reads unit names, serves signed ranges", async () => {
    const glb = makeGlb(["A.1.01", "A.1.02", "B.2.01", "Roof"], 20 * MB + 12345);
    const start = await api("POST", `/api/admin/projects/${SLUG}/uploads`, { kind: "MODEL", name: "Onyx Tower.glb", size: glb.length });
    assert.equal(start.status, 201);
    const { file, upload } = await start.json();
    assert.equal(upload.partSize, 8 * MB);
    assert.equal(upload.parts, 3);

    // first session: only part 1 gets through ("internet broke")
    let plan = await (await api("GET", `/api/admin/uploads/${file.id}/parts`)).json();
    assert.equal(plan.targets.length, 3);
    const r1 = await putPart(plan.targets[0].url, glb.subarray(0, upload.partSize));
    assert.equal(r1.status, 200);
    assert.ok(r1.headers.get("etag"));
    // a wrong-size part is refused, a forged link too
    assert.equal((await putPart(plan.targets[1].url, glb.subarray(0, 100))).status, 422);
    assert.equal((await putPart(plan.targets[1].url.replace(/sig=[^&]+/, "sig=forged"), glb.subarray(upload.partSize, 2 * upload.partSize))).status, 403);
    // finishing early is refused
    assert.equal((await api("POST", `/api/admin/uploads/${file.id}/complete`, { parts: [] })).status, 409);

    // resume: the server says part 1 is done and only asks for 2 and 3
    plan = await (await api("GET", `/api/admin/uploads/${file.id}/parts`)).json();
    assert.deepEqual(plan.done.map((p: { n: number }) => p.n), [1]);
    assert.deepEqual(plan.targets.map((t: { n: number }) => t.n), [2, 3]);
    for (const t of plan.targets) {
      const from = (t.n - 1) * upload.partSize;
      assert.equal((await putPart(t.url, glb.subarray(from, Math.min(glb.length, from + upload.partSize)))).status, 200);
    }
    const done = await api("POST", `/api/admin/uploads/${file.id}/complete`, { parts: [] });
    assert.equal(done.status, 200);
    const ready = (await done.json()).file;
    assert.equal(ready.status, "READY");
    assert.deepEqual(ready.meta.units, ["A-1-01", "A-1-02", "B-2-01"]);

    // public media: signed link, byte ranges, exact bytes
    const media = await (await fetch(`${base}/api/projects/${SLUG}/media`)).json();
    assert.equal(media.model.id, file.id);
    const range = await fetch(media.model.url, { headers: { Range: "bytes=0-3" } });
    assert.equal(range.status, 206);
    assert.equal(Buffer.from(await range.arrayBuffer()).toString("ascii"), "glTF");
    const whole = Buffer.from(await (await fetch(media.model.url)).arrayBuffer());
    assert.ok(whole.equals(glb), "file arrives byte-for-byte");
    // tampered / expired link
    assert.equal((await fetch(media.model.url.replace(/sig=[^&]+/, "sig=x"))).status, 403);
    assert.equal((await fetch(media.model.url.replace(/exp=\d+/, "exp=1000"))).status, 403);
  });

  test("a file that is not a GLB is rejected after upload", async () => {
    const bad = Buffer.alloc(1000, 1);
    const { file } = await (await api("POST", `/api/admin/projects/${SLUG}/uploads`, { kind: "MODEL", name: "fake.glb", size: bad.length })).json();
    const plan = await (await api("GET", `/api/admin/uploads/${file.id}/parts`)).json();
    await putPart(plan.targets[0].url, bad);
    assert.equal((await api("POST", `/api/admin/uploads/${file.id}/complete`, {})).status, 422);
    assert.equal((await api("GET", `/api/admin/uploads/${file.id}/parts`)).status, 404, "record removed");
  });

  test("360° rooms: upload, name, door arrows, tours grouped by unit type, delete cleans arrows", async () => {
    const jpg = Buffer.alloc(3000, 7);
    const ids: string[] = [];
    for (const room of ["Lounge", "Kitchen"]) {
      const { file } = await (await api("POST", `/api/admin/projects/${SLUG}/uploads`, { kind: "PANORAMA", name: `${room}.jpg`, size: jpg.length, meta: { room, tour: "2 Bed", order: ids.length } })).json();
      const plan = await (await api("GET", `/api/admin/uploads/${file.id}/parts`)).json();
      await putPart(plan.targets[0].url, jpg);
      assert.equal((await api("POST", `/api/admin/uploads/${file.id}/complete`, {})).status, 200);
      ids.push(file.id);
    }
    assert.equal((await api("PATCH", `/api/admin/files/${ids[0]}`, { meta: { links: [{ to: "fil_unknown", yaw: 10, pitch: 0 }] } })).status, 422);
    const ok = await api("PATCH", `/api/admin/files/${ids[0]}`, { meta: { links: [{ to: ids[1], yaw: 45.55, pitch: -5 }], startYaw: 90 } });
    assert.equal(ok.status, 200);
    const media = await (await fetch(`${base}/api/projects/${SLUG}/media`)).json();
    const tour = media.tours.find((t: { name: string }) => t.name === "2 Bed");
    assert.deepEqual(tour.rooms.map((r: { name: string }) => r.name), ["Lounge", "Kitchen"]);
    assert.deepEqual(tour.rooms[0].links, [{ to: ids[1], yaw: 45.6, pitch: -5 }]);
    assert.equal(tour.rooms[0].startYaw, 90);
    assert.equal((await api("DELETE", `/api/admin/files/${ids[1]}`)).status, 204);
    const after = await (await fetch(`${base}/api/projects/${SLUG}/media`)).json();
    assert.deepEqual(after.tours[0].rooms[0].links, [], "arrow to the deleted room is gone");
  });

  test("floor plans: PDF + image upload, title / unit types, order, listed publicly with signed links", async () => {
    const pdf = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(2000, 1)]);
    const png = Buffer.alloc(2500, 3);
    assert.equal((await api("POST", `/api/admin/projects/${SLUG}/uploads`, { kind: "PLAN", name: "plan.dwg", size: 100 })).status, 422, "only PDF / images");
    const ids: string[] = [];
    for (const [name, buf, meta] of [
      ["Unit_A-floor-plan.pdf", pdf, { for: "a" }],
      ["unit-b.png", png, { title: "Plan B — 2 bed", for: ["B", "mt-27"], order: 1 }],
    ] as const) {
      const { file } = await (await api("POST", `/api/admin/projects/${SLUG}/uploads`, { kind: "PLAN", name, size: buf.length, meta })).json();
      const plan = await (await api("GET", `/api/admin/uploads/${file.id}/parts`)).json();
      await putPart(plan.targets[0].url, buf);
      assert.equal((await api("POST", `/api/admin/uploads/${file.id}/complete`, {})).status, 200);
      ids.push(file.id);
    }
    assert.equal((await api("PATCH", `/api/admin/files/${ids[0]}`, { meta: { title: " " } })).status, 422, "title required");
    assert.equal((await api("PATCH", `/api/admin/files/${ids[0]}`, { meta: { title: "Plan A — 3 bed", order: 0 } })).status, 200);
    const media = await (await fetch(`${base}/api/projects/${SLUG}/media`)).json();
    assert.deepEqual(media.plans.map((p: { title: string }) => p.title), ["Plan A — 3 bed", "Plan B — 2 bed"]);
    assert.deepEqual(media.plans[0].for, ["A"]);
    assert.deepEqual(media.plans[1].for, ["B", "MT-27"]);
    assert.equal(media.plans[0].contentType, "application/pdf");
    const got = await fetch(media.plans[0].url);
    assert.equal(got.status, 200);
    assert.equal(Buffer.from(await got.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
    assert.equal(got.headers.get("x-frame-options"), null, "plans may be shown inside the website");
    assert.match(got.headers.get("content-security-policy") ?? "", /frame-ancestors 'self' .*localhost:3000/);
    for (const id of ids) assert.equal((await api("DELETE", `/api/admin/files/${id}`)).status, 204);
  });

  test("private project: media hidden from guests and other companies, visible to its own members", async () => {
    const created = await api("POST", "/api/admin/projects", { name: "Hidden Towers", image: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==", floors: 2, visibility: "PRIVATE", hotspots: [{ building: "A", x: 10, y: 10 }] });
    assert.equal(created.status, 201);
    const slug = (await created.json()).project.slug;
    assert.equal((await fetch(`${base}/api/projects/${slug}/media`)).status, 404);
    assert.equal((await fetch(`${base}/api/projects/${slug}/media`, { headers: { Authorization: `Bearer ${token("org_other")}` } })).status, 404);
    assert.equal((await fetch(`${base}/api/projects/${slug}/media`, { headers: { Authorization: `Bearer ${token()}` } })).status, 200);
  });
});
