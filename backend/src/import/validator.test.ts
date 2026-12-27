import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { parseWorkbook, buildWorkbook } from "./excel.js";
import { validateHeaders, validateRows, DEFAULT_OPTIONS, type RawRow } from "./validator.js";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../test-data");
const load = async (name: string) => parseWorkbook(await readFile(path.join(dir, name)));

const base = { code: "A.1.11", building: "A", floor: 1, rooms: 3, area: 85.5, terrace: 12, price: 650000, status: "available", orientation: "S" };
const row = (over: Record<string, unknown> = {}, rowNumber = 2): RawRow => ({ rowNumber, values: { ...base, ...over } });
const fieldsOf = (errs: { field: string }[]) => [...new Set(errs.map((e) => e.field))].sort().join(",");

/** Data-driven check: the 'expect' column says which fields must fail on each row. */
async function checkExpectations(file: string) {
  const { rows } = await load(file);
  const { errors } = validateRows(rows);
  for (const r of rows) {
    const expected = String(r.values.expect).trim();
    const actual = fieldsOf(errors.filter((e) => e.row === r.rowNumber));
    const want = expected === "ok" ? "" : expected.split(",").sort().join(",");
    assert.equal(actual, want, `row ${r.rowNumber} (${r.values.code}): expected "${expected}", got "${actual}"`);
  }
  return rows.length;
}

// ---------- unit tests ----------
test("valid row passes and is normalized", () => {
  const { valid, errors } = validateRows([row({ code: " a.1.11 ", status: "AVAILABLE", orientation: "s" })]);
  assert.equal(errors.length, 0);
  assert.equal(valid[0].code, "A.1.11");
  assert.equal(valid[0].status, "available");
  assert.equal(valid[0].orientation, "S");
});

test("sold unit may have no price, available may not", () => {
  assert.equal(validateRows([row({ status: "sold", price: null })]).errors.length, 0);
  assert.equal(fieldsOf(validateRows([row({ status: "reserved", price: "" })]).errors), "price");
});

test("duplicate against database is rejected", () => {
  const { errors } = validateRows([row()], { ...DEFAULT_OPTIONS, existing: new Set(["A|A.1.11"]) });
  assert.match(errors[0].message, /already exists in database/);
});

test("same unit number in a different building is not a duplicate", () => {
  const { errors } = validateRows([row(), row({ code: "B.1.11", building: "B" }, 3)]);
  assert.equal(errors.length, 0);
});

test("headers: missing column reported", () => {
  assert.deepEqual(validateHeaders(["code", "building", "floor", "area", "status", "orientation"]), ['Missing required column: "rooms"']);
  assert.equal(validateHeaders(["Code ", "BUILDING", "floor", "rooms", "area", "status", "orientation"]).length, 0);
});

// ---------- Excel file tests ----------
test("01 valid file: 36 rows, no errors", async () => {
  const { rows } = await load("01_valid_36.xlsx");
  const res = validateRows(rows);
  assert.equal(rows.length, 36);
  assert.equal(res.errors.length, 0);
  assert.equal(res.valid.length, 36);
});

test("02 edge cases: every row fails on exactly the expected fields", async () => {
  const n = await checkExpectations("02_edge_cases.xlsx");
  assert.equal(n, 24); // 23 + 1 after the blank row (blank row itself skipped)
});

test("03 duplicates inside file (incl. trim/case)", async () => {
  await checkExpectations("03_duplicates.xlsx");
});

test("04 missing column => file-level error", async () => {
  const { headers } = await load("04_missing_column.xlsx");
  assert.deepEqual(validateHeaders(headers), ['Missing required column: "rooms"']);
});

test("05 header only => zero rows", async () => {
  const { rows } = await load("05_header_only.xlsx");
  assert.equal(rows.length, 0);
});

test("06 large file: 5000 rows validate quickly", async () => {
  const { rows } = await load("06_large_5000.xlsx");
  const t = performance.now();
  const res = validateRows(rows);
  const ms = performance.now() - t;
  assert.equal(rows.length, 5000);
  assert.equal(res.errors.length, 0);
  assert.ok(ms < 2000, `validation took ${ms}ms`);
});

test("07 numbers stored as text are accepted", async () => {
  const { rows } = await load("07_numbers_as_text.xlsx");
  const res = validateRows(rows);
  assert.equal(res.errors.length, 0);
  assert.equal(res.valid[0].floor, 2);
  assert.equal(res.valid[0].area, 85.5);
});

test("round trip: export -> parse -> validate gives same data", async () => {
  const { rows } = await load("01_valid_36.xlsx");
  const first = validateRows(rows).valid;
  const buf = await buildWorkbook(first);
  const again = await parseWorkbook(buf);
  const second = validateRows(again.rows);
  assert.equal(second.errors.length, 0);
  assert.deepEqual(second.valid, first);
});
