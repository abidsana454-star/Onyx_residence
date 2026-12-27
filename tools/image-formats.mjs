// WebP vs AVIF on real renders (P9 week 30): size, encode time and quality (PSNR vs the original) at 1920 px.
// Usage (from backend/, so sharp is found):  node ../tools/image-formats.mjs <folder-with-renders> [count]
// Prints a markdown table — paste it into docs/image-formats.md. Renders stay on your computer (never commit them).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(path.resolve("package.json"));
const sharp = require("sharp");

const dir = process.argv[2];
const count = Number(process.argv[3] || 6);
if (!dir) {
  console.log("usage: node ../tools/image-formats.mjs <folder> [count]");
  process.exit(1);
}
const files = fs.readdirSync(dir).filter((f) => /\.(png|jpe?g|webp|tiff?)$/i.test(f)).slice(0, count);
const SETTINGS = [
  ["WebP q75", (s) => s.webp({ quality: 75, effort: 4 })],
  ["WebP q80 (chosen)", (s) => s.webp({ quality: 80, effort: 4 })],
  ["WebP q90", (s) => s.webp({ quality: 90, effort: 4 })],
  ["AVIF q45", (s) => s.avif({ quality: 45, effort: 3 })],
  ["AVIF q50 (chosen)", (s) => s.avif({ quality: 50, effort: 3 })],
  ["AVIF q60", (s) => s.avif({ quality: 60, effort: 3 })],
  ["JPEG q82 (old way)", (s) => s.jpeg({ quality: 82, mozjpeg: true })],
];
async function psnr(a, b) {
  const [x, y] = await Promise.all([sharp(a).removeAlpha().raw().toBuffer(), sharp(b).removeAlpha().raw().toBuffer()]);
  let se = 0;
  for (let i = 0; i < x.length; i++) se += (x[i] - y[i]) ** 2;
  const mse = se / x.length;
  return mse === 0 ? 99 : 10 * Math.log10((255 * 255) / mse);
}
const totals = Object.fromEntries(SETTINGS.map(([n]) => [n, { bytes: 0, ms: 0, psnr: 0 }]));
let originalBytes = 0;
for (const f of files) {
  const src = fs.readFileSync(path.join(dir, f));
  originalBytes += src.length;
  const ref = await sharp(src).resize({ width: 1920, withoutEnlargement: true }).png().toBuffer();
  for (const [name, enc] of SETTINGS) {
    const t = performance.now();
    const out = await enc(sharp(ref)).toBuffer();
    const ms = performance.now() - t;
    totals[name].bytes += out.length;
    totals[name].ms += ms;
    totals[name].psnr += await psnr(ref, out);
  }
  process.stderr.write(".");
}
const n = files.length;
const kb = (b) => `${Math.round(b / n / 1024)} KB`;
console.log(`\n${n} renders · originals ${kb(originalBytes)} each on average · all resized to 1920 px wide\n`);
console.log("| Setting | Average size | vs original | Encode time | Quality (PSNR) |");
console.log("|---|---|---|---|---|");
for (const [name] of SETTINGS) {
  const t = totals[name];
  console.log(`| ${name} | ${kb(t.bytes)} | −${Math.round((1 - t.bytes / originalBytes) * 100)}% | ${Math.round(t.ms / n)} ms | ${(t.psnr / n).toFixed(1)} dB |`);
}
console.log("\nPSNR above ~40 dB looks the same as the original to the eye; 35–40 dB is fine for web previews.");
