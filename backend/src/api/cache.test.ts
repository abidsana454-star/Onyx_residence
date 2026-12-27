import { test } from "node:test";
import assert from "node:assert/strict";
import { TtlCache } from "./cache.js";

test("loads once, then serves from cache", async () => {
  const c = new TtlCache();
  let n = 0;
  const load = async () => ++n;
  assert.equal(await c.getOrSet("k", 1000, load), 1);
  assert.equal(await c.getOrSet("k", 1000, load), 1);
  assert.equal(n, 1);
});

test("expires after ttl", async () => {
  let t = 0;
  const c = new TtlCache({ now: () => t });
  let n = 0;
  await c.getOrSet("k", 100, async () => ++n);
  t = 99;
  await c.getOrSet("k", 100, async () => ++n);
  t = 101;
  assert.equal(await c.getOrSet("k", 100, async () => ++n), 2);
});

test("ttl can depend on the value; ttl<=0 is not stored", async () => {
  let n = 0;
  const c = new TtlCache();
  await c.getOrSet("a", () => 0, async () => ++n);
  await c.getOrSet("a", () => 0, async () => ++n);
  assert.equal(n, 2);
  assert.equal(c.size, 0);
});

test("concurrent loads share one call", async () => {
  const c = new TtlCache();
  let n = 0;
  const load = async () => { n++; await new Promise((r) => setTimeout(r, 10)); return "v"; };
  const r = await Promise.all([c.getOrSet("k", 1000, load), c.getOrSet("k", 1000, load), c.getOrSet("k", 1000, load)]);
  assert.deepEqual(r, ["v", "v", "v"]);
  assert.equal(n, 1);
});

test("errors are not cached and clear the in-flight entry", async () => {
  const c = new TtlCache();
  await assert.rejects(c.getOrSet("k", 1000, async () => { throw new Error("db down"); }), /db down/);
  assert.equal(await c.getOrSet("k", 1000, async () => "ok"), "ok");
});

test("a synchronous throw in the loader is a normal rejection", async () => {
  const c = new TtlCache();
  await assert.rejects(c.getOrSet("k", 1000, () => { throw new Error("boom"); }), /boom/);
});

test("invalidatePrefix removes only matching keys", async () => {
  const c = new TtlCache();
  await c.getOrSet("p:a:1", 1000, async () => 1);
  await c.getOrSet("p:b:1", 1000, async () => 1);
  c.invalidatePrefix("p:a:");
  assert.equal(c.size, 1);
  let n = 0;
  await c.getOrSet("p:b:1", 1000, async () => ++n);
  assert.equal(n, 0);
});

test("a load that started before an invalidation is not stored (no stale data)", async () => {
  const c = new TtlCache();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const slow = c.getOrSet("p:a:x", 1000, async () => { await gate; return "old"; });
  c.invalidatePrefix("p:a:");
  // a request after the invalidation must start a fresh load, not join the stale one
  assert.equal(await c.getOrSet("p:a:x", 1000, async () => "new"), "new");
  release();
  assert.equal(await slow, "old");
  assert.equal(await c.getOrSet("p:a:x", 1000, async () => "never"), "new");
});

test("size limit drops the oldest entries", async () => {
  const c = new TtlCache({ maxEntries: 2 });
  await c.getOrSet("a", 1000, async () => 1);
  await c.getOrSet("b", 1000, async () => 2);
  await c.getOrSet("a", 1000, async () => 9); // touch a
  await c.getOrSet("c", 1000, async () => 3); // evicts b
  assert.equal(c.size, 2);
  let n = 0;
  await c.getOrSet("b", 1000, async () => ++n);
  assert.equal(n, 1);
});

test("clear empties everything", async () => {
  const c = new TtlCache();
  await c.getOrSet("a", 1000, async () => 1);
  c.clear();
  assert.equal(c.size, 0);
});
