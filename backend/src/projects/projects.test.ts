import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { createApp } from "../app.js";
import { adminRouter } from "../routes/admin.js";
import { createMemoryAdminStore } from "../auth/store.js";
import { signSession } from "../auth/token.js";
import { makeApi, dataset } from "../api/testUtil.js";
import { checkProject, slugify } from "./validate.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

const IMG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
const valid = () => ({
  name: "Villa Serena",
  city: "Islamabad",
  tagline: "Luxury villas",
  image: IMG,
  floors: 5,
  hotspots: [
    { id: "h1", building: "a", x: 20, y: 30 },
    { id: "h2", building: "B", x: 60.123, y: 40 },
  ],
});

describe("project validation", () => {
  test("accepts a valid project and normalises codes", () => {
    const r = checkProject(valid());
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.value.hotspots[0].building, "A");
      assert.equal(r.value.hotspots[1].x, 60.12);
    }
  });
  test("rejects missing / bad fields", () => {
    const r = checkProject({ name: "x", image: "javascript:alert(1)", floors: 0, hotspots: [] });
    assert.equal(r.ok, false);
    if (!r.ok) assert.deepEqual(Object.keys(r.errors).sort(), ["floors", "hotspots", "image", "name"]);
    const dup = checkProject({ ...valid(), hotspots: [{ building: "A", x: 1, y: 1 }, { building: "a", x: 2, y: 2 }] });
    assert.equal(dup.ok, false);
    const big = checkProject({ ...valid(), image: "data:image/png;base64," + "A".repeat(4_500_000) });
    assert.equal(big.ok, false);
  });
  test("slugify", () => {
    assert.equal(slugify("Villa Serena — Phase 2"), "villa-serena-phase-2");
    assert.equal(slugify("!!!"), "project");
  });
});

describe("projects API", () => {
  let server: Server;
  let base = "";
  const tok = (role: "SUPER_ADMIN" | "CLIENT_ADMIN" | "SALES_AGENT", org: string | null = "org_demo") =>
    signSession({ sub: "u-" + role, email: "x@y.z", role, org });
  const call = (method: string, path: string, body?: unknown, token = tok("CLIENT_ADMIN")) =>
    fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  before(async () => {
    const store = await createMemoryAdminStore([{ id: dataset.project.id, slug: dataset.project.slug, name: dataset.project.name }]);
    const app = createApp(makeApi().api, (a) => a.use("/api", adminRouter(store)));
    await new Promise<void>((ok) => {
      server = app.listen(0, () => ok());
    });
    const addr = server.address();
    base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  });
  after(() => server.close());

  test("needs login and the right role", async () => {
    const anon = await fetch(base + "/api/admin/projects", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" }, body: JSON.stringify(valid()) });
    assert.equal(anon.status, 401);
    assert.equal((await call("POST", "/api/admin/projects", valid(), "")).status, 403, "cookie-style write without Origin is blocked (CSRF)");
    assert.equal((await call("POST", "/api/admin/projects", valid(), tok("SALES_AGENT"))).status, 403);
  });

  test("create → list → update → delete", async () => {
    const res = await call("POST", "/api/admin/projects", valid());
    assert.equal(res.status, 201);
    const { project } = await res.json();
    assert.equal(project.slug, "villa-serena");
    assert.equal(project.managed, true);

    // public list shows it, without the owner organisation
    const pub = await (await fetch(base + "/api/projects")).json();
    assert.equal(pub.projects.length, 1);
    assert.equal(pub.projects[0].organizationId, undefined);

    // duplicate names are refused
    assert.equal((await call("POST", "/api/admin/projects", { ...valid(), name: "villa serena" })).status, 409);

    const upd = await call("PATCH", `/api/admin/projects/${project.id}`, { name: "Villa Serena II", floors: 8 });
    assert.equal(upd.status, 200);
    const updated = (await upd.json()).project;
    assert.equal(updated.floors, 8);
    assert.equal(updated.hotspots.length, 2, "fields not sent are kept");

    assert.equal((await call("PATCH", `/api/admin/projects/${project.id}`, { floors: 99 })).status, 422);

    // another organisation can't see or change it
    assert.equal((await call("PATCH", `/api/admin/projects/${project.id}`, { floors: 3 }, tok("CLIENT_ADMIN", "org_other"))).status, 404);
    const other = await (await call("GET", "/api/admin/projects", undefined, tok("CLIENT_ADMIN", "org_other"))).json();
    assert.equal(other.projects.length, 0);

    assert.equal((await call("DELETE", `/api/admin/projects/${project.id}`)).status, 204);
    assert.equal((await call("DELETE", `/api/admin/projects/${project.id}`)).status, 404);
  });

  test("the Excel-imported project can't be deleted from the panel", async () => {
    assert.equal((await call("DELETE", `/api/admin/projects/${dataset.project.id}`)).status, 409);
  });

  test("large image body is accepted on the projects route only", async () => {
    const image = "data:image/jpeg;base64," + "A".repeat(1_000_000);
    const res = await call("POST", "/api/admin/projects", { ...valid(), name: "Big Image Towers", image });
    assert.equal(res.status, 201);
    const lead = await fetch(base + `/api/projects/${dataset.project.slug}/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "A", phone: "0300", message: "x".repeat(200_000) }),
    });
    assert.equal(lead.status, 413);
  });
});
