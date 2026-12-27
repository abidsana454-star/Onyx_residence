import "server-only";
import type { Unit } from "@/data/units";
import { generateUnits, units as demoUnits } from "@/data/units";
import { villaUnits } from "@/data/villaPlans";
import { DEFAULT_PROJECT, DEFAULT_PROJECT_ID, RENDERED, VILLA_BLOCKS } from "@/data/projects";

/** Server-side API base (falls back to the public one). */
const API_URL = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** "A.1.01" → "a-1-01" (clean, crawlable URL segment). */
export function unitSlug(code: string) {
  return code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Units for server-rendered pages (unit pages, sitemap).
 * Uses the backend when reachable (refreshed every 60 s), otherwise the built-in demo data,
 * so builds and previews never break when the API is offline.
 */
export async function getUnits(): Promise<Unit[]> {
  let base: Unit[] = demoUnits;
  try {
    const res = await fetch(`${API_URL}/api/units`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Unit[];
    if (Array.isArray(data) && data.length) base = data;
  } catch {
    /* API offline → demo data */
  }
  // Same rule as the explorer: masterplan buildings without real data get demo units.
  const have = new Set(base.map((u) => u.building));
  const missing = [...new Set(DEFAULT_PROJECT.hotspots.map((h) => h.building))].filter((b) => !have.has(b));
  const rendered = RENDERED.filter((r) => !have.has(r.code)).flatMap((r) => (r.code === "V" ? villaUnits(DEFAULT_PROJECT_ID) : generateUnits(DEFAULT_PROJECT_ID, [r.code], r.floors)));
    const blocks = VILLA_BLOCKS.filter((b) => !have.has(b.code)).flatMap((b) => generateUnits(DEFAULT_PROJECT_ID, [b.code], b.floors));
  return [...base, ...generateUnits(DEFAULT_PROJECT_ID, missing, DEFAULT_PROJECT.floors), ...rendered, ...blocks];
}

/** Accepts the clean slug ("a-1-01") and typed forms ("A.1.01", "a.1.01", "A-1-01", "a%2E1%2E01"). */
export function normalizeSlug(slug: string) {
  let raw = slug;
  try {
    raw = decodeURIComponent(slug);
  } catch {
    /* keep as is */
  }
  return unitSlug(raw);
}

export async function getUnitBySlug(slug: string) {
  const all = await getUnits();
  const want = normalizeSlug(slug);
  return { unit: all.find((u) => unitSlug(u.code) === want) ?? null, all };
}
