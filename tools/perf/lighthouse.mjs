#!/usr/bin/env node
/**
 * Performance report (roadmap M1 day 123): Lighthouse (mobile, slow 4G, 4× slower CPU) on the main pages,
 * written to docs/m1/performance-report.md.
 *   node tools/perf/lighthouse.mjs [https://staging-url]        (default http://localhost:3000 — use a production build)
 * Needs Chrome; the first run downloads Lighthouse through npx.  CHROME_PATH=… to pick a Chrome binary.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = (process.argv[2] || process.env.BASE || "http://localhost:3000").replace(/\/$/, "");
const PAGES = ["/", "/units/a-1-01", "/masterplan", "/floor-plans", "/dashboard", "/login"];
const tmp = join(tmpdir(), "onyx-lh");
mkdirSync(tmp, { recursive: true });

const rows = [];
for (const page of PAGES) {
  const out = join(tmp, page.replace(/\W+/g, "_") + ".json");
  process.stdout.write(`Lighthouse ${page} … `);
  try {
    execFileSync("npx", ["--yes", "lighthouse@12", BASE + page, "--quiet", "--chrome-flags=--headless=new --no-sandbox", "--only-categories=performance,accessibility,best-practices,seo", "--output=json", `--output-path=${out}`], { stdio: "ignore", timeout: 240000 });
    const d = JSON.parse(readFileSync(out, "utf8"));
    const c = d.categories, a = d.audits;
    const sc = (k) => (c[k]?.score == null ? "—" : Math.round(c[k].score * 100));
    rows.push({ page, perf: sc("performance"), a11y: sc("accessibility"), bp: sc("best-practices"), seo: sc("seo"), fcp: a["first-contentful-paint"].displayValue, lcp: a["largest-contentful-paint"].displayValue, tbt: a["total-blocking-time"].displayValue, cls: a["cumulative-layout-shift"].displayValue, weight: Math.round((a["total-byte-weight"].numericValue ?? 0) / 1024) });
    console.log(`performance ${rows.at(-1).perf}`);
  } catch (e) {
    rows.push({ page, error: String(e.message).split("\n")[0] });
    console.log("failed");
  }
}
rmSync(tmp, { recursive: true, force: true });

const md = [
  "# Performance report (roadmap M1, day 123)",
  "",
  `Run: ${new Date().toISOString().slice(0, 16).replace("T", " ")} · site: ${BASE} · Lighthouse 12, mobile, slow 4G, 4× slower CPU · \`node tools/perf/lighthouse.mjs\``,
  "",
  "| Page | Performance | Accessibility | Best practices | SEO | First paint | Largest paint | Blocking time | Layout shift | Page weight |",
  "|---|---|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => (r.error ? `| ${r.page} | ❌ ${r.error} | | | | | | | | |` : `| ${r.page} | **${r.perf}** | ${r.a11y} | ${r.bp} | ${r.seo} | ${r.fcp} | ${r.lcp} | ${r.tbt} | ${r.cls} | ${r.weight} KB |`)),
  "",
  "Goals: performance 90+ on public pages, largest paint under 2.5 s, first load under 3 s on 4G (device matrix: docs/m1/device-matrix.md).",
  "",
].join("\n");
const file = join(ROOT, "docs/m1/performance-report.md");
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, md);
console.log(`\nSaved ${file}`);
