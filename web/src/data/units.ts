export type UnitStatus = "available" | "reserved" | "sold";

export type Unit = {
  id: string;
  code: string;
  building: string;
  floor: number;
  rooms: number;
  area: number; // m²
  terrace: number; // m²
  /** Price in PKR (null = on request / sold). */
  price: number | null;
  status: UnitStatus;
  orientation: string;
  /** Which project the unit belongs to. Missing = the default (built-in) project. */
  projectId?: string;
  /** Unit type code (T1–T4) when the backend knows it; otherwise derived from the rooms (lib/unitFilters). */
  type?: string | null;
};

const buildings = ["A", "B", "C"];
const orientations = ["S", "SW", "W", "SE", "E", "NW"];
const statuses: UnitStatus[] = ["available", "available", "reserved", "available", "sold", "available", "reserved"];

/** m² area × PKR per sq ft → PKR price rounded to 50,000. */
function pkrPrice(areaM2: number, pkrPerSqft: number) {
  return Math.round((areaM2 * 10.7639 * pkrPerSqft) / 50000) * 50000;
}

// Deterministic pseudo-random for stable mock data
function rand(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export const units: Unit[] = Array.from({ length: 36 }, (_, i) => {
  const building = buildings[i % 3];
  const floor = Math.floor(i / 6) + 1;
  const rooms = 1 + Math.floor(rand(i + 1) * 4) + (floor > 4 ? 1 : 0);
  const area = Math.round(38 + rooms * 22 + rand(i + 7) * 18);
  const status = statuses[i % statuses.length];
  const price = status === "sold" ? null : pkrPrice(area, 28000 + floor * 900 + rand(i + 3) * 4000);
  return {
    id: `u-${i + 1}`,
    code: `${building}.${floor}.${String((i % 6) + 1).padStart(2, "0")}`,
    building,
    floor,
    rooms,
    area,
    terrace: Math.round(6 + rand(i + 11) * 30),
    price,
    status,
    orientation: orientations[i % orientations.length],
  };
});

/**
 * Demo-unit generator for projects created in the UI.
 * 2 units per floor per building (the floor-plan view draws 2 units around the core).
 */
export function generateUnits(projectId: string, buildingCodes: string[], floors: number): Unit[] {
  const out: Unit[] = [];
  let seed = 1;
  for (const b of buildingCodes) {
    // "M" = mansion on the 3D site, "V" = the rendered villa: big family homes, not apartments
    const mansion = b === "M" || b === "V";
    const nFloors = mansion ? Math.min(3, floors) : floors;
    // different seed per building so every building looks different
    seed += b.charCodeAt(0) * 3;
    for (let floor = 1; floor <= nFloors; floor++) {
      for (let n = 0; n < 2; n++, seed++) {
        const rooms = mansion
          ? 4 + Math.floor(rand(seed + 1) * 2)
          : 1 + Math.floor(rand(seed + 1) * 4) + (floor > 4 ? 1 : 0);
        const area = mansion ? Math.round(180 + rand(seed + 7) * 90) : Math.round(38 + rooms * 22 + rand(seed + 7) * 18);
        const status = statuses[seed % statuses.length];
        const perSqft = mansion ? 45000 + floor * 1500 : 28000 + floor * 900;
        const price = status === "sold" ? null : pkrPrice(area, perSqft + rand(seed + 3) * 4000);
        const code = `${b}.${floor}.${String(n + 1).padStart(2, "0")}`;
        out.push({
          id: `${projectId}:${code}`,
          projectId,
          code,
          building: b,
          floor,
          rooms,
          area,
          terrace: mansion ? Math.round(30 + rand(seed + 11) * 40) : Math.round(6 + rand(seed + 11) * 30),
          price,
          status,
          orientation: orientations[seed % orientations.length],
        });
      }
    }
  }
  return out;
}
