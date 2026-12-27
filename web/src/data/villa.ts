import type { Project } from "./projects";
import { villaRenderSrc } from "./villaGallery";
import type { PlanRoom, VillaPlan } from "./villaPlans";
import type { Unit, UnitStatus } from "./units";

/**
 * Onyx Villa (revised 03-08) — bundled with the app like Magnolia Trace.
 * Sources from Onyx Renders: Revised_on_03_08.glb (→ web/public/models/onyx-villa-r2.glb) and 37 renders
 * (34 in web/public/renders/villa/gallery). Client files, not in git.
 * Floor plans: ground + first floor cut from the 3D model at 1.3 m above each floor (no dimensioned drawings received yet).
 * No price or address received yet → the project has no units; add them when the client sends them.
 */
export const ONYX_VILLA_ID = "onyx-villa";

export const ONYX_VILLA_PROJECT: Project = {
  id: ONYX_VILLA_ID,
  name: "Onyx Villa",
  tagline: "8 courtyard-pool estates · 2 types · 6–7 bed · 3D model + 34 renders",
  image: villaRenderSrc("arrival-approach", true),
  floors: 2,
  updatedAt: Date.UTC(2026, 11, 9, 11, 0),
  bundled: true,
  onyxTeamOnly: true,
  visibility: "PUBLIC",
  // with its setting (street, garden, trees, neighbours) + camera angles — tools/villa-surroundings; plain model: onyx-villa-r2.glb
  model: "/models/onyx-villa-site.glb",
  clientPage: "/onyx-villa",
  // plan views cut from the 3D model (tools/villa-plan-cuts) — not dimensioned architect drawings
  plans: [
    { id: "ov-ground", title: "Ground floor — cut from the 3D model", for: [], order: 0, contentType: "image/webp", url: "/renders/villa/gallery/plan-ground.webp" },
    { id: "ov-first", title: "First floor — cut from the 3D model", for: [], order: 1, contentType: "image/webp", url: "/renders/villa/gallery/plan-first.webp" },
  ],
  hotspots: [{ id: "ov-E", label: "E", building: "E", x: 50, y: 50 }],
};

export const VILLA_HIGHLIGHTS = [
  { title: "Grand foyer", text: "Double-height entrance with a sweeping twin staircase." },
  { title: "Courtyard pool", text: "The pool sits at the heart of the house, glass on every side." },
  { title: "Open living", text: "Living, family lounge and kitchen flow into one bright space." },
  { title: "Games room & bar", text: "Snooker, table tennis and a backlit bar on the lower level." },
  { title: "Terraced gardens", text: "Stepped lawns, garden lounge and outdoor dining." },
];

/* ───────────────────────── units (SAMPLE DATA) ─────────────────────────
 * The client has not sent plans, prices or a site plan yet. As asked, the Onyx team made sample units so the
 * project works end to end: 8 estates of this villa design on one private lane, 2 types. Rooms come from the renders;
 * the plot size (≈ 61 × 66 m ≈ 10 Kanal) from the 3D model. Replace everything below when the real data arrives.
 */

export const ONYX_VILLA_SAMPLE = true;
const room = (name: string, sqft: number, kind: PlanRoom["kind"]): PlanRoom => ({ name, sqft, kind });

