#!/usr/bin/env node
/**
 * SVG floor-plan validator (Week 19).
 * Checks that the unit IDs in an exported floor-plan SVG match the units in the database,
 * and lists the missing and extra ones. Also checks the rules of docs/cad-svg-standard.md.
 * No dependencies — Node 18+.
 *
 *   node tools/validate-svg.mjs plan.svg --units units.json
 *   node tools/validate-svg.mjs plan.svg --api https://API_HOST/api/projects/SLUG --building A --floor 3
 *   node tools/validate-svg.mjs plans/*.svg --units units.json --json
 *
 * units.json: an array, or { items: [...] } as returned by GET /projects/:slug/units. Each unit needs
 * `code` and `floor`, and `section` (or `building`).
 * Exit code: 0 = no errors (warnings allowed), 1 = errors found, 2 = bad usage.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const SHAPES = new Set(["path", "polygon", "rect", "polyline", "circle", "ellipse"]);
const CLOSED_OK = new Set(["path", "polygon", "rect", "circle", "ellipse"]);
const norm = (s) => String(s).trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
const ID_RE = /^[A-Z]{1,3}-\d{1,3}-\d{1,3}$/; // A-1-01 (code A.1.01 with dots → hyphens)

/* ---------------- tiny SVG tag walker ---------------- */
function parseSvg(text) {
  const clean = text.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "").replace(/<\?[\s\S]*?\?>/g, "").replace(/<!DOCTYPE[^>]*>/gi, "");
  const tagRe = /<(\/?)([a-zA-Z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  const attrRe = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  const root = { name: "#root", attrs: {}, children: [], parent: null };
  let cur = root, m;
  while ((m = tagRe.exec(clean))) {
    const [, close, name, rawAttrs, selfClose] = m;
    if (close) { if (cur.parent) cur = cur.parent; continue; }
    const attrs = {};
    let a;
    attrRe.lastIndex = 0;
    while ((a = attrRe.exec(rawAttrs))) attrs[a[1]] = a[2] ?? a[3];
    const el = { name, attrs, children: [], parent: cur };
    cur.children.push(el);
    if (!selfClose) cur = el;
  }
  return root;
}
const walk = (el, fn, depth = 0) => { el.children.forEach((c) => { fn(c, depth); walk(c, fn, depth + 1); }); };
const insideGroup = (el, id) => { for (let p = el.parent; p; p = p.parent) if (p.attrs?.id === id) return true; return false; };

/* ---------------- unit source ---------------- */
async function loadUnits(opts, building, floor) {
  if (opts.units) {
    const raw = JSON.parse(readFileSync(opts.units, "utf8"));
    return (Array.isArray(raw) ? raw : raw.items ?? raw.units ?? raw.data ?? []).map(toUnit);
  }
  const base = opts.api.replace(/\/$/, "");
  const out = [];
  for (let page = 1; page < 200; page++) {
    const qs = new URLSearchParams({ page: String(page), pageSize: "100" });
    if (building) qs.set("section", building);
    if (floor != null) qs.set("floor", String(floor));
    const res = await fetch(`${base}/units?${qs}`);
    if (!res.ok) throw new Error(`API ${res.status} for ${base}/units?${qs}`);
    const body = await res.json();
    const items = body.items ?? body.data?.items ?? [];
    out.push(...items.map(toUnit));
    if (!items.length || out.length >= (body.total ?? body.data?.total ?? 0)) break;
  }
  return out;
}
const toUnit = (u) => ({ code: u.code, building: u.section ?? u.building ?? u.buildingName ?? null, floor: Number(u.floor) });

/* ---------------- validate one file ---------------- */
export async function validate(file, opts) {
  const issues = []; // { level: "error" | "warn", rule, msg }
  const add = (level, rule, msg) => issues.push({ level, rule, msg });
  let text;
  try { text = readFileSync(file, "utf8"); } catch (e) { return { file, ok: false, issues: [{ level: "error", rule: "read", msg: e.message }] }; }
  const doc = parseSvg(text);
  const svg = doc.children.find((c) => c.name === "svg");
  if (!svg) return { file, ok: false, issues: [{ level: "error", rule: "svg", msg: "no <svg> root element" }] };

  const vb = svg.attrs.viewBox?.trim().split(/[\s,]+/).map(Number);
  if (!vb || vb.length !== 4 || vb.some((n) => !Number.isFinite(n)) || vb[2] <= 0 || vb[3] <= 0) add("error", "viewBox", "missing or invalid viewBox (need \"minX minY width height\")");
  if (svg.attrs.width && /%$/.test(svg.attrs.width)) add("warn", "size", "root width in % — remove width/height and keep only the viewBox");

  const building = opts.building ?? svg.attrs["data-building"] ?? null;
  const floorRaw = opts.floor ?? svg.attrs["data-floor"] ?? null;
  const floor = floorRaw == null ? null : Number(floorRaw);
  if (!building) add("error", "meta", "building unknown: set data-building on <svg> or pass --building");
  if (floor == null || !Number.isFinite(floor)) add("error", "meta", "floor unknown: set data-floor on <svg> or pass --floor");
  if (!svg.attrs["data-scale"]) add("warn", "scale", "no data-scale on <svg> (the standard is data-scale=\"1:100\" style or \"1 unit = 1 cm\")");

  // unit shapes = elements with an id inside <g id="UNITS">
  let unitsGroup = null;
  walk(svg, (el) => { if (el.attrs.id === "UNITS" && !unitsGroup) unitsGroup = el; });
  if (!unitsGroup) add("error", "layer", "no <g id=\"UNITS\"> layer — put all unit outlines in it");

  const found = new Map(); // normalised id → count
  const originalIds = new Map();
  if (unitsGroup) {
    walk(unitsGroup, (el) => {
      const id = el.attrs.id;
      if (!id) {
        if (SHAPES.has(el.name)) add("warn", "no-id", `<${el.name}> inside UNITS without an id (ignored)`);
        return;
      }
      if (el.name === "g") return; // wrapper group for a unit (e.g. outline + label); the id on the group counts as the unit
      if (!SHAPES.has(el.name)) { add("error", "shape", `${id}: <${el.name}> is not an allowed unit element (path, polygon, rect)`); }
    });
    // a unit is either a shape with an id, or a <g id> that contains shapes
    walk(unitsGroup, (el) => {
      const id = el.attrs.id;
      if (!id) return;
      if (el.name === "g" && !insideGroup(el, "UNITS")) return;
      if (el.name === "g" && el.parent !== unitsGroup && insideGroupUnit(el, unitsGroup)) return;
      const key = norm(id);
      if (!ID_RE.test(key)) add("error", "naming", `"${id}" is not a valid unit ID (expected e.g. A-1-01)`);
      found.set(key, (found.get(key) ?? 0) + 1);
      originalIds.set(key, id);
      if (el.attrs.transform) add("warn", "transform", `${id}: has a transform — flatten it in the export`);
      if (el.attrs.fill || /fill\s*:/.test(el.attrs.style ?? "")) add("warn", "fill", `${id}: has a fill — status colours are applied by the app, remove fill from the export`);
      if (el.name === "path" && !/[zZ]\s*$/.test((el.attrs.d ?? "").trim())) add("warn", "closed", `${id}: path is not closed (should end with Z)`);
      if (el.name === "polyline") add("error", "shape", `${id}: <polyline> is open — use <polygon>`);
    });
  }
  for (const [id, n] of found) if (n > 1) add("error", "duplicate", `${originalIds.get(id)} appears ${n} times`);

  // compare with the database
  let db = [];
  try { db = await loadUnits(opts, building, floor); } catch (e) { add("error", "database", `could not load units: ${e.message}`); }
  const expected = new Set(db.filter((u) => (!building || norm(u.building ?? building) === norm(building)) && (floor == null || u.floor === floor)).map((u) => norm(u.code)));
  const missing = [...expected].filter((c) => !found.has(c)).sort();
  const extra = [...found.keys()].filter((c) => !expected.has(c)).sort();
  if (!db.length) add("warn", "database", "database returned no units");
  missing.forEach((c) => add("error", "missing", `${c} is in the database but not in the SVG`));
  extra.forEach((c) => add("error", "extra", `${originalIds.get(c)} is in the SVG but not in the database`));

  const errors = issues.filter((i) => i.level === "error").length;
  return { file, building, floor, svgUnits: found.size, dbUnits: expected.size, missing, extra, issues, ok: errors === 0 };
}
const insideGroupUnit = (el, unitsGroup) => { for (let p = el.parent; p && p !== unitsGroup; p = p.parent) if (p.attrs?.id && p.name === "g") return true; return false; };

/* ---------------- CLI ---------------- */
async function main() {
  const args = process.argv.slice(2);
  const opts = {}; const files = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--units") opts.units = args[++i];
    else if (a === "--api") opts.api = args[++i];
    else if (a === "--building") opts.building = args[++i];
    else if (a === "--floor") opts.floor = args[++i];
    else if (a === "--json") opts.json = true;
    else if (a === "-h" || a === "--help") { console.log(readFileSync(new URL(import.meta.url), "utf8").split("*/")[0].replace(/^[#!/* \n]+/gm, "")); process.exit(0); }
    else files.push(a);
  }
  if (!files.length || (!opts.units && !opts.api)) {
    console.error("Usage: node tools/validate-svg.mjs <plan.svg…> (--units units.json | --api https://host/api/projects/<slug>) [--building A] [--floor 3] [--json]");
    process.exit(2);
  }
  const results = [];
  for (const f of files) results.push(await validate(f, opts));
  if (opts.json) console.log(JSON.stringify(results, null, 2));
  else for (const r of results) {
    console.log(`\n${r.ok ? "✅ PASS" : "❌ FAIL"}  ${basename(r.file)}  (building ${r.building ?? "?"}, floor ${r.floor ?? "?"}: ${r.svgUnits ?? 0} in SVG, ${r.dbUnits ?? 0} in database)`);
    if (r.missing?.length) console.log(`   Missing in SVG (${r.missing.length}): ${r.missing.join(", ")}`);
    if (r.extra?.length) console.log(`   Extra in SVG   (${r.extra.length}): ${r.extra.join(", ")}`);
    for (const i of r.issues) if (!["missing", "extra"].includes(i.rule)) console.log(`   ${i.level === "error" ? "ERROR" : "warn "} [${i.rule}] ${i.msg}`);
  }
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}
if (import.meta.url === `file://${process.argv[1]}`) main();
