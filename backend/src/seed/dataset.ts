/**
 * Deterministic demo dataset. Used by prisma/seed.ts (writes it to Postgres) and by the API
 * tests / in-memory repository (so tests run on exactly the data the seed produces).
 * Pure: no database, no framework imports.
 */
export type DbStatus = "AVAILABLE" | "RESERVED" | "SOLD";
export type DbPlanKind = "FLOOR_PLAN" | "FURNISHED_PLAN" | "SITE_PLAN";

export type Dataset = {
  project: {
    id: string; slug: string; name: string; tagline: string | null; logoUrl: string | null;
    heroImageUrl: string | null; primaryColor: string; accentColor: string;
  };
  buildings: { id: string; name: string; floors: number }[];
  types: { id: string; code: string; name: string; rooms: number }[];
  plans: { id: string; typeId: string; kind: DbPlanKind; title: string; url: string; sortOrder: number }[];
  views: { id: string; key: string; label: string; imageUrl: string | null; sortOrder: number }[];
  units: {
    id: string; buildingId: string; typeId: string; code: string; floor: number; rooms: number;
    area: number; terrace: number; price: number | null; status: DbStatus; orientation: string;
  }[];
  masks: { id: string; viewId: string; unitId: string; points: [number, number][] }[];
};

export type DatasetOptions = {
  slug?: string;
  name?: string;
  buildings?: string[];
  floors?: number;
  unitsPerFloor?: number;
  seed?: number;
  idPrefix?: string;
};

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ORIENTATIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const AREA_RANGE: Record<number, [number, number]> = { 1: [38, 68], 2: [58, 90], 3: [88, 120], 4: [118, 160] };
const TYPE_NAMES: Record<number, string> = { 1: "Studio", 2: "Two-room apartment", 3: "Three-room apartment", 4: "Four-room apartment" };
const r2 = (n: number) => Math.round(n * 100) / 100;

export function buildDataset(opts: DatasetOptions = {}): Dataset {
  const slug = opts.slug ?? "aurelia-residences";
  const name = opts.name ?? "Onyx Residences";
  const buildingNames = opts.buildings ?? ["A", "B", "C", "D", "E"];
  const floors = opts.floors ?? 12;
  const perFloor = opts.unitsPerFloor ?? 8;
  const p = opts.idPrefix ?? "ar";

  const rand = mulberry32(opts.seed ?? 2026);
  const between = (min: number, max: number) => Math.round(min + rand() * (max - min));
  const pickRooms = (): 1 | 2 | 3 | 4 => {
    const r = rand();
    return r < 0.25 ? 1 : r < 0.6 ? 2 : r < 0.85 ? 3 : 4;
  };
  const pickStatus = (): DbStatus => {
    const r = rand();
    return r < 0.55 ? "AVAILABLE" : r < 0.8 ? "RESERVED" : "SOLD";
  };

  const project = {
    id: `${p}-project`, slug, name, tagline: "Contemporary residences",
    logoUrl: "/assets/brand/aurelia-logo.svg", heroImageUrl: "/assets/aurelia-house.jpg",
    primaryColor: "#0E1A2B", accentColor: "#C3A06C",
  };
  const buildings = buildingNames.map((n) => ({ id: `${p}-b-${n}`, name: n, floors }));
  const types = [1, 2, 3, 4].map((rooms) => ({ id: `${p}-t-${rooms}`, code: `T${rooms}`, name: TYPE_NAMES[rooms], rooms }));
  const plans = types.flatMap((t) => [
    { id: `${p}-plan-${t.code}-floor`, typeId: t.id, kind: "FLOOR_PLAN" as const, title: `${t.name} – floor plan`, url: `/assets/plans/${t.code.toLowerCase()}-floor.svg`, sortOrder: 0 },
    { id: `${p}-plan-${t.code}-furnished`, typeId: t.id, kind: "FURNISHED_PLAN" as const, title: `${t.name} – furnished`, url: `/assets/plans/${t.code.toLowerCase()}-furnished.svg`, sortOrder: 1 },
  ]);
  const views = [
    { id: `${p}-v-masterplan`, key: "masterplan", label: "Masterplan", imageUrl: "/assets/views/masterplan.jpg", sortOrder: 0 },
    { id: `${p}-v-floor-plans`, key: "floor-plans", label: "Floor plans", imageUrl: "/assets/views/floor-plan.svg", sortOrder: 1 },
  ];
  const [masterplan, floorPlans] = views;

  const units: Dataset["units"] = [];
  const masks: Dataset["masks"] = [];
  const cols = Math.min(4, perFloor);
  const rows = Math.ceil(perFloor / cols);

  buildings.forEach((b, bi) => {
    for (let floor = 1; floor <= floors; floor++) {
      for (let n = 1; n <= perFloor; n++) {
        const rooms = pickRooms();
        const [minArea, maxArea] = AREA_RANGE[rooms];
        const area = between(minArea, maxArea);
        const terrace = between(6, 35);
        const pricePerM2 = 7800 + floor * 120 + between(0, 600);
        const price = Math.round((area * pricePerM2) / 1000) * 1000;
        const status = pickStatus();
        const nn = String(n).padStart(2, "0");
        const id = `${p}-u-${b.name}-${floor}-${nn}`;
        units.push({
          id, buildingId: b.id, typeId: `${p}-t-${rooms}`, code: `${b.name}.${floor}.${nn}`,
          floor, rooms, area, terrace, price, status, orientation: ORIENTATIONS[(n - 1) % ORIENTATIONS.length],
        });

        // floor-plans view: unit cell in a cols x rows grid
        const c = (n - 1) % cols, r = Math.floor((n - 1) / cols);
        const x0 = r2((c * 100) / cols + 1), x1 = r2(((c + 1) * 100) / cols - 1);
        const y0 = r2((r * 100) / rows + 1), y1 = r2(((r + 1) * 100) / rows - 1);
        masks.push({ id: `${id}-m-fp`, viewId: floorPlans.id, unitId: id, points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });

        // masterplan view: the building's floor band
        const colW = 100 / buildings.length, bandH = 100 / floors;
        const mx0 = r2(bi * colW + 2), mx1 = r2((bi + 1) * colW - 2);
        const my1 = r2(100 - (floor - 1) * bandH), my0 = r2(100 - floor * bandH);
        masks.push({ id: `${id}-m-mp`, viewId: masterplan.id, unitId: id, points: [[mx0, my0], [mx1, my0], [mx1, my1], [mx0, my1]] });
      }
    }
  });

  return { project, buildings, types, plans, views, units, masks };
}
