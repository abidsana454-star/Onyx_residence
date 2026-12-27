import type { MemProject } from "../admin/inventory.js";
import { defaultFloors } from "../admin/inventory.js";
import type { SeedProject } from "../auth/store.js";

/**
 * Child projects of Onyx Residences that belong to real clients — each under its OWN company (organisation),
 * so a client's members only ever see their own project. The Onyx team (SUPER_ADMIN) sees them all.
 *
 * Magnolia Trace Townhomes (Alexandria, Louisiana): 65 single-storey homes in 15 terraces (A–O), Plan A (3 bed) and
 * Plan B (2 bed). Same homes as web/src/data/magnolia.ts. Status "available", no prices yet (client hasn't sent them).
 * Starts as a DRAFT: nothing is public until an admin publishes it (Project settings → Publish).
 */
export const MAGNOLIA = {
  id: "magnolia-trace",
  slug: "magnolia-trace",
  name: "Magnolia Trace",
  city: "Alexandria, LA",
  tagline: "65 single-storey townhomes · Plan A 3 bed · Plan B 2 bed",
  heroImageUrl: "/projects/magnolia/aerial-north.webp",
  floors: 1,
  published: false,
  currency: "USD",
  organization: { id: "org_magnolia", name: "Magnolia Trace (client)", slug: "magnolia-trace" },
} satisfies SeedProject;

const SQFT = 10.7639;
const TYPES = {
  A: { name: "Plan A", bedrooms: 3, bathrooms: 2, livingSqft: 1124, porchSqft: 69, plan: "/floor-plans/magnolia/unit-a.webp", desc: "3 bedrooms · 2 bathrooms · 1,124 sq ft living · 1,459 sq ft total with garage and porch" },
  B: { name: "Plan B", bedrooms: 2, bathrooms: 2, livingSqft: 1101, porchSqft: 111, plan: "/floor-plans/magnolia/unit-b.webp", desc: "2 bedrooms · 2 bathrooms · 1,101 sq ft living · 1,489 sq ft total with garage and porch" },
} as const;

/** [home number, terrace letter, plan] — the 250251 site plan */
const HOMES: [number, string, "A" | "B"][] = [
  [1, "A", "A"], [2, "A", "B"], [3, "A", "B"], [4, "A", "A"], [5, "B", "A"], [6, "B", "B"], [7, "B", "B"], [8, "B", "A"],
  [9, "C", "A"], [10, "C", "B"], [11, "C", "B"], [12, "C", "A"], [13, "D", "A"], [14, "D", "B"], [15, "D", "B"], [16, "D", "A"],
  [17, "E", "A"], [18, "E", "B"], [19, "E", "B"], [20, "E", "A"], [21, "F", "A"], [22, "F", "B"], [23, "F", "B"], [24, "F", "B"],
  [25, "F", "A"], [26, "G", "A"], [27, "G", "B"], [28, "G", "B"], [29, "G", "B"], [30, "G", "A"], [31, "H", "A"], [32, "H", "B"],
  [33, "H", "B"], [34, "H", "A"], [35, "I", "A"], [36, "I", "B"], [37, "I", "B"], [38, "I", "A"], [39, "J", "A"], [40, "J", "B"],
  [41, "J", "B"], [42, "J", "A"], [43, "K", "A"], [44, "K", "B"], [45, "K", "B"], [46, "K", "B"], [47, "K", "A"], [48, "L", "A"],
  [49, "L", "B"], [50, "L", "B"], [51, "L", "A"], [52, "M", "A"], [53, "M", "B"], [54, "M", "B"], [55, "M", "A"], [56, "N", "A"],
  [57, "N", "B"], [58, "N", "B"], [59, "N", "B"], [60, "N", "A"], [61, "O", "A"], [62, "O", "B"], [63, "O", "B"], [64, "O", "B"],
  [65, "O", "A"],
];

export function magnoliaInventory(): MemProject {
  const now = new Date().toISOString();
  const terraces = [...new Set(HOMES.map(([, t]) => t))];
  return {
    sections: terraces.map((t, i) => ({ id: `mt-sec-${t}`, name: t, sortOrder: i, floors: defaultFloors(1) })),
    types: (["A", "B"] as const).map((k, i) => ({
      id: `mt-type-${k}`, code: k, name: TYPES[k].name, rooms: TYPES[k].bedrooms, bathrooms: TYPES[k].bathrooms,
      area: Math.round((TYPES[k].livingSqft / SQFT) * 10) / 10, description: TYPES[k].desc, imageUrl: null, sortOrder: i,
      plans: [{ id: `mt-plan-${k}`, kind: "FLOOR_PLAN" as const, title: `${TYPES[k].name} floor plan`, url: TYPES[k].plan, sortOrder: 0 }],
    })),
    units: HOMES.map(([n, t, k]) => ({
      id: `mt-unit-${n}`, code: `${t}.1.${String(n).padStart(2, "0")}`, sectionId: `mt-sec-${t}`, floor: 1, rooms: TYPES[k].bedrooms,
      area: Math.round((TYPES[k].livingSqft / SQFT) * 10) / 10, terrace: Math.round((TYPES[k].porchSqft / SQFT) * 10) / 10,
      price: null, status: "available" as const, orientation: "—", typeId: `mt-type-${k}`, updatedAt: now,
    })),
  };
}

/** All client child projects + their starting inventory (memory mode). Add the next client here or create it in the admin panel. */
export const CLIENT_PROJECTS: { project: SeedProject; inventory: () => MemProject }[] = [{ project: MAGNOLIA, inventory: magnoliaInventory }];
