import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApp } from "../app.js";
import { signSession } from "../auth/token.js";
import { makeApi, dataset } from "../api/testUtil.js";
import { overridesRouter } from "./overrides.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

describe("unit overrides (status + price for bundled projects)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ovr-"));
  const file = path.join(dir, "unit-overrides.json");
  let server: Server;
  let base = "";
  const tok = (role: "CLIENT_ADMIN" | "SALES_AGENT" = "CLIENT_ADMIN") => signSession({ sub: "u1", email: "admin@x.co", role, org: "org_demo" });
  const put = (body: unknown, t = tok()) =>
    fetch(`${base}/api/admin/projects/magnolia-trace/unit-overrides`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` }, body: JSON.stringify(body) });
  const start = (f = file) =>
    new Promise<void>((ok) => {
      server = createApp(makeApi(dataset) as unknown as Parameters<typeof createApp>[0], (a) => a.use("/api", overridesRouter(f))).listen(0, () => {
        base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
        ok();
      });
    });
  before(() => start());
  after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  test("admin sets status + price; everyone can read; saved to disk and survives a restart", async () => {
    assert.deepEqual((await (await fetch(`${base}/api/projects/magnolia-trace/unit-overrides`)).json()).overrides, {});
    const r = await put({ changes: { "G.1.27": { status: "reserved", price: "245000" }, "A.1.01": { status: "sold" } } });
    assert.equal(r.status, 200);
    const got = (await (await fetch(`${base}/api/projects/magnolia-trace/unit-overrides`)).json()).overrides;
    assert.equal(got["G.1.27"].status, "reserved");
    assert.equal(got["G.1.27"].price, 245000);
    assert.equal(got["A.1.01"].status, "sold");
    assert.equal(got["G.1.27"].by, "admin@x.co");
    // partial update keeps the other field
    await put({ changes: { "G.1.27": { price: null } } });
    const disk = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(disk["magnolia-trace"]["G.1.27"].status, "reserved");
    assert.equal(disk["magnolia-trace"]["G.1.27"].price, null);
    // restart → same data
    server.close();
    await start();
    const again = (await (await fetch(`${base}/api/projects/magnolia-trace/unit-overrides`)).json()).overrides;
    assert.equal(again["A.1.01"].status, "sold");
  });

  test("validation + permissions", async () => {
    assert.equal((await put({ changes: { "G.1.27": { status: "gone" } } })).status, 422);
    assert.equal((await put({ changes: { "G.1.27": { price: -5 } } })).status, 422);
    assert.equal((await put({ changes: { "bad code!": { status: "sold" } } })).status, 422);
    assert.equal((await put({ changes: {} })).status, 422);
    assert.equal((await put({ changes: { "G.1.27": { status: "sold" } } }, tok("SALES_AGENT"))).status, 403);
    const anon = (await fetch(`${base}/api/admin/projects/magnolia-trace/unit-overrides`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" })).status;
    assert.ok(anon === 401 || anon === 403, `not logged in → refused (${anon})`);
  });
});
