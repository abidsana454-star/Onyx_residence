import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { createApp } from "../app.js";
import { adminRouter } from "./admin.js";
import { projectExtrasRouter } from "./projectExtras.js";
import { showcaseRouter } from "./showcase.js";
import { createMemoryAdminStore, type AdminStore } from "../auth/store.js";
import { createMemoryInventory, projectFromDataset } from "../admin/inventory.js";
import { buildDataset } from "../seed/dataset.js";
import { CLIENT_PROJECTS, MAGNOLIA } from "../seed/clientProjects.js";
import { makeApi, dataset } from "../api/testUtil.js";
import { hashPassword } from "../auth/password.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

describe("showcase: one company's projects on one page, never another company's", () => {
  const ds = buildDataset();
  let store: AdminStore;
  let server: Server;
  let base = "";
  const call = async (method: string, p: string, body?: unknown, t?: string) => {
    const r = await fetch(base + p, { method, headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const login = async (email: string, password: string) => (await call("POST", "/api/auth/login", { email, password })).body.token as string;
  let client = "";
  let onyx = "";

  before(async () => {
    store = await createMemoryAdminStore([{ id: ds.project.id, slug: ds.project.slug, name: ds.project.name }, ...CLIENT_PROJECTS.map((c) => c.project)], new Map());
    const inv = createMemoryInventory({ file: null, seed: (id) => (id === ds.project.id ? projectFromDataset(ds) : CLIENT_PROJECTS.find((c) => c.project.id === id)?.inventory() ?? null) });
    server = createApp(makeApi(dataset).api, (a) => {
      a.use("/api", adminRouter(store));
      a.use("/api", projectExtrasRouter(store, inv));
      a.use("/api", showcaseRouter(store, inv));
    }).listen(0);
    await new Promise((ok) => server.once("listening", ok));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    await store.createUser({ email: "boss@magnolia.test", name: "Magnolia Boss", role: "CLIENT_ADMIN", organizationId: MAGNOLIA.organization.id, passwordHash: await hashPassword("Magnolia@Pass2026") });
    client = await login("boss@magnolia.test", "Magnolia@Pass2026");
    onyx = await login("admin@onyxrenders.com", "Onyx@Admin2026");
  });
  after(() => server.close());

  test("drafts are hidden from guests; the company sees them marked", async () => {
    // Magnolia Trace starts as a draft → guests: nothing to show yet
    assert.equal((await call("GET", "/api/showcase/magnolia-trace")).status, 404);
    const own = await call("GET", "/api/showcase/magnolia-trace", undefined, client);
    assert.equal(own.status, 200);
    assert.equal(own.body.preview, true);
    assert.deepEqual(own.body.projects.map((p: { slug: string; published: boolean }) => [p.slug, p.published]), [["magnolia-trace", false]]);
  });

  test("a second project of the same company shows next to the first; other companies never appear", async () => {
    const created = await call("POST", "/api/admin/projects", { name: "Magnolia Park", city: "Austin, TX", floors: 4, heroImageUrl: "/projects/magnolia/hero.webp", hotspots: [{ building: "A", x: 40, y: 50 }] }, client);
    assert.equal(created.status, 201, JSON.stringify(created.body));
    await call("PUT", `/api/admin/projects/${created.body.project.id}/publish`, { published: true }, client);
    await call("PUT", `/api/admin/projects/magnolia-trace/publish`, { published: true }, client);
    const pub = await call("GET", "/api/showcase/magnolia-trace");
    assert.equal(pub.status, 200);
    assert.equal(pub.body.company.name, "Magnolia Trace");
    assert.deepEqual(pub.body.projects.map((p: { slug: string }) => p.slug).sort(), ["magnolia-park", "magnolia-trace"]);
    assert.equal(pub.body.projects.find((p: { slug: string }) => p.slug === "magnolia-trace").units.total, 65);
    assert.ok(!JSON.stringify(pub.body).includes(ds.project.slug), "no Onyx project in Magnolia's showcase");
    const onyxShow = await call("GET", "/api/showcase/onyx-renders");
    assert.ok(!JSON.stringify(onyxShow.body).includes("magnolia"), "no Magnolia project in Onyx's showcase");
    // a client can't use the admin list for another company's project
    assert.equal((await call("GET", `/api/admin/showcase/${ds.project.id}`, undefined, client)).status, 404);
    const adm = await call("GET", "/api/admin/showcase/magnolia-trace", undefined, onyx);
    assert.equal(adm.body.company.slug, "magnolia-trace");
    assert.equal(adm.body.projects.length, 2);
    assert.equal((await call("GET", "/api/showcase/no-such-company")).status, 404);
  });
});
