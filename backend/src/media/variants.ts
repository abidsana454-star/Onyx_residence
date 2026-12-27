import { createHash } from "node:crypto";
import sharp from "sharp";
import type { AdminStore, FileRec } from "../auth/store.js";
import type { StorageDriver } from "../storage/driver.js";
import { signLink } from "../storage/driver.js";
import type { JobQueue } from "../jobs/queue.js";
import { purgeUrls } from "./cdn.js";

/**
 * P9 day "Image processing": every uploaded picture gets smaller copies in modern formats, made in a background job.
 *   frames / plans / other pictures → 640, 1280, 1920 px wide · WebP (q 80) + AVIF (q 50)
 *   360° panoramas                 → 2048, 4096 px wide · WebP only (AVIF at 4096 px is slow and browsers decode it slowly)
 * File names contain a hash of the original, so a replaced picture gets new names (safe to cache forever, see cdn.ts).
 * Settings chosen from the comparison in docs/image-formats.md.
 */
export type VariantFormat = "webp" | "avif";
export type Variant = { name: string; key: string; w: number; h: number; fmt: VariantFormat; bytes: number };
export const QUALITY = { webp: 80, avif: 50 } as const;
export const IMAGE_KINDS = new Set(["FRAME", "PLAN", "PANORAMA", "OTHER"]);
export const isImage = (f: Pick<FileRec, "contentType" | "kind">) => IMAGE_KINDS.has(f.kind) && /^image\/(jpeg|png|webp|avif|tiff)$/.test(f.contentType);
const plan = (kind: string): { widths: number[]; formats: VariantFormat[] } =>
  kind === "PANORAMA" ? { widths: [2048, 4096], formats: ["webp"] } : { widths: [640, 1280, 1920], formats: ["webp", "avif"] };

/** Pure: the smaller copies of one picture (no storage). */
export async function makeVariants(input: Buffer, kind: string) {
  const hash = createHash("sha256").update(input).digest("hex").slice(0, 12);
  const img = sharp(input, { failOn: "none", limitInputPixels: 40_000 * 20_000 }).rotate(); // respect EXIF orientation
  const meta = await img.metadata();
  const W = meta.autoOrient?.width ?? meta.width ?? 0;
  const H = meta.autoOrient?.height ?? meta.height ?? 0;
  if (!W || !H) throw new Error("Not a readable picture");
  const p = plan(kind);
  // never upscale; a small picture still gets one copy at its own width
  const widths = [...new Set([...p.widths.filter((w) => w < W), Math.min(W, p.widths[p.widths.length - 1])])].sort((a, b) => a - b);
  const out: { w: number; h: number; fmt: VariantFormat; buf: Buffer; name: string }[] = [];
  for (const w of widths) {
    const resized = img.clone().resize({ width: w, withoutEnlargement: true });
    for (const fmt of p.formats) {
      const buf = fmt === "webp" ? await resized.clone().webp({ quality: QUALITY.webp, effort: 4 }).toBuffer() : await resized.clone().avif({ quality: QUALITY.avif, effort: 3 }).toBuffer();
      out.push({ w, h: Math.round((H * w) / W), fmt, buf, name: `${hash}-${w}.${fmt}` });
    }
  }
  return { hash, width: W, height: H, variants: out };
}

/** Day-bucketed expiry: the same link all day long → the browser cache keeps working between visits. */
export const stableExp = (ttlSeconds: number, now = Date.now()) => Math.ceil((now / 1000 + ttlSeconds) / 86_400) * 86_400;

export function variantLinks(f: FileRec, apiBase: string, ttlSeconds = 24 * 3600) {
  const vs = (f.meta.variants ?? []) as Variant[];
  if (!vs.length) return null;
  const exp = stableExp(ttlSeconds);
  const sig = signLink(`file|${f.id}`, exp);
  const url = (v: Variant) => `${apiBase}/api/files/${f.id}/v/${v.name}?exp=${exp}&sig=${sig}`;
  const of = (fmt: VariantFormat) => vs.filter((v) => v.fmt === fmt).sort((a, b) => a.w - b.w);
  const webp = of("webp");
  const avif = of("avif");
  return {
    src: url(webp.find((v) => v.w >= 1280) ?? webp[webp.length - 1]),
    srcset: webp.map((v) => `${url(v)} ${v.w}w`).join(", "),
    avifSrcset: avif.length ? avif.map((v) => `${url(v)} ${v.w}w`).join(", ") : null,
    sizes: webp.map((v) => v.w),
  };
}

/** Background worker: make the copies, store them, remove the previous set. */
export function registerImageJobs(queue: JobQueue, store: AdminStore, storage: StorageDriver) {
  queue.handle("images.variants", async ({ job, progress, cancelled }) => {
    const f = await store.getFile(String(job.payload.fileId));
    if (!f || f.status !== "READY") return { skipped: "file gone" };
    if (!isImage(f)) return { skipped: "not a picture" };
    await progress(0.05, `Reading ${f.name}`);
    const input = await storage.read(f.key);
    await progress(0.15, "Making sizes");
    const { hash, width, height, variants } = await makeVariants(input, f.kind);
    if (cancelled()) return;
    const saved: Variant[] = [];
    for (const [i, v] of variants.entries()) {
      const key = `${f.key}.v/${v.name}`;
      await storage.put(key, v.buf, `image/${v.fmt}`);
      saved.push({ name: v.name, key, w: v.w, h: v.h, fmt: v.fmt, bytes: v.buf.length });
      await progress(0.15 + (0.8 * (i + 1)) / variants.length, `${v.w} px ${v.fmt.toUpperCase()}`);
    }
    // the previous copies (picture replaced) → delete + tell the CDN
    const old = ((f.meta.variants ?? []) as Variant[]).filter((v) => !saved.some((s) => s.key === v.key));
    for (const v of old) await storage.remove(v.key).catch(() => undefined);
    if (old.length) await purgeUrls(old.map((v) => v.key));
    const latest = await store.getFile(f.id);
    await store.updateFile(f.id, { meta: { ...(latest?.meta ?? f.meta), hash, width: Number(f.meta.width) || width, height: Number(f.meta.height) || height, variants: saved, variantsAt: new Date().toISOString() } });
    const before = f.size;
    const after = saved.filter((v) => v.fmt === "webp" && v.w === Math.max(...saved.map((s) => s.w))).reduce((n, v) => n + v.bytes, 0);
    return { copies: saved.length, original: before, largestWebp: after, saving: before ? Math.round((1 - after / before) * 100) : 0 };
  });
}

/** Queue copies for one file (after an upload finishes) — no-op for non-pictures. */
export async function queueVariants(queue: JobQueue, f: FileRec, by: string | null) {
  if (!isImage(f)) return null;
  return queue.add({ type: "images.variants", projectId: f.projectId, organizationId: f.organizationId, title: `Image sizes · ${f.name}`, payload: { fileId: f.id }, createdBy: by, dedupeKey: `variants:${f.id}` });
}
