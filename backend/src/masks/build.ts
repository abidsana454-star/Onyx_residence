import sharp from "sharp";
import type { InventoryStore } from "../admin/inventory.js";
import type { StorageDriver } from "../storage/driver.js";
import type { JobQueue } from "../jobs/queue.js";
import { jsonFile, storageDir } from "../lib/jsonFile.js";
import path from "node:path";
import { codeFromName, parseLegend, regionsFromIdImage, type Pixels } from "./pipeline.js";

/**
 * P9 week 31 — "Mask pipeline in admin" + "Mask QA tool".
 * The 3D team uploads one ID image per frame (flat colour per unit) + a legend (colour → unit code) in
 * Admin → Masks → "Build all frames". A background job turns every frame into clickable outlines and saves them,
 * and writes a QA report: colours it could not match, legend units missing in a frame, units never masked at all.
 * The legend is optional when the ID colours were made from the unit codes (codeColour below).
 */
export const idKey = (projectId: string, viewId: string, frame: number) => `projects/${projectId}/idpass/${viewId}/${String(frame).padStart(4, "0")}.png`;

export type FrameQa = {
  frame: number;
  matched: number;
  /** colours with no unit (not in the legend, or the legend names a code that doesn't exist) */
  unmatched: { color: string; pixels: number; share: number; code: string | null; why: string }[];
  /** units the legend lists that don't appear in this frame (hidden from this side, or forgotten in the render) */
  missing: string[];
  error?: string;
};
export type MaskQa = { viewId: string; builtAt: string; frames: FrameQa[]; neverMasked: string[]; legendUnits: number; totalUnits: number; framesWithIdImage: number; framesTotal: number };

const qaDoc = jsonFile<{ reports: Record<string, MaskQa> }>(process.env.NODE_ENV === "test" ? null : path.join(storageDir(), "mask-qa.json"), () => ({ reports: {} }));
export const maskQa = (projectId: string, viewId: string) => qaDoc.get().reports[`${projectId}:${viewId}`] ?? null;

async function pixels(buf: Buffer, max = 2048): Promise<Pixels> {
  const img = sharp(buf).ensureAlpha();
  const m = await img.metadata();
  const scale = Math.min(1, max / Math.max(m.width ?? 1, m.height ?? 1));
  // nearest neighbour: flat ID colours must not be blended into new colours at the edges
  const { data, info } = await img.resize({ width: Math.round((m.width ?? 1) * scale), kernel: "nearest" }).raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
}

export function registerMaskJobs(queue: JobQueue, inv: InventoryStore, storage: StorageDriver) {
  queue.handle("masks.build", async ({ job, progress, cancelled }) => {
    const { projectId, viewId } = job.payload as { projectId: string; viewId: string };
    const view = (await inv.views(projectId)).find((v) => v.id === viewId);
    if (!view) throw new Error("Camera view not found");
    const frames = Math.max(view.frames.day.length, view.frames.night.length, 1);
    const legendText = typeof job.payload.legend === "string" ? job.payload.legend : "";
    const legend = legendText ? parseLegend(legendText) : null;
    const units = await inv.allUnits(projectId);
    const byCode = new Map(units.map((u) => [u.code.toUpperCase(), u]));
    const legendCodes = legend ? [...new Set(legend.values())].map((c) => c.toUpperCase()) : [];
    const masked = new Set<string>();
    const report: FrameQa[] = [];
    let withImage = 0;
    for (let f = 0; f < frames; f++) {
      if (cancelled()) break;
      await progress(f / frames, `Frame ${f + 1} of ${frames}`);
      let buf: Buffer;
      try {
        buf = await storage.read(idKey(projectId, viewId, f));
      } catch {
        report.push({ frame: f, matched: 0, unmatched: [], missing: [], error: "No ID image for this frame" });
        continue;
      }
      withImage++;
      const px = await pixels(buf);
      const regions = regionsFromIdImage(px, legend ? { legend } : {});
      const total = px.width * px.height;
      const clean: { unitId: string; points: [number, number][] }[] = [];
      const unmatched: FrameQa["unmatched"] = [];
      const seen = new Set<string>();
      for (const r of regions) {
        const code = r.code ?? (legend ? null : codeColourToCode(r.color, byCode));
        const unit = code ? byCode.get(code.toUpperCase()) : undefined;
        if (!unit) {
          unmatched.push({ color: r.color, pixels: r.pixels, share: Math.round((r.pixels / total) * 10000) / 100, code: code ?? null, why: code ? `Unit ${code} doesn't exist in this project` : "Colour is not in the legend" });
          continue;
        }
        if (seen.has(unit.id)) continue; // two pieces of the same colour → the biggest one (regions come sorted by size)
        seen.add(unit.id);
        masked.add(unit.code.toUpperCase());
        clean.push({ unitId: unit.id, points: r.points });
      }
      await inv.setMasks(projectId, viewId, f, clean);
      const present = new Set([...seen].map((id) => units.find((u) => u.id === id)!.code.toUpperCase()));
      report.push({ frame: f, matched: clean.length, unmatched: unmatched.sort((a, b) => b.pixels - a.pixels), missing: legendCodes.filter((c) => !present.has(c)) });
    }
    const qa: MaskQa = {
      viewId, builtAt: new Date().toISOString(), frames: report,
      neverMasked: units.map((u) => u.code).filter((c) => !masked.has(c.toUpperCase())).sort(),
      legendUnits: legendCodes.length, totalUnits: units.length, framesWithIdImage: withImage, framesTotal: frames,
    };
    qaDoc.get().reports[`${projectId}:${viewId}`] = qa;
    qaDoc.save();
    await progress(1, `Built ${withImage} frame${withImage === 1 ? "" : "s"}`);
    return {
      frames: withImage, masks: report.reduce((n, r) => n + r.matched, 0),
      unmatchedColours: report.reduce((n, r) => n + r.unmatched.length, 0), neverMasked: qa.neverMasked.length,
    };
  });
}

/**
 * Without a legend: colours can be made from the code itself (the 3D team's script uses the same rule), so
 * "A.1.01" always gets the same colour. Rule: FNV-1a hash of the code → hue; saturation/lightness fixed.
 */
export function codeColour(code: string): string {
  let h = 2166136261;
  for (const ch of code.toUpperCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const hue = (h >>> 0) % 360;
  const [r, g, b] = hsl(hue / 360, 0.75, 0.5);
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}
function codeColourToCode(color: string, byCode: Map<string, unknown>): string | null {
  for (const code of byCode.keys()) if (codeColour(code) === color) return code;
  return null;
}
function hsl(h: number, s: number, l: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}
export { codeFromName };
