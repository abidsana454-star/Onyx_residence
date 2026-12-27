import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { createApp } from "../app.js";
import { adminRouter } from "../routes/admin.js";
import { createMemoryAdminStore } from "./store.js";
import { canAssignRole, checkMember } from "./members.js";
import { makeApi, dataset } from "../api/testUtil.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

describe("member validation", () => {
  test("checkMember", () => {
    assert.equal(checkMember({ name: "Ali Khan", email: "ALI@Example.com", password: "long-enough-1" }).ok, true);
    const bad = checkMember({ name: "A", email: "nope", password: "short", role: "KING" });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.deepEqual(Object.keys(bad.errors).sort(), ["email", "name", "password", "role"]);
  });
  test("canAssignRole", () => {
    assert.equal(canAssignRole("CLIENT_ADMIN", "SALES_AGENT"), true);
    assert.equal(canAssignRole("CLIENT_ADMIN", "SUPER_ADMIN"), false);
    assert.equal(canAssignRole("SALES_AGENT", "SALES_AGENT"), false);
    assert.equal(canAssignRole("SUPER_ADMIN", "SUPER_ADMIN"), true);
  });
});

describe("sign-up + team API", () => {
  let server: Server;
  let base = "";
  const post = (path: string, body: unknown, token?: string) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  const get = (path: string, token: string) => fetch(base + path, { headers: { Authorization: `Bearer ${token}` } });
  const IMG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
  const project = (name: string) => ({ name, image: IMG, floors: 4, hotspots: [{ building: "A", x: 50, y: 50 }] });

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

  test("two new members sign up, each only sees their own projects and team", async () => {
    const a = await post("/api/auth/register", { name: "Ali Khan", company: "Khan Builders", email: "ali@khan.pk", password: "khan-secret-01" });
    assert.equal(a.status, 201);
    const tokA = (await a.json()).token as string;
    const b = await post("/api/auth/register", { name: "Sara Malik", company: "Malik Estates", email: "sara@malik.pk", password: "malik-secret-01" });
    const tokB = (await b.json()).token as string;

    // same e-mail can't sign up twice
    assert.equal((await post("/api/auth/register", { name: "Ali", company: "X Co", email: "ALI@khan.pk", password: "khan-secret-01" })).status, 409);
    // and the new member can log in
    assert.equal((await post("/api/auth/login", { email: "ali@khan.pk", password: "khan-secret-01" })).status, 200);

    const me = await (await get("/api/auth/me", tokA)).json();
    assert.equal(me.user.role, "CLIENT_ADMIN");
    assert.equal(me.user.organizationName, "Khan Builders");

    assert.equal((await post("/api/admin/projects", project("Khan Heights"), tokA)).status, 201);
    assert.equal((await post("/api/admin/projects", project("Malik Gardens"), tokB)).status, 201);
    const listA = await (await get("/api/admin/projects", tokA)).json();
    assert.deepEqual(listA.projects.map((p: { name: string }) => p.name), ["Khan Heights"]);

    // team: Ali adds a sales agent; Sara can't see him
    const add = await post("/api/admin/users", { name: "Agent One", email: "agent@khan.pk", password: "agent-secret-1", role: "SALES_AGENT" }, tokA);
    assert.equal(add.status, 201);
    const agentId = (await add.json()).user.id as string;
    assert.equal((await post("/api/admin/users", { name: "Boss", email: "boss@khan.pk", password: "boss-secret-01", role: "SUPER_ADMIN" }, tokA)).status, 403);
    const teamA = await (await get("/api/admin/users", tokA)).json();
    assert.equal(teamA.users.length, 2);
    assert.equal(teamA.users.find((u: { you: boolean }) => u.you).email, "ali@khan.pk");
    assert.equal(teamA.users.some((u: { passwordHash?: string }) => u.passwordHash), false, "never send password hashes");
    const teamB = await (await get("/api/admin/users", tokB)).json();
    assert.equal(teamB.users.length, 1);

    const del = (id: string, tok: string) => fetch(`${base}/api/admin/users/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${tok}` } });
    assert.equal((await del(agentId, tokB)).status, 404, "other organisation");
    const selfId = teamA.users.find((u: { you: boolean }) => u.you).id;
    assert.equal((await del(selfId, tokA)).status, 409, "can't remove yourself");
    assert.equal((await del(agentId, tokA)).status, 204);

    // sales agents can't manage the team or projects
    const agent2 = await post("/api/admin/users", { name: "Agent Two", email: "agent2@khan.pk", password: "agent-secret-2" }, tokA);
    assert.equal((await agent2.json()).user.role, "SALES_AGENT", "default role");
    const agentTok = (await (await post("/api/auth/login", { email: "agent2@khan.pk", password: "agent-secret-2" })).json()).token;
    assert.equal((await get("/api/admin/users", agentTok)).status, 403);
    assert.equal((await post("/api/admin/projects", project("Nope"), agentTok)).status, 403);
  });

  test("sign-up validation and switch-off", async () => {
    const r = await post("/api/auth/register", { name: "X", company: "", email: "bad", password: "123" });
    assert.equal(r.status, 422);
    assert.ok((await r.json()).error.fields.company);
    process.env.ALLOW_SIGNUP = "0";
    assert.equal((await post("/api/auth/register", { name: "New Person", company: "New Co", email: "n@new.pk", password: "new-secret-01" })).status, 403);
    delete process.env.ALLOW_SIGNUP;
  });
});
