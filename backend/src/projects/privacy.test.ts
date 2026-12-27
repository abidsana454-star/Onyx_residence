import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { createApp } from "../app.js";
import { adminRouter } from "../routes/admin.js";
import { createMemoryAdminStore } from "../auth/store.js";
import { makeApi, dataset } from "../api/testUtil.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

const IMG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
const project = (name: string, visibility: "PUBLIC" | "PRIVATE") => ({ name, image: IMG, floors: 3, visibility, hotspots: [{ building: "A", x: 20, y: 30 }] });

describe("privacy: every company sees only its own projects", () => {
  let server: Server;
  let base = "";
  const json = (method: string, path: string, body?: unknown, token?: string) =>
    fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const signup = async (company: string, email: string) => {
    const r = await json("POST", "/api/auth/register", { name: "Owner " + company, company, email, password: "Strong#Pass123" });
    assert.equal(r.status, 201);
    return (await r.json()).token as string;
  };
  let alpha = "", beta = "";

  before(async () => {
    const store = await createMemoryAdminStore([{ id: dataset.project.id, slug: dataset.project.slug, name: dataset.project.name }]);
    const app = createApp(makeApi().api, (a) => a.use("/api", adminRouter(store)));
    await new Promise<void>((ok) => {
      server = app.listen(0, () => ok());
    });
    const addr = server.address();
    base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
    alpha = await signup("Alpha Builders", "a@alpha.test");
    beta = await signup("Beta Homes", "b@beta.test");
    for (const [tok, p] of [
      [alpha, project("Alpha Heights", "PUBLIC")],
      [alpha, project("Alpha Secret", "PRIVATE")],
      [beta, project("Beta Gardens", "PUBLIC")],
    ] as const) assert.equal((await json("POST", "/api/admin/projects", p, tok)).status, 201);
  });
  after(() => server.close());

  test("each company has its own public link", async () => {
    const a = await (await json("GET", "/api/admin/org", undefined, alpha)).json();
    assert.equal(a.org.slug, "alpha-builders");
    assert.equal(a.org.publicPath, "/c/alpha-builders");
    const card = await (await json("GET", "/api/orgs/alpha-builders")).json();
    assert.deepEqual(card.org, { name: "Alpha Builders", slug: "alpha-builders" });
    assert.equal((await json("GET", "/api/orgs/does-not-exist")).status, 404);
  });

  test("a company link lists only that company's PUBLIC projects", async () => {
    const a = await (await json("GET", "/api/projects?org=alpha-builders")).json();
    assert.deepEqual(a.projects.map((p: { name: string }) => p.name), ["Alpha Heights"], "private project and other company hidden");
    assert.equal(a.org.slug, "alpha-builders");
    assert.equal(a.projects[0].organizationId, undefined, "no internal ids");
    const b = await (await json("GET", "/api/projects?org=beta-homes")).json();
    assert.deepEqual(b.projects.map((p: { name: string }) => p.name), ["Beta Gardens"]);
    assert.equal((await json("GET", "/api/projects?org=nobody")).status, 404);
  });

  test("without a link only the home company (Onyx Renders) is listed — never other clients", async () => {
    const home = await (await json("GET", "/api/projects")).json();
    assert.equal(home.org.slug, "onyx-renders");
    assert.ok(!home.projects.some((p: { name: string }) => /Alpha|Beta/.test(p.name)));
  });

  test("admin lists stay separated, other company's project is 404", async () => {
    const a = await (await json("GET", "/api/admin/projects", undefined, alpha)).json();
    assert.deepEqual(a.projects.map((p: { name: string }) => p.name).sort(), ["Alpha Heights", "Alpha Secret"]);
    const b = await (await json("GET", "/api/admin/projects", undefined, beta)).json();
    assert.deepEqual(b.projects.map((p: { name: string }) => p.name), ["Beta Gardens"]);
    const secret = a.projects.find((p: { name: string }) => p.name === "Alpha Secret");
    assert.equal(secret.visibility, "PRIVATE");
    assert.equal((await json("PATCH", `/api/admin/projects/${secret.id}`, { name: "Hacked" }, beta)).status, 404);
    assert.equal((await json("DELETE", `/api/admin/projects/${secret.id}`, undefined, beta)).status, 404);
  });

  test("private project takes no public enquiries; switching to public shows it", async () => {
    const lead = { name: "Ali Khan", phone: "+92 300 1234567", email: "ali@example.com", message: "Interested", source: "test" };
    assert.equal((await json("POST", "/api/projects/alpha-secret/leads", lead)).status, 404);
    const a = await (await json("GET", "/api/admin/projects", undefined, alpha)).json();
    const secret = a.projects.find((p: { name: string }) => p.name === "Alpha Secret");
    const r = await json("PATCH", `/api/admin/projects/${secret.id}`, { visibility: "PUBLIC" }, alpha);
    assert.equal(r.status, 200);
    const pub = await (await json("GET", "/api/projects?org=alpha-builders")).json();
    assert.equal(pub.projects.length, 2);
    assert.equal((await json("PATCH", `/api/admin/projects/${secret.id}`, { visibility: "SECRET" }, alpha)).status, 422);
  });
});