const groundRooms = (grand: boolean): PlanRoom[] => [
  room("Car Porch", 900, "porch"),
  room("Grand Foyer", 640, "living"),
  room("Living Room", 820, "living"),
  room("Family Lounge", 760, "living"),
  room("Dining", 520, "dining"),
  room("Kitchen", 460, "kitchen"),
  room("Courtyard Pool", 1400, "outdoor"),
  room("Twin Staircase", 300, "stair"),
  room("Guest Bedroom", 380, "bed"),
  room("Guest Bath", 110, "bath"),
  room("Powder Room", 60, "bath"),
  room("Servant Quarter", 160, "service"),
  ...(grand ? [room("Glass Dining Pavilion", 420, "dining")] : []),
  room("Garden Terrace", 2600, "outdoor"),
];
const firstRooms = (grand: boolean): PlanRoom[] => [
  room("Master Bedroom", 620, "bed"),
  room("Master Bath + Dress", 320, "bath"),
  room("Bedroom 3", 360, "bed"),
  room("Bath 3", 90, "bath"),
  room("Bedroom 4", 360, "bed"),
  room("Bath 4", 90, "bath"),
  room("Bedroom 5", 340, "bed"),
  room("Bath 5", 90, "bath"),
  room("Bedroom 6", 320, "bed"),
  room("Bath 6", 90, "bath"),
  ...(grand ? [room("Bedroom 7", 320, "bed"), room("Bath 7", 90, "bath"), room("Home Theatre", 380, "living")] : []),
  room("Upper Landing", 420, "living"),
  room("Stairs", 300, "stair"),
  room("Balcony Terrace", 900, "outdoor"),
  room("Store", 60, "service"),
];

function villaType(code: "A" | "B"): VillaPlan {
  const grand = code === "B";
  const ground = groundRooms(grand);
  const first = firstRooms(grand);
  const indoor = (rs: PlanRoom[]) => rs.filter((x) => x.kind !== "outdoor" && x.kind !== "porch").reduce((a, x) => a + x.sqft, 0);
  // + lower level: games room, bar, sitting room, garage (seen in the renders) and walls / circulation
  const coveredSqft = Math.round((indoor(ground) + indoor(first) + (grand ? 3200 : 2800)) * 1.12);
  return {
    id: `ov-type-${code}`,
    code: `OV-${code}`,
    name: grand ? "Courtyard Grand" : "Courtyard",
    style: grand ? "Signature · corner plot" : "Signature",
    size: "10 Kanal",
    marla: 200,
    plot: { w: 200, d: 216 },
    coveredSqft,
    beds: grand ? 7 : 6,
    baths: [...ground, ...first].filter((x) => x.kind === "bath").length,
    price: grand ? 550_000_000 : 480_000_000,
    status: "available",
    ground,
    first,
    highlights: grand
      ? ["Corner plot", "Glass dining pavilion", "Home theatre", "Lower level: games room, bar, garage"]
      : ["Courtyard pool", "Twin staircase", "Lower level: games room, bar, garage"],
  };
}

export const ONYX_VILLA_TYPES = { A: villaType("A"), B: villaType("B") } as const;

/** [estate no., type, status, x %, y %] — positions on the drawn site plan (two rows along a private lane). */
const ESTATES: [number, "A" | "B", UnitStatus, number, number][] = [
  [1, "B", "sold", 14, 22], [2, "A", "available", 38, 22], [3, "A", "reserved", 62, 22], [4, "B", "available", 86, 22],
  [5, "B", "available", 14, 78], [6, "A", "available", 38, 78], [7, "A", "sold", 62, 78], [8, "B", "reserved", 86, 78],
];
const FACING = ["S", "S", "S", "S", "N", "N", "N", "N"];

export const ONYX_VILLA_ESTATES = ESTATES.map(([n, type, status, x, y]) => ({ n, type, status, x, y, code: `E.1.${String(n).padStart(2, "0")}` }));

export const onyxVillaUnits: Unit[] = ONYX_VILLA_ESTATES.map((e, i) => {
  const t = ONYX_VILLA_TYPES[e.type];
  return {
    id: `${ONYX_VILLA_ID}:${e.code}`,
    projectId: ONYX_VILLA_ID,
    code: e.code,
    building: "E",
    floor: 1,
    rooms: t.beds,
    area: Math.round((t.coveredSqft / 10.7639) * 10) / 10,
    terrace: Math.round(((t.ground.find((r) => r.name === "Garden Terrace")?.sqft ?? 0) / 10.7639) * 10) / 10,
    price: e.status === "sold" ? null : t.price + (i % 2) * 10_000_000,
    status: e.status,
    orientation: FACING[i],
    type: `OV-${e.type}`,
  };
});
