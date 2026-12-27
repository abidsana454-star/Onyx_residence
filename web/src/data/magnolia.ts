import type { Project } from "./projects";
import type { Unit } from "./units";

/**
 * Magnolia Trace Townhomes (Alexandria, Louisiana) — bundled with the app (no upload needed).
 * Sources from Onyx Renders: site model (GLB), DSLD floor plans (Unit A / Unit B), 250251 site plan.
 * 65 single-storey homes in 15 terraces (A–O). Pictures/model live in web/public (client files, not in git).
 * Status and prices are not known yet → "available", price on request. Replace when the client sends them.
 */
export const MAGNOLIA_ID = "magnolia-trace";

export const MAGNOLIA_TYPES = {
  A: { name: "Plan A", bedrooms: 3, bathrooms: 2, livingSqft: 1124, totalSqft: 1459, porchSqft: 69, garageSqft: 266, plan: "/floor-plans/magnolia/unit-a.webp" },
  B: { name: "Plan B", bedrooms: 2, bathrooms: 2, livingSqft: 1101, totalSqft: 1489, porchSqft: 111, garageSqft: 277, plan: "/floor-plans/magnolia/unit-b.webp" },
} as const;

export const MAGNOLIA_PROJECT: Project = {
  id: MAGNOLIA_ID,
  clientPage: "/magnolia-trace",
  name: "Magnolia Trace",
  city: "Alexandria, LA",
  tagline: "65 single-storey townhomes · Plan A 3 bed · Plan B 2 bed",
  image: "/projects/magnolia/aerial-north-960.webp",
  floors: 1,
  updatedAt: Date.UTC(2026, 11, 3),
  bundled: true,
  onyxTeamOnly: true,
  visibility: "PUBLIC",
  // with its setting (streets, trees, lawn, hills) + camera angles — tools/villa-surroundings/site.mjs; plain: magnolia-trace-site.glb
  model: "/models/magnolia-trace-setting.glb",
  plans: [
    { id: "mt-plan-a", title: "Plan A — 3 bed · 1,124 sq ft", for: ["A"], order: 0, contentType: "image/webp", url: "/floor-plans/magnolia/unit-a.webp" },
    { id: "mt-plan-b", title: "Plan B — 2 bed · 1,101 sq ft", for: ["B"], order: 1, contentType: "image/webp", url: "/floor-plans/magnolia/unit-b.webp" },
  ],
  hotspots: [{"id": "mt-A", "label": "A", "building": "A", "x": 6.37, "y": 17.76}, {"id": "mt-B", "label": "B", "building": "B", "x": 18.31, "y": 22.17}, {"id": "mt-C", "label": "C", "building": "C", "x": 25.59, "y": 26.02}, {"id": "mt-D", "label": "D", "building": "D", "x": 37.34, "y": 33.25}, {"id": "mt-E", "label": "E", "building": "E", "x": 44.36, "y": 37.24}, {"id": "mt-F", "label": "F", "building": "F", "x": 56.52, "y": 41.24}, {"id": "mt-G", "label": "G", "building": "G", "x": 66.56, "y": 55.12}, {"id": "mt-H", "label": "H", "building": "H", "x": 78.78, "y": 62.38}, {"id": "mt-I", "label": "I", "building": "I", "x": 88.55, "y": 91.18}, {"id": "mt-J", "label": "J", "building": "J", "x": 74.69, "y": 86.8}, {"id": "mt-K", "label": "K", "building": "K", "x": 62.53, "y": 79.67}, {"id": "mt-L", "label": "L", "building": "L", "x": 46.46, "y": 70.5}, {"id": "mt-M", "label": "M", "building": "M", "x": 35.54, "y": 64.4}, {"id": "mt-N", "label": "N", "building": "N", "x": 23.43, "y": 57.38}, {"id": "mt-O", "label": "O", "building": "O", "x": 9.92, "y": 49.71}],
};

/** [home number, terrace letter, plan type, end of terrace] */
const HOMES: [number, string, "A" | "B", 0 | 1][] = [[1, "A", "A", 1], [2, "A", "B", 0], [3, "A", "B", 0], [4, "A", "A", 1], [5, "B", "A", 1], [6, "B", "B", 0], [7, "B", "B", 0], [8, "B", "A", 1], [9, "C", "A", 1], [10, "C", "B", 0], [11, "C", "B", 0], [12, "C", "A", 1], [13, "D", "A", 1], [14, "D", "B", 0], [15, "D", "B", 0], [16, "D", "A", 1], [17, "E", "A", 1], [18, "E", "B", 0], [19, "E", "B", 0], [20, "E", "A", 1], [21, "F", "A", 1], [22, "F", "B", 0], [23, "F", "B", 0], [24, "F", "B", 0], [25, "F", "A", 1], [26, "G", "A", 1], [27, "G", "B", 0], [28, "G", "B", 0], [29, "G", "B", 0], [30, "G", "A", 1], [31, "H", "A", 1], [32, "H", "B", 0], [33, "H", "B", 0], [34, "H", "A", 1], [35, "I", "A", 1], [36, "I", "B", 0], [37, "I", "B", 0], [38, "I", "A", 1], [39, "J", "A", 1], [40, "J", "B", 0], [41, "J", "B", 0], [42, "J", "A", 1], [43, "K", "A", 1], [44, "K", "B", 0], [45, "K", "B", 0], [46, "K", "B", 0], [47, "K", "A", 1], [48, "L", "A", 1], [49, "L", "B", 0], [50, "L", "B", 0], [51, "L", "A", 1], [52, "M", "A", 1], [53, "M", "B", 0], [54, "M", "B", 0], [55, "M", "A", 1], [56, "N", "A", 1], [57, "N", "B", 0], [58, "N", "B", 0], [59, "N", "B", 0], [60, "N", "A", 1], [61, "O", "A", 1], [62, "O", "B", 0], [63, "O", "B", 0], [64, "O", "B", 0], [65, "O", "A", 1]];

const SQFT = 10.7639;
export const magnoliaUnits: Unit[] = HOMES.map(([n, terrace, type]) => {
  const t = MAGNOLIA_TYPES[type];
  const code = `${terrace}.1.${String(n).padStart(2, "0")}`;
  return {
    id: `${MAGNOLIA_ID}:${code}`,
    projectId: MAGNOLIA_ID,
    code,
    building: terrace,
    floor: 1,
    rooms: t.bedrooms,
    area: Math.round((t.livingSqft / SQFT) * 10) / 10,
    terrace: Math.round((t.porchSqft / SQFT) * 10) / 10,
    price: null,
    status: "available",
    orientation: "—",
    type,
  };
});

/** Which plan (A/B) a Magnolia home is. */
export const magnoliaType = (u: Pick<Unit, "projectId" | "type">) => (u.projectId === MAGNOLIA_ID && (u.type === "A" || u.type === "B") ? MAGNOLIA_TYPES[u.type] : null);
