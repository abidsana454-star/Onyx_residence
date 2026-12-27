import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApp } from "../app.js";
import { signSession } from "../auth/token.js";
import { makeApi, dataset } from "../api/testUtil.js";
import { siteContentRouter } from "./siteContent.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

describe("home page editor (site content)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "site-"));
  let server: Server;
  let base = "";
  const tok = (role: "SUPER_ADMIN" | "CLIENT_ADMIN" = "SUPER_ADMIN") => signSession({ sub: "u1", email: "owner@onyx.co", role, org: "org_demo" });
  const put = (values: unknown, t = tok()) =>
    fetch(`${base}/api/admin/site-content`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` }, body: JSON.stringify({ values }) });
  const start = () =>
    new Promise<void>((ok) => {
      server = createApp(makeApi(dataset) as unknown as Parameters<typeof createApp>[0], (a) => a.use("/api", siteContentRouter(dir))).listen(0, () => {
        base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
        ok();
      });
    });
  before(() => start());
  after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  test("owner changes texts, prices and a picture; everyone reads them; survives a restart", async () => {
    assert.deepEqual((await (await fetch(`${base}/api/site-content`)).json()).values, {});
    const r = await put({ "v6.nightHero.headline.0": "  New headline ", "v6.pricing.calculator.interior": "40,000", "v6.work.tabs.0.items.0.src": "/renders/onyx-tower/am-pool.jpg", "contact.phone": "+92 302 9855623", "v6.nightHero.subtitle": null });
    assert.equal(r.status, 200);
    const got = (await (await fetch(`${base}/api/site-content`)).json()).values;
    assert.equal(got["v6.nightHero.headline.0"], "New headline");
    assert.equal(got["v6.pricing.calculator.interior"], 40000);
    assert.equal(got["v6.work.tabs.0.items.0.src"], "/renders/onyx-tower/am-pool.jpg");
    assert.equal("v6.nightHero.subtitle" in got, false);
    assert.equal(JSON.parse(readFileSync(path.join(dir, "site-content.json"), "utf8")).by, "owner@onyx.co");
    server.close();
    await start();
    assert.equal((await (await fetch(`${base}/api/site-content`)).json()).values["v6.nightHero.headline.0"], "New headline");
  });

  test("rejects unknown fields, bad values, outside pictures and non-owners", async () => {
    assert.equal((await put({ "v6.secret": "x" })).status, 400);
    assert.equal((await put({ "v6.pricing.calculator.rush": 9 })).status, 400);
    assert.equal((await put({ "v6.nightHero.headline.0": "x".repeat(41) })).status, 400);
    assert.equal((await put({ "v6.work.tabs.0.items.0.src": "https://evil.example/x.jpg" })).status, 400);
    assert.equal((await put({ "v6.work.tabs.0.items.0.src": "/renders/../../etc/passwd" })).status, 400);
    assert.equal((await put({ "contact.whatsapp": "call me" })).status, 400);
    assert.equal((await put({ "v6.nightHero.cta": "Hi" }, tok("CLIENT_ADMIN"))).status, 403);
    assert.ok([401, 403].includes((await fetch(`${base}/api/admin/site-content`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" })).status));
  });

  test("uploads only real pictures and serves them back", async () => {
    const png = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
    const fd = new FormData();
    fd.append("file", new Blob([png], { type: "image/png" }), "a.png");
    const r = await fetch(`${base}/api/admin/site-content/image`, { method: "POST", headers: { Authorization: `Bearer ${tok()}` }, body: fd });
    assert.equal(r.status, 200);
    const { url } = (await r.json()) as { url: string };
    assert.match(url, /^\/api\/site-content\/images\/[a-f0-9]{24}\.png$/);
    const back = await fetch(`${base}${url}`);
    assert.equal(back.status, 200);
    assert.equal((await put({ "v6.interiors.slides.0.src": url })).status, 200);
    const bad = new FormData();
    bad.append("file", new Blob([Buffer.from("<script>alert(1)</script>")], { type: "image/png" }), "x.png");
    assert.equal((await fetch(`${base}/api/admin/site-content/image`, { method: "POST", headers: { Authorization: `Bearer ${tok()}` }, body: bad })).status, 400);
    assert.equal((await fetch(`${base}/api/site-content/images/..%2f..%2fsite-content.json`)).status, 404);
  });
});
