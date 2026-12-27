import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Unit } from "@/data/units";
import { TOWER, VILLA } from "@/data/projects";
import { facadeRenderFor } from "@/lib/unitDetail";

type MaskFile = {
  frames: number;
  floors: number;
  sizes: number[];
  aspect: number;
  items: { floor: number; b?: number; polys: [number, number][][] }[][];
  buildings?: { code: string | null; floors: number }[];
};

export type FacadeShot = {
  /** Frame image (1280 px wide webp). */
  src: string;
  srcSet: string;
  aspect: number;
  /** Polygons of the unit's floor in % of the image. */
  polys: [number, number][][];
  frame: number;
  frames: number;
  title: string;
};

const cache = new Map<string, Promise<MaskFile | null>>();
function loadMasks(dir: string) {
  if (!cache.has(dir))
    cache.set(
      dir,
      readFile(path.join(process.cwd(), "public", dir, "masks.json"), "utf8")
        .then((t) => JSON.parse(t) as MaskFile)
        .catch(() => null)
    );
  return cache.get(dir)!;
}

/** Visible size of a set of polygons (shoelace, % units, aspect-corrected). */
function area(polys: [number, number][][], aspect: number) {
  let a = 0;
  for (const p of polys) {
    let s = 0;
    for (let i = 0; i < p.length; i++) {
      const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
      s += x1 * y2 - x2 * y1;
    }
    a += Math.abs(s) / 2;
  }
  return a * aspect;
}

/**
 * Facade render with this unit highlighted: picks the turntable frame where the unit's floor is seen largest
 * (same rule as 👁 locate on the masterplan, day 86) and returns that floor's outline. Null for buildings that
 * only exist on the masterplan aerial.
 */
export async function facadeShot(unit: Unit): Promise<FacadeShot | null> {
  const render = facadeRenderFor(unit.building);
  if (!render) return null;
  const masks = await loadMasks(render.dir);
  if (!masks) return null;
  const main = render.dir === TOWER.renders ? TOWER.code : VILLA.code;
  const codeOf = (it: { b?: number }) => (it.b != null && masks.buildings ? masks.buildings[it.b]?.code ?? main : main);
  // the main villa is one home drawn over 2 mask floors → highlight both; everything else: the unit's floor
  const floors = unit.building === VILLA.code ? [1, 2] : [unit.floor];
  let best = -1, bestArea = 0, bestPolys: [number, number][][] = [];
  masks.items.forEach((items, i) => {
    const polys = items.filter((it) => codeOf(it) === unit.building && floors.includes(it.floor)).flatMap((it) => it.polys);
    const a = area(polys, masks.aspect);
    if (a > bestArea + 1e-6) {
      best = i;
      bestArea = a;
      bestPolys = polys;
    }
  });
  if (best < 0) return null;
  const sizes = masks.sizes?.length ? masks.sizes : [640, 1280, 1920];
  return {
    src: `${render.dir}/1280/${best}.webp`,
    srcSet: sizes.map((s) => `${render.dir}/${s}/${best}.webp ${s}w`).join(", "),
    aspect: masks.aspect,
    polys: bestPolys,
    frame: best,
    frames: masks.frames,
    title: render.title,
  };
}
