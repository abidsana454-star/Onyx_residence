import { test } from "node:test";
import assert from "node:assert/strict";
import { rateLimit, requireAdmin, safeEqual } from "./middleware.js";

function mockRes() {
  const res: any = { statusCode: 200, headers: {} as Record<string, string>, body: undefined };
  res.status = (c: number) => ((res.statusCode = c), res);
  res.json = (b: unknown) => ((res.body = b), res);
  res.setHeader = (k: string, v: string) => (res.headers[k] = v);
  return res;
}
const req = (auth?: string, ip = "1.1.1.1"): any => ({ ip, get: (h: string) => (h === "authorization" ? auth : undefined) });

test("requireAdmin: closed when ADMIN_TOKEN missing", () => {
  delete process.env.ADMIN_TOKEN;
  const res = mockRes();
  let called = false;
  requireAdmin(req("Bearer x"), res, () => (called = true));
  assert.equal(res.statusCode, 503);
  assert.equal(called, false);
});

test("requireAdmin: rejects wrong token, accepts right one", () => {
  process.env.ADMIN_TOKEN = "s3cret-token-0123456789";
  const bad = mockRes();
  let ok = false;
  requireAdmin(req("Bearer nope"), bad, () => (ok = true));
  assert.equal(bad.statusCode, 401);
  assert.equal(ok, false);
  requireAdmin(req("Bearer s3cret-token-0123456789"), mockRes(), () => (ok = true));
  assert.equal(ok, true);
  requireAdmin(req(undefined), bad, () => assert.fail("no header must fail"));
});

test("safeEqual handles different lengths", () => {
  assert.equal(safeEqual("abc", "abcd"), false);
  assert.equal(safeEqual("abc", "abc"), true);
});

test("rateLimit blocks after max requests per IP", () => {
  const mw = rateLimit({ windowMs: 60_000, max: 2 });
  let passed = 0;
  const r1 = mockRes();
  for (let i = 0; i < 3; i++) mw(req(undefined, "9.9.9.9"), i === 2 ? r1 : mockRes(), () => passed++);
  assert.equal(passed, 2);
  assert.equal(r1.statusCode, 429);
  mw(req(undefined, "8.8.8.8"), mockRes(), () => passed++);
  assert.equal(passed, 3, "other IPs unaffected");
});
