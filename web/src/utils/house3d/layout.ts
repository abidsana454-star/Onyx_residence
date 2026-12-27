import { MANSION_CODE } from "@/data/projects";
import type { Hotspot } from "@/data/projects";
import type { Unit } from "@/data/units";
import { PLAN_ASPECT } from "./plan3d";
import type { BuildingSpec } from "./HouseScene";

/**
 * Turns the project's pins into a 3D site layout: a pin's position on the project image
 * becomes the building's position on the ground plate. Footprint is shrunk until nothing overlaps.
 */
export function layoutBuildings(hotspots: Hotspot[], units: Unit[], fallbackFloors: number): BuildingSpec[] {
  const pts = hotspots.map((h) => ({ h, x: (h.x - 50) * 1.35, z: (h.y - 50) * 1.0 }));
  const gap = 6;
  const MK = 1.75; // mansion is wider than a regular building
  const k = (h: Hotspot) => (h.building === MANSION_CODE ? MK : 1);
  let W = 18;
  const overlaps = (w: number) =>
    pts.some((a, i) =>
      pts.some((b, j) => {
        if (j <= i) return false;
        const wa = w * k(a.h), wb = w * k(b.h);
        const dx = (wa + wb) / 2 + gap, dz = ((wa + wb) / 2 + gap) / PLAN_ASPECT;
        return Math.abs(a.x - b.x) < dx && Math.abs(a.z - b.z) < dz;
      })
    );
  while (W > 8 && overlaps(W)) W -= 0.5;

  return pts.map(({ h, x, z }) => {
    const mine = units.filter((u) => u.building === h.building);
    const nums = Array.from(new Set(mine.map((u) => u.floor))).sort((a, b) => a - b);
    const list = nums.length ? nums : Array.from({ length: Math.max(1, fallbackFloors) }, (_, i) => i + 1);
    return {
      id: h.building,
      cx: x,
      cz: z,
      W: W * k(h),
      D: (W * k(h)) / PLAN_ASPECT,
      mansion: h.building === MANSION_CODE,
      floors: list.map((n) => ({ n, units: mine.filter((u) => u.floor === n) })),
    };
  });
}
