import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { CACHE_CONTROL, etagMatches, sendResult, type ResLike } from "./http.js";
import { makeApi, SLUG } from "./testUtil.js";

function fakeRes() {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 0, body: undefined as string | undefined, ended: false,
    setHeader(n: string, v: string) { headers[n.toLowerCase()] = v; },
    end(b?: string) { res.body = b; res.ended = true; },
  };
  return { res: res as ResLike & typeof res, headers };
}

describe("etag helpers", () => {
  test("etagMatches", () => {
    assert.equal(etagMatches(undefined, 'W/"a"'), false);
    assert.equal(etagMatches('W/"a"', undefined), false);
    assert.equal(etagMatches('W/"a"', 'W/"a"'), true);
    assert.equal(etagMatches('"a"', 'W/"a"'), true); // weak comparison
    assert.equal(etagMatches('"x", W/"a"', 'W/"a"'), true);
    assert.equal(etagMatches(['"x"', 'W/"a"'], 'W/"a"'), true);
    assert.equal(etagMatches("*", 'W/"a"'), true);
    assert.equal(etagMatches('"b"', 'W/"a"'), false);
  });
});

describe("sendResult", () => {
  test("200 with JSON, ETag, Cache-Control and Server-Timing", async () => {
    const { api } = makeApi();
    const { res, headers } = fakeRes();
    sendResult({ headers: {} }, res, await api.getProject(SLUG), process.hrtime.bigint());
    assert.equal(res.statusCode, 200);
    assert.match(headers["content-type"], /application\/json/);
    assert.equal(headers["cache-control"], CACHE_CONTROL);
    assert.match(headers["etag"], /^W\/"/);
    assert.match(headers["server-timing"], /^app;dur=\d/);
    assert.equal(JSON.parse(res.body!).slug, SLUG);
  });

  test("If-None-Match with the current ETag -> 304 and no body", async () => {
    const { api } = makeApi();
    const result = await api.getProject(SLUG);
    const { res } = fakeRes();
    sendResult({ headers: { "if-none-match": result.etag } }, res, result);
    assert.equal(res.statusCode, 304);
    assert.equal(res.body, undefined);
    assert.ok(res.ended);
  });

  test("stale ETag -> full 200 again", async () => {
    const { api } = makeApi();
    const { res } = fakeRes();
    sendResult({ headers: { "if-none-match": 'W/"old"' } }, res, await api.getProject(SLUG));
    assert.equal(res.statusCode, 200);
  });

  test("same data -> same ETag; different data -> different ETag", async () => {
    const a = await makeApi().api.getProject(SLUG);
    const b = await makeApi().api.getProject(SLUG);
    const c = await makeApi().api.listUnits(SLUG, {});
    assert.equal(a.etag, b.etag);
    assert.notEqual(a.etag, c.etag);
  });

  test("errors: status + body, no ETag/Cache-Control, never 304", async () => {
    const { api } = makeApi();
    const r = await api.getProject("nope");
    const { res, headers } = fakeRes();
    sendResult({ headers: { "if-none-match": "*" } }, res, r);
    assert.equal(res.statusCode, 404);
    assert.equal(JSON.parse(res.body!).error.code, "not_found");
    assert.equal(headers["etag"], undefined);
    assert.equal(headers["cache-control"], undefined);
  });

  test("custom result headers are passed through", () => {
    const { res, headers } = fakeRes();
    sendResult({ headers: {} }, res, { status: 200, body: {}, headers: { "X-Test": "1" } });
    assert.equal(headers["x-test"], "1");
  });
});

/**
 * Real HTTP round-trip through Express. Runs when `express` is installed (npm install),
 * otherwise it is skipped.
 */
describe("HTTP (Express)", async () => {
  let createApp: typeof import("../app.js").createApp | undefined;
  try {
    ({ createApp } = await import("../app.js"));
  } catch {
    /* express not installed */
  }

  test("all public endpoints over real HTTP", { skip: !createApp && "express not installed" }, async (t) => {
    const { api } = makeApi();
    const server = createApp!(api).listen(0);
    t.after(() => server.close());
    await new Promise((r) => server.once("listening", r));
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;

    assert.deepEqual(await (await fetch(`${base}/health`)).json(), { ok: true });

    const project = await fetch(`${base}/projects/${SLUG}`);
    assert.equal(project.status, 200);
    assert.equal((await project.json() as any).slug, SLUG);
    const etag = project.headers.get("etag")!;
    assert.ok(etag);
    assert.equal(project.headers.get("cache-control"), CACHE_CONTROL);
    assert.equal((await fetch(`${base}/projects/${SLUG}`, { headers: { "If-None-Match": etag } })).status, 304);

    const list = await fetch(`${base}/projects/${SLUG}/units?rooms=2,3&status=available&sort=price:desc&pageSize=5`);
    assert.equal(list.status, 200);
    const lb = (await list.json()) as any;
    assert.equal(lb.items.length, 5);
    assert.ok(lb.items.every((i: any) => [2, 3].includes(i.rooms) && i.status === "available"));
    assert.equal((await fetch(`${base}/projects/${SLUG}/units?rooms=2&rooms=3`)).status, 200); // repeated param

    const bad = await fetch(`${base}/projects/${SLUG}/units?areaMin=oops`);
    assert.equal(bad.status, 400);

    const unit = await fetch(`${base}/projects/${SLUG}/units/${lb.items[0].id}`);
    assert.equal(unit.status, 200);
    assert.ok(Object.keys(((await unit.json()) as any).masks).length > 0);

    assert.equal((await fetch(`${base}/projects/nope`)).status, 404);
    assert.equal((await fetch(`${base}/projects/${SLUG}/units/nope`)).status, 404);
    const unknown = await fetch(`${base}/nothing-here`);
    assert.equal(unknown.status, 404);
    assert.equal(((await unknown.json()) as any).error.code, "not_found");
  });

  test("500 handler hides internals", { skip: !createApp && "express not installed" }, async (t) => {
    const { api } = makeApi();
    (api as any).getProject = async () => { throw new Error("secret db password"); };
    const server = createApp!(api).listen(0);
    t.after(() => server.close());
    await new Promise((r) => server.once("listening", r));
    const orig = console.error;
    console.error = () => {};
    try {
      const r = await fetch(`http://127.0.0.1:${(server.address() as { port: number }).port}/api/projects/${SLUG}`);
      assert.equal(r.status, 500);
      assert.ok(!JSON.stringify(await r.json()).includes("secret"));
    } finally {
      console.error = orig;
    }
  });
});
