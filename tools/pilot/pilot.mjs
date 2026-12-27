#!/usr/bin/env node
/**
 * Pilot project tool (roadmap M1, days 115–117). Node 18+, no installs needed (python3 for the mask step).
 *
 *   node tools/pilot/pilot.mjs check  <pilotFolder>      Day 115 — checklist of the assets received (writes CHECKLIST.md)
 *   node tools/pilot/pilot.mjs import <pilotFolder>      Day 116 — import units, build frames + masks, copy SVG plans,
 *                                                         logo + settings into the app (writes IMPORT-REPORT.md)
 *
 * import options:  --api http://localhost:4000   (backend; env PILOT_API)
 *                  --dry-run                     check everything, change nothing
 *                  --skip units,renders,plans,brand
 *                  --units units.json            check plans against this list instead of the database
 * Login for the unit import: env PILOT_EMAIL + PILOT_PASSWORD (an admin of the pilot client's company).
 *
 * Pilot folder (see docs/m1/pilot-folder.md):
 *   pilot.json        project name, city, client name, accent colour, languages, render options
 *   units.xlsx        unit list (template: backend/templates/units-template.xlsx)
 *   frames/           frame_000.png … frame_035.png  +  id_000.png … id_035.png   (beauty + floor-ID pass, same camera)
 *   plans/            A-1.svg, A-2.svg …   (docs/cad-svg-standard.md)
 *   brand/logo.svg    (or .png / .webp)
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from "node:fs";
import { basename, extname, join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WEB = join(ROOT, "web");
const ok = (b) => (b ? "x" : " ");
const now = () => new Date().toISOString().replace("T", " ").slice(0, 16);
const list = (dir, re) => (existsSync(dir) ? readdirSync(dir).filter((f) => re.test(f)).sort() : []);
const fmtMB = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

/* ------------------------------------------------------------------ check */
export function checkAssets(folder) {
  const items = []; // { group, label, ok, note, required }
  const add = (group, label, pass, note = "", required = true) => items.push({ group, label, ok: !!pass, note, required });

  // settings
  let cfg = null;
  const cfgPath = join(folder, "pilot.json");
  if (existsSync(cfgPath)) {
    try { cfg = JSON.parse(readFileSync(cfgPath, "utf8")); } catch (e) { add("Settings", "pilot.json is valid JSON", false, e.message); }
  }
  add("Settings", "pilot.json present", !!cfg, cfg ? "" : "copy docs/m1/pilot.sample.json and fill it in");
  if (cfg) {
    add("Settings", "Project name", !!cfg.project?.name, cfg.project?.name ?? "missing");
    add("Settings", "City", !!cfg.project?.city, cfg.project?.city ?? "missing", false);
    add("Settings", "Client name", !!cfg.brand?.clientName, cfg.brand?.clientName ?? "missing", false);
    const accent = cfg.brand?.accent ?? "";
    add("Settings", "Accent colour (#RRGGBB)", !accent || /^#[0-9a-f]{6}$/i.test(accent), accent || "none — Onyx teal is used", false);
    add("Settings", "Show prices decided", typeof cfg.project?.showPrices === "boolean", String(cfg.project?.showPrices ?? "not set"));
  }

  // units
  const xlsx = join(folder, "units.xlsx");
  const isZip = existsSync(xlsx) && readFileSync(xlsx).subarray(0, 2).toString() === "PK";
  add("Units", "units.xlsx present", existsSync(xlsx), existsSync(xlsx) ? fmtMB(statSync(xlsx).size) : "missing");
  if (existsSync(xlsx)) add("Units", "units.xlsx is a real Excel file", isZip, isZip ? "" : "save as .xlsx (not .xls / .csv)");

  // frames
  const fdir = join(folder, "frames");
  const beauty = list(fdir, /^frame_\d{3}\.(png|jpe?g|webp)$/i); // JPG is fine — converted during import
  const ids = list(fdir, /^id_\d{3}\.png$/i);
  const num = (f) => f.match(/_(\d{3})\./)[1];
  const bset = new Set(beauty.map(num)), iset = new Set(ids.map(num));
  const unpaired = [...new Set([...bset, ...iset])].filter((n) => !(bset.has(n) && iset.has(n)));
  add("Renders", "Beauty frames (frame_###)", beauty.length > 0, `${beauty.length} frames`);
  add("Renders", "Floor-ID frames (id_###.png)", ids.length > 0, `${ids.length} frames`);
  add("Renders", "Every frame has its ID pass", beauty.length > 0 && unpaired.length === 0, unpaired.length ? `missing pair for #${unpaired.slice(0, 8).join(", #")}` : "");
  add("Renders", "Enough frames for a smooth turn (≥ 24)", beauty.length >= 24, `${beauty.length}`, false);

  // plans
  const pdir = join(folder, "plans");
  const svgs = list(pdir, /\.svg$/i);
  const badNames = svgs.filter((f) => !/^[A-Z0-9]{1,4}-\d{1,3}\.svg$/.test(f));
  add("Plans", "SVG floor plans", svgs.length > 0, `${svgs.length} files`);
  add("Plans", "File names like A-3.svg", svgs.length > 0 && badNames.length === 0, badNames.length ? `rename: ${badNames.slice(0, 6).join(", ")}` : "");

  // brand
  const logo = list(join(folder, "brand"), /^logo\.(svg|png|webp)$/i)[0];
  add("Brand", "Client logo (brand/logo.svg|png|webp)", !!logo, logo ?? "missing", false);

  const missingRequired = items.filter((i) => i.required && !i.ok);
  return { folder, cfg, items, ready: missingRequired.length === 0, counts: { frames: beauty.length, ids: ids.length, plans: svgs.length }, logo };
}

function writeChecklist(r) {
  const groups = [...new Set(r.items.map((i) => i.group))];
  const md = [
    `# Pilot assets checklist`,
    ``,
    `Folder: \`${r.folder}\` · checked ${now()} · **${r.ready ? "READY to import ✅" : "NOT ready ❌ — see the unticked required items"}**`,
    ``,
    ...groups.flatMap((g) => [
      `## ${g}`,
      ...r.items.filter((i) => i.group === g).map((i) => `- [${ok(i.ok)}] ${i.label}${i.required ? "" : " _(optional)_"}${i.note ? ` — ${i.note}` : ""}`),
      ``,
    ]),
  ].join("\n");
  writeFileSync(join(r.folder, "CHECKLIST.md"), md);
  return md;
}

/* ------------------------------------------------------------------ import */
async function api(base, path, init = {}, token) {
  const res = await fetch(base + path, { ...init, headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, body };
}

async function importPilot(folder, opts) {
  const report = []; // markdown lines
  const issues = []; // { area, msg }
  const log = (s) => { console.log(s); report.push(s); };
  const issue = (area, msg) => { issues.push({ area, msg }); log(`   ❌ ${msg}`); };
  const skip = new Set((opts.skip ?? "").split(",").filter(Boolean));

  const chk = checkAssets(folder);
  writeChecklist(chk);
  log(`# Pilot import report\n\nFolder: \`${folder}\` · ${now()}${opts.dryRun ? " · **DRY RUN (nothing changed)**" : ""}\n`);
  if (!chk.cfg) { issue("settings", "pilot.json missing or invalid — run `check` first"); return finish(); }
  const cfg = chk.cfg;
  const slug = String(cfg.slug || cfg.project?.name || "pilot").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  const pilotJsonPath = join(WEB, "src/config/pilot.json");
  const next = JSON.parse(readFileSync(pilotJsonPath, "utf8"));

  /* 1. units */
  // --units units.json: check plans against a unit list without the database (offline dry runs)
  let units = opts.units ? JSON.parse(readFileSync(resolve(opts.units), "utf8")) : null;
  if (units && !Array.isArray(units)) units = units.items ?? units.units ?? [];
  if (!skip.has("units")) {
    log(`## 1. Units (units.xlsx → database)`);
    const base = (opts.api || process.env.PILOT_API || "http://localhost:4000").replace(/\/$/, "");
    const email = process.env.PILOT_EMAIL, password = process.env.PILOT_PASSWORD;
    if (!existsSync(join(folder, "units.xlsx"))) issue("units", "units.xlsx missing");
    else if (!email || !password) issue("units", "set PILOT_EMAIL and PILOT_PASSWORD (admin login) to import units");
    else {
      const login = await api(base, "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) }).catch((e) => ({ ok: false, body: { error: { message: e.message } } }));
      if (!login.ok) issue("units", `login failed at ${base}: ${login.body?.error?.message ?? login.status}`);
      else {
        const send = async (dry) => {
          const fd = new FormData();
          fd.append("file", new Blob([readFileSync(join(folder, "units.xlsx"))]), "units.xlsx");
          return api(base, `/api/units/import?mode=upsert&createBuildings=1${dry ? "&dryRun=1" : ""}`, { method: "POST", body: fd }, login.body.token);
        };
        const dry = await send(true);
        if (dry.status === 404 && !dry.body?.errors) issue("units", "the backend has no unit import (it runs in memory mode) — connect the database (Neon) first");
        else if (!dry.ok) {
          issue("units", `units.xlsx has ${dry.body.errorCount ?? dry.body.errors?.length ?? "?"} problem(s) — nothing imported`);
          for (const e of (dry.body.errors ?? []).slice(0, 30)) log(`   - row ${e.row}, ${e.field}: ${e.message}`);
        } else {
          log(`   ✅ file OK: ${dry.body.wouldImport} units (${dry.body.wouldInsert} new, ${dry.body.wouldUpdate} updated)${dry.body.newBuildings?.length ? `, new sections: ${dry.body.newBuildings.join(", ")}` : ""}`);
          if (!opts.dryRun) {
            const real = await send(false);
            if (real.ok) log(`   ✅ imported ${real.body.imported} units`);
            else issue("units", `import failed: ${real.body?.errors?.[0]?.message ?? real.status}`);
          }
          const u = await api(base, "/api/units");
          if (u.ok && Array.isArray(u.body)) units = u.body;
        }
      }
    }
    log("");
  }

  /* 2. renders + masks */
  if (!skip.has("renders")) {
    log(`## 2. Renders + masks (frames → web/public/renders)`);
    if (!chk.counts.frames) issue("renders", "no frames in frames/");
    else {
      // new folder name every import → browsers never show old cached frames (renders are cached for a year)
      const outRel = `/renders/${slug}-${stamp}`;
      const out = join(WEB, "public", outRel);
      const r = cfg.render ?? {};
      // real renders come as JPG / without meta.json → scratch copy in the shape build_masks.py expects
      const scratch = join(folder, ".frames-prepared");
      const args = [join(ROOT, "tools/masks/build_masks.py"), scratch, out, "--bg", r.bg ?? "onyx", "--horizon", String(r.horizon ?? 0.6), ...(r.largest ? ["--largest"] : [])];
      if (opts.dryRun) log(`   (dry run) would run: python3 build_masks.py → ${outRel}`);
      else {
        rmSync(scratch, { recursive: true, force: true });
        const prep = spawnSync("python3", [join(ROOT, "tools/pilot/prep_frames.py"), join(folder, "frames"), scratch, ...(r.floors ? ["--floors", String(r.floors)] : [])], { encoding: "utf8" });
        if (prep.status !== 0) issue("renders", `could not prepare frames: ${(prep.stderr || "").trim().split("\n").pop()} (pip install numpy pillow opencv-python)`);
        const run = prep.status === 0 ? spawnSync("python3", args, { stdio: "inherit" }) : { status: 1 };
        rmSync(scratch, { recursive: true, force: true });
        if (run.status !== 0 || !existsSync(join(out, "masks.json"))) issue("renders", "mask pipeline failed (python3 tools/masks/build_masks.py) — see the messages above");
        else {
          const masks = JSON.parse(readFileSync(join(out, "masks.json"), "utf8"));
          next.tower = { code: cfg.tower?.code ?? next.tower.code, name: cfg.tower?.name ?? next.tower.name, floors: masks.floors, renders: outRel };
          log(`   ✅ ${masks.frames} frames, ${masks.floors} floors → ${outRel}`);
          const empty = masks.items.map((it, i) => (it.length ? -1 : i)).filter((i) => i >= 0);
          if (empty.length) issue("renders", `${empty.length} frame(s) have no floor masks: #${empty.slice(0, 10).join(", #")} — check the ID pass`);
        }
      }
    }
    log("");
  }

  /* 3. SVG plans */
  if (!skip.has("plans")) {
    log(`## 3. Floor plans (plans/*.svg → web/public/floor-plans)`);
    const svgs = list(join(folder, "plans"), /\.svg$/i);
    if (!svgs.length) issue("plans", "no SVG plans in plans/");
    else if (!units) issue("plans", "plans not checked: unit list not available (import units first, or run without --skip units)");
    else {
      const { validate } = await import(join(ROOT, "tools/validate-svg.mjs"));
      const tmp = join(folder, ".units.json");
      writeFileSync(tmp, JSON.stringify(units));
      const dest = join(WEB, "public/floor-plans");
      if (!opts.dryRun) mkdirSync(dest, { recursive: true });
      let copied = 0;
      for (const f of svgs) {
        // the app opens /floor-plans/<B>-<F>.svg — the name must agree with what is drawn inside
        const head = readFileSync(join(folder, "plans", f), "utf8").slice(0, 4000);
        const [, fb, ff] = f.match(/^([A-Z0-9]{1,4})-(\d{1,3})\.svg$/i) ?? [];
        const db = head.match(/data-building="([^"]+)"/)?.[1], df = head.match(/data-floor="([^"]+)"/)?.[1];
        if (fb && ((db && db.toUpperCase() !== fb.toUpperCase()) || (df && Number(df) !== Number(ff)))) {
          issue("plans", `${f}: file name says ${fb}-${ff} but the drawing says building ${db}, floor ${df} — rename the file or fix data-building / data-floor`);
          continue;
        }
        const v = await validate(join(folder, "plans", f), { units: tmp });
        if (v.ok) {
          if (!opts.dryRun) copyFileSync(join(folder, "plans", f), join(dest, f));
          copied++;
          const warns = v.issues.filter((i) => i.level === "warn").length;
          log(`   ✅ ${f}: ${v.svgUnits} units${warns ? ` (${warns} warning${warns > 1 ? "s" : ""})` : ""}`);
        } else {
          issue("plans", `${f}: ${v.issues.filter((i) => i.level === "error").length} error(s) — not copied`);
          for (const i of v.issues.filter((x) => x.level === "error").slice(0, 8)) log(`      - [${i.rule}] ${i.msg}`);
        }
      }
      rmSync(tmp, { force: true });
      log(`   ${copied}/${svgs.length} plans ${opts.dryRun ? "would be " : ""}copied`);
    }
    log("");
  }

  /* 4. brand + settings */
  if (!skip.has("brand")) {
    log(`## 4. Brand + settings (→ web/src/config/pilot.json)`);
    next.project = { ...next.project, ...pick(cfg.project, ["name", "city", "description", "showPrices"]) };
    next.brand = { ...next.brand, ...pick(cfg.brand, ["clientName", "accent", "languages"]) };
    if (chk.logo) {
      const file = `${slug}-logo-${stamp}${extname(chk.logo).toLowerCase()}`;
      if (!opts.dryRun) copyFileSync(join(folder, "brand", chk.logo), join(WEB, "public/brand", file));
      next.brand.logo = `/brand/${file}`;
      log(`   ✅ logo → /brand/${file}`);
    }
    log(`   ✅ project "${next.project.name}"${next.project.city ? `, ${next.project.city}` : ""} · prices ${next.project.showPrices === false ? "hidden" : "shown"} · accent ${next.brand.accent || "Onyx teal"}`);
    log("");
  }
  next.importedAt = new Date().toISOString();
  if (!opts.dryRun) writeFileSync(pilotJsonPath, JSON.stringify(next, null, 2) + "\n");
  return finish();

  function finish() {
    log(`## Issues log (${issues.length})`);
    if (!issues.length) log(`No issues. ✅`);
    else {
      log(`| # | Area | Problem | Fixed? |`);
      log(`|---|---|---|---|`);
      issues.forEach((x, i) => log(`| ${i + 1} | ${x.area} | ${x.msg.replace(/\|/g, "/")} | ☐ |`));
    }
    writeFileSync(join(folder, "IMPORT-REPORT.md"), report.join("\n") + "\n");
    console.log(`\nReport: ${join(folder, "IMPORT-REPORT.md")}`);
    return { issues };
  }
}
const pick = (o = {}, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined && o[k] !== "").map((k) => [k, o[k]]));

/* ------------------------------------------------------------------ CLI */
async function main() {
  const [cmd, folderArg, ...rest] = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--api") opts.api = rest[++i];
    else if (rest[i] === "--dry-run") opts.dryRun = true;
    else if (rest[i] === "--skip") opts.skip = rest[++i];
    else if (rest[i] === "--units") opts.units = rest[++i];
  }
  if (!["check", "import"].includes(cmd) || !folderArg) {
    console.log("Usage:\n  node tools/pilot/pilot.mjs check <pilotFolder>\n  node tools/pilot/pilot.mjs import <pilotFolder> [--api http://localhost:4000] [--dry-run] [--skip units,renders,plans,brand]");
    process.exit(2);
  }
  const folder = resolve(folderArg);
  if (!existsSync(folder)) { console.error(`Folder not found: ${folder}`); process.exit(2); }
  if (cmd === "check") {
    const r = checkAssets(folder);
    console.log(writeChecklist(r));
    console.log(`\nSaved: ${join(folder, "CHECKLIST.md")}`);
    process.exit(r.ready ? 0 : 1);
  }
  const { issues } = await importPilot(folder, opts);
  process.exit(issues.length ? 1 : 0);
}
if (import.meta.url === `file://${process.argv[1]}`) main();
