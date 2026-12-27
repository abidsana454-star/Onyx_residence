import { test } from "node:test";
import assert from "node:assert/strict";
import { parseUnitQuery } from "./query.js";

const okQ = (raw: Record<string, unknown>) => {
  const r = parseUnitQuery(raw);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.query;
};
const errs = (raw: Record<string, unknown>) => {
  const r = parseUnitQuery(raw);
  if (r.ok) throw new Error("expected errors");
  return r.errors;
};

test("defaults", () => {
  const q = okQ({});
  assert.deepEqual(q.sort, { field: "code", dir: "asc" });
  assert.equal(q.page, 1);
  assert.equal(q.pageSize, 24);
  assert.equal(q.rooms, undefined);
});

test("parses every filter", () => {
  const q = okQ({
    areaMin: "50", areaMax: "90.5", priceMin: "400000", priceMax: "900000", rooms: "3,2,2", floor: "1, 5",
    section: "B,a", type: "T2", status: "Available,sold", sort: "price:desc", page: "2", pageSize: "10",
  });
  assert.equal(q.areaMin, 50);
  assert.equal(q.areaMax, 90.5);
  assert.deepEqual(q.rooms, [2, 3]); // sorted + de-duplicated
  assert.deepEqual(q.floors, [1, 5]);
  assert.deepEqual(q.sections, ["a", "b"]);
  assert.deepEqual(q.types, ["t2"]);
  assert.deepEqual(q.statuses, ["available", "sold"]);
  assert.deepEqual(q.sort, { field: "price", dir: "desc" });
  assert.equal(q.page, 2);
  assert.equal(q.pageSize, 10);
});

test("repeated params and empty values", () => {
  assert.deepEqual(okQ({ rooms: ["1", "2"] }).rooms, [1, 2]);
  assert.equal(okQ({ rooms: "", areaMin: "" }).rooms, undefined);
});

test("sort without direction means asc", () => {
  assert.deepEqual(okQ({ sort: "area" }).sort, { field: "area", dir: "asc" });
});

test("rejects bad input with the parameter name", () => {
  assert.equal(errs({ areaMin: "abc" })[0].param, "areaMin");
  assert.equal(errs({ areaMin: "-1" })[0].param, "areaMin");
  assert.equal(errs({ areaMin: "90", areaMax: "50" })[0].param, "areaMin");
  assert.equal(errs({ priceMin: "9", priceMax: "1" })[0].param, "priceMin");
  assert.equal(errs({ rooms: "x" })[0].param, "rooms");
  assert.equal(errs({ rooms: "0" })[0].param, "rooms");
  assert.equal(errs({ floor: "1.5" })[0].param, "floor");
  assert.equal(errs({ status: "gone" })[0].param, "status");
  assert.equal(errs({ sort: "colour" })[0].param, "sort");
  assert.equal(errs({ sort: "price:up" })[0].param, "sort");
  assert.equal(errs({ page: "0" })[0].param, "page");
  assert.equal(errs({ pageSize: "101" })[0].param, "pageSize");
  assert.equal(errs({ pageSize: "abc" })[0].param, "pageSize");
  assert.equal(errs({ room: "2" })[0].message, "Unknown parameter"); // typo is not silently ignored
  assert.equal(errs({ rooms: { a: 1 } })[0].param, "rooms");
  assert.equal(errs({ section: "x".repeat(51) })[0].param, "section");
});

test("collects all errors at once", () => {
  assert.equal(errs({ areaMin: "x", rooms: "y", page: "0" }).length, 3);
});
