import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import { createApp } from "../app.js";
import { adminRouter } from "./admin.js";
import { platformRouter } from "./platform.js";
import { inventoryRouter } from "./inventory.js";
import { projectExtrasRouter } from "./projectExtras.js";
import { createMemoryAdminStore, type AdminStore } from "../auth/store.js";
import { createMemoryInventory, projectFromDataset } from "../admin/inventory.js";
import { buildDataset } from "../seed/dataset.js";
import { CLIENT_PROJECTS, MAGNOLIA } from "../seed/clientProjects.js";
import { makeApi, dataset } from "../api/testUtil.js";
import { hashPassword } from "../auth/password.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

describe("client child projects: own company, privacy, settings survive a restart", () => {
  const ds = buildDataset();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onyx-cp-"));
  const projectsFile = path.join(dir, "projects.json");
  let store: AdminStore;
  let server: Server;
  let base = "";
  const seeds = () => [{ id: ds.project.id, slug: ds.project.slug, name: ds.project.name }, ...CLIENT_PROJECTS.map((c) => c.project)];
  const call = async (method: string, p: string, body?: unknown, t?: string) => {
    const r = await fetch(base + p, { method, headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const login = async (email: string, password: string) => (await call("POST", "/api/auth/login", { email, password })).body.token as string;

  before(async () => {
    store = await createMemoryAdminStore(seeds(), new Map(), { projectsFile });
    const inv = createMemoryInventory({ file: null, seed: (id) => (id === ds.project.id ? projectFromDataset(ds) : CLIENT_PROJECTS.find((c) => c.project.id === id)?.inventory() ?? null) });
    server = createApp(makeApi(dataset).api, (a) => {
      a.use("/api", adminRouter(store));
      a.use("/api", platformRouter(store));
      a.use("/api", inventoryRouter(store, inv));
      a.use("/api", projectExtrasRouter(store, inv));
    }).listen(0);
    await new Promise((ok) => server.once("listening", ok));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    await store.createUser({ email: "sales@magnolia.test", name: "Magnolia Sales", role: "CLIENT_ADMIN", organizationId: MAGNOLIA.organization.id, passwordHash: await hashPassword("Magnolia@Pass2026") });
  });
  after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("Onyx team sees the main product + Magnolia; Magnolia's client sees only Magnolia", async () => {
    const onyx = await login("admin@onyxrenders.com", "Onyx@Admin2026");
    const all = (await call("GET", "/api/admin/projects", undefined, onyx)).body.projects.map((p: { slug: string }) => p.slug);
    assert.ok(all.includes(ds.project.slug) && all.includes("magnolia-trace"));
    const client = await login("sales@magnolia.test", "Magnolia@Pass2026");
    const mine = (await call("GET", "/api/admin/projects", undefined, client)).body.projects.map((p: { slug: string }) => p.slug);
    assert.deepEqual(mine, ["magnolia-trace"]);
    assert.equal((await call("GET", `/api/admin/projects/${ds.project.id}/settings`, undefined, client)).status, 404, "can't open another company's project");
  });

  test("Magnolia's 65 homes and 2 plans are in the admin inventory", async () => {
    const onyx = await login("admin@onyxrenders.com", "Onyx@Admin2026");
    const u = await call("GET", `/api/admin/projects/${MAGNOLIA.id}/units?pageSize=100`, undefined, onyx);
    assert.equal(u.status, 200, JSON.stringify(u.body));
    assert.equal(u.body.total, 65);
    const t = await call("GET", `/api/admin/projects/${MAGNOLIA.id}/unit-types`, undefined, onyx);
    assert.deepEqual(t.body.types.map((x: { code: string }) => x.code), ["A", "B"]);
  });

  test("starts as a draft; content saved for Magnolia is still there after a restart", async () => {
    const onyx = await login("admin@onyxrenders.com", "Onyx@Admin2026");
    const s = await call("GET", `/api/admin/projects/${MAGNOLIA.id}/settings`, undefined, onyx);
    assert.equal(s.body.publish.published, false);
    const saved = await call("PUT", `/api/admin/projects/${MAGNOLIA.id}/content`, { content: { en: { headline: "Magnolia Trace Townhomes" } } }, onyx);
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    await new Promise((ok) => setTimeout(ok, 400)); // writes are batched (150 ms)
    const again = await createMemoryAdminStore(seeds(), new Map(), { projectsFile });
    const p = await again.getProject(MAGNOLIA.id);
    assert.equal(p?.content.en?.headline, "Magnolia Trace Townhomes");
    assert.equal(p?.organizationId, MAGNOLIA.organization.id);
  });
});
