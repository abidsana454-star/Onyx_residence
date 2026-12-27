import { Router, type Request } from "express";
import multer from "multer";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { requirePermission } from "../auth/middleware.js";

/**
 * Home page editor (Dec 2026): the studio owner changes texts, prices, contact details and renders of the public
 * Onyx Renders website without touching code. Only the fields listed in FIELDS can be changed; everything is checked.
 * Saved as one JSON file (STORAGE_DIR/site-content.json) so it survives restarts in memory mode too; uploaded
 * pictures go to STORAGE_DIR/site-images/.
 *   GET  /api/site-content                       → { values: { "v6.nightHero.subtitle": "…", … }, updatedAt, by }
 *   GET  /api/site-content/images/:file          → an uploaded picture
 *   PUT  /api/admin/site-content   { values }    → replaces all changes (a value of null = back to the original)
 *   POST /api/admin/site-content/image  (file)   → { url }
 */
export type FieldKind = { type: "text"; max: number } | { type: "number"; min: number; max: number } | { type: "image" } | { type: "phone" };

const text = (max: number): FieldKind => ({ type: "text", max });
const num = (min: number, max: number): FieldKind => ({ type: "number", min, max });
const img: FieldKind = { type: "image" };

export const FIELDS: Record<string, FieldKind> = {
  // first screen
  "v6.nightHero.kicker": text(80),
  "v6.nightHero.headline.0": text(40),
  "v6.nightHero.headline.1": text(40),
  "v6.nightHero.subtitle": text(220),
  "v6.nightHero.cta": text(30),
  "v6.nightHero.secondaryCta": text(30),
  // studio statement + render mosaic
  "v6.bhero.headline.0": text(60),
  "v6.bhero.headline.1": text(60),
  "v6.bhero.subtitle": text(220),
  ...Object.fromEntries([0, 1, 2, 3, 4].flatMap((k) => [[`v6.work.tabs.0.items.${k}.src`, img], [`v6.work.tabs.0.items.${k}.title`, text(60)]])),
  // full-screen interiors
  ...Object.fromEntries([0, 1].flatMap((k) => [[`v6.interiors.slides.${k}.src`, img], [`v6.interiors.slides.${k}.title`, text(40)], [`v6.interiors.slides.${k}.text`, text(200)]])),
  // prices
  "v6.pricing.note": text(200),
  "v6.pricing.usdRate": num(50, 1000),
  ...Object.fromEntries([0, 1].map((k) => [`v6.pricing.plans.${k}.price`, num(0, 100_000_000)])),
  ...Object.fromEntries([0, 1, 2].flatMap((k) => [[`v6.pricing.plans.${k}.name`, text(30)], [`v6.pricing.plans.${k}.text`, text(160)]])),
  "v6.pricing.calculator.interior": num(0, 10_000_000),
  "v6.pricing.calculator.exterior": num(0, 10_000_000),
  "v6.pricing.calculator.aerial": num(0, 10_000_000),
  "v6.pricing.calculator.drafting": num(0, 10_000_000),
  "v6.pricing.calculator.model": num(0, 10_000_000),
  "v6.pricing.calculator.filmPerSecond": num(0, 1_000_000),
  "v6.pricing.calculator.pano": num(0, 10_000_000),
  "v6.pricing.calculator.rush": num(0, 2),
  // contact
  "contact.owner": text(60),
  "contact.phone": { type: "phone" },
  "contact.whatsapp": { type: "phone" },
  "contact.email": text(120),
  "v6.visit.address": text(160),
  "v6.visit.hours": text(80),
  "v6.visit.mapQuery": text(160),
};

type Db = { values: Record<string, string | number>; updatedAt: string | null; by: string | null };
const IMG_URL = /^\/(renders|films|images|brand|api\/site-content\/images)\/[A-Za-z0-9._\-/]{1,160}$/;
const FILE = /^[a-f0-9]{24}\.(jpg|png|webp)$/;

function clean(key: string, v: unknown): { ok: true; value: string | number } | { ok: false; error: string } {
  const f = FIELDS[key];
  if (!f) return { ok: false, error: `${key} can't be changed here` };
  if (f.type === "number") {
    const n = typeof v === "number" ? v : Number(String(v).replace(/[,\s]/g, ""));
    if (!Number.isFinite(n) || n < f.min || n > f.max) return { ok: false, error: `${key}: enter a number between ${f.min} and ${f.max}` };
    return { ok: true, value: n };
  }
  if (typeof v !== "string") return { ok: false, error: `${key}: text expected` };
  const s = v.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (f.type === "text") {
    if (!s) return { ok: false, error: `${key}: can't be empty` };
    if (s.length > f.max) return { ok: false, error: `${key}: at most ${f.max} characters` };
    return { ok: true, value: s };
  }
  if (f.type === "phone") {
    if (!/^\+?[\d\s\-()]{7,20}$/.test(s)) return { ok: false, error: `${key}: not a phone number` };
    return { ok: true, value: s };
  }
  if (!IMG_URL.test(s) || s.includes("..")) return { ok: false, error: `${key}: pick a picture from the site or upload one` };
  return { ok: true, value: s };
}

const kindOf = (b: Buffer): "jpg" | "png" | "webp" | null => {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.length > 12 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return "webp";
  return null;
};

export function siteContentRouter(
  dir = process.env.STORAGE_DIR || path.resolve("storage"),
  onSaved?: (req: Request, summary: string) => void
) {
  const r = Router();
  const file = path.join(dir, "site-content.json");
  const imgDir = path.join(dir, "site-images");
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });
  let cache: Db | null = null;
  let queue = Promise.resolve();
  const load = async (): Promise<Db> => {
    if (cache) return cache;
    try {
      const d = JSON.parse(await fs.readFile(file, "utf8")) as Db;
      // drop anything no longer editable
      d.values = Object.fromEntries(Object.entries(d.values ?? {}).filter(([k]) => FIELDS[k]));
      cache = d;
    } catch {
      cache = { values: {}, updatedAt: null, by: null };
    }
    return cache;
  };

  r.get("/site-content", async (_req, res) => {
    const d = await load();
    res.set("Cache-Control", "public, max-age=15");
    res.json(d);
  });

  r.get("/site-content/fields", requirePermission("orgs:manage"), (_req, res) => res.json({ fields: FIELDS }));

  r.get("/site-content/images/:file", async (req, res) => {
    const name = req.params.file;
    if (!FILE.test(name)) return res.status(404).end();
    try {
      const b = await fs.readFile(path.join(imgDir, name));
      res.type(name.split(".").pop()!).set("Cache-Control", "public, max-age=31536000, immutable").send(b);
    } catch {
      res.status(404).end();
    }
  });

  r.put("/admin/site-content", requirePermission("orgs:manage"), async (req, res) => {
    const raw = (req.body as { values?: unknown })?.values;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return res.status(400).json({ error: { message: "values must be an object" } });
    const next: Record<string, string | number> = {};
    const errors: string[] = [];
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v === null || v === undefined || v === "") continue; // back to the original
      const c = clean(k, v);
      if (c.ok) next[k] = c.value;
      else errors.push(c.error);
    }
    if (errors.length) return res.status(400).json({ error: { message: errors[0], all: errors } });
    const by = (req as Request & { session?: { email?: string } }).session?.email ?? null;
    const run = queue.then(async () => {
      const d: Db = { values: next, updatedAt: new Date().toISOString(), by };
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(file + ".tmp", JSON.stringify(d, null, 2));
      await fs.rename(file + ".tmp", file);
      cache = d;
      return d;
    });
    queue = run.then(() => undefined, () => undefined);
    try {
      const d = await run;
      onSaved?.(req, `${Object.keys(next).length} website field(s) changed`);
      res.json(d);
    } catch {
      res.status(500).json({ error: { message: "Could not save. Please try again." } });
    }
  });

  r.post("/admin/site-content/image", requirePermission("orgs:manage"), upload.single("file"), async (req, res) => {
    const f = (req as Request & { file?: { buffer: Buffer } }).file;
    if (!f) return res.status(400).json({ error: { message: "Choose a picture (JPG, PNG or WebP)." } });
    const kind = kindOf(f.buffer);
    if (!kind) return res.status(400).json({ error: { message: "Only JPG, PNG or WebP pictures." } });
    const name = `${crypto.randomBytes(12).toString("hex")}.${kind}`;
    await fs.mkdir(imgDir, { recursive: true });
    await fs.writeFile(path.join(imgDir, name), f.buffer);
    res.json({ url: `/api/site-content/images/${name}` });
  });

  return r;
}
