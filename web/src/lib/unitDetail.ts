/**
 * Unit Detail Page (roadmap P5, week 16) — one source of truth for everything the unit page draws:
 * the numbered room schedule (plan badges + legend), unit dimensions, the floor slot (floor key plan),
 * the site schematic (site key plan) and the facade render. Pure functions → used on the server and in tests.
 */
import type { Unit } from "@/data/units";
import { layoutRooms, UW, UH, type Room } from "@/utils/planLayout";
import { VILLA_PLANS, type PlanRoom, type VillaPlan } from "@/data/villaPlans";
import { DEFAULT_PROJECT, DEFAULT_PROJECT_ID, TOWER, VILLA, VILLA_BLOCKS } from "@/data/projects";

/**
 * Link to the unit's own page (/units/<code>), or null for units of projects added in the editor
 * (those don't have public unit pages yet). Same slug rule as lib/server/units.ts.
 */
export function unitPageHref(u: { code: string; projectId?: string }): string | null {
  if (u.projectId && u.projectId !== DEFAULT_PROJECT_ID) return null;
  return `/units/${u.code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

export const SQFT_PER_M2 = 10.7639;

/* ------------------------------------------------------------------ rooms */

export type ScheduleRoom = {
  /** Number drawn on the plan and in the legend (1-based, unique per unit). */
  no: number;
  name: string;
  /** Area in m² (one decimal). */
  m2: number;
  kind: "living" | "kitchen" | "bedroom" | "bath" | "outdoor" | "service" | "stair" | "dining" | "porch";
  /** Plan floor for multi-storey homes ("ground" | "first"); apartments: "unit". */
  level: "unit" | "ground" | "first";
  /** Apartment rooms: rectangle in plan coordinates (same space as layoutRooms / UW×UH). */
  rect?: { x: number; y: number; w: number; h: number };
};

export type RoomSchedule = {
  rooms: ScheduleRoom[];
  /** Indoor total (m²) — equals unit.area for apartments. */
  indoor: number;
  outdoor: number;
  villa: VillaPlan | null;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function villaPlanFor(unit: Pick<Unit, "building" | "code">): VillaPlan | null {
  if (unit.building !== VILLA.code) return null;
  return VILLA_PLANS.find((p) => p.code === unit.code) ?? null;
}

const roomName = (r: Room, beds: number) =>
  r.key === "bedroom" ? `Bedroom ${r.n ?? 1}` : r.key === "bath" ? "Bathroom" : r.key === "kitchen" ? "Kitchen" : beds > 0 ? "Living + kitchen" : "Living";

/**
 * Numbered rooms with areas. Apartments: the procedural layout scaled so the rooms add up to the unit's indoor
 * area exactly (rounding error goes to the largest room) + the terrace. Villas: the real room programme
 * (ground then first floor), sq ft → m².
 */
export function roomSchedule(unit: Unit): RoomSchedule {
  const villa = villaPlanFor(unit);
  if (villa) {
    const kindOf = (k: PlanRoom["kind"]): ScheduleRoom["kind"] => (k === "bed" ? "bedroom" : k);
    let no = 0;
    const rooms: ScheduleRoom[] = [];
    for (const level of ["ground", "first"] as const)
      for (const r of villa[level]) rooms.push({ no: ++no, name: r.name, m2: round1(r.sqft / SQFT_PER_M2), kind: kindOf(r.kind), level });
    const outdoorKinds = new Set(["outdoor", "porch"]);
    const indoor = round1(rooms.filter((r) => !outdoorKinds.has(r.kind)).reduce((s, r) => s + r.m2, 0));
    return { rooms, indoor, outdoor: round1(rooms.filter((r) => outdoorKinds.has(r.kind)).reduce((s, r) => s + r.m2, 0)), villa };
  }

  const layout = layoutRooms(unit.rooms);
  const beds = Math.max(unit.rooms - 1, 0);
  const k = unit.area / (UW * UH); // m² per plan unit²
  // order: living first, then bedrooms, kitchen, bath (reads like a sales sheet)
  const order = (r: Room) => (r.key === "living" ? 0 : r.key === "bedroom" ? 1 + (r.n ?? 0) / 10 : r.key === "kitchen" ? 2 : 3);
  const sorted = [...layout].sort((a, b) => order(a) - order(b));
  const rooms: ScheduleRoom[] = sorted.map((r, i) => ({
    no: i + 1,
    name: roomName(r, beds),
    m2: round1(r.w * r.h * k),
    kind: r.key,
    level: "unit",
    rect: { x: r.x, y: r.y, w: r.w, h: r.h },
  }));
  // make the legend add up to the advertised area (no "where did 0.2 m² go?" questions)
  const diff = round1(unit.area - rooms.reduce((s, r) => s + r.m2, 0));
  if (diff !== 0) {
    const big = rooms.reduce((a, b) => (b.m2 > a.m2 ? b : a));
    big.m2 = round1(big.m2 + diff);
  }
  if (unit.terrace > 0) rooms.push({ no: rooms.length + 1, name: "Terrace", m2: round1(unit.terrace), kind: "outdoor", level: "unit", rect: { x: 16, y: UH, w: UW - 32, h: TERRACE_H } });
  return { rooms, indoor: round1(unit.area), outdoor: round1(unit.terrace), villa: null };
}

/** Terrace strip depth in plan units (drawn under the unit). */
export const TERRACE_H = 56;

/** Approximate outer dimensions (m) of an apartment, from its area and the plan proportions. */
export function unitDims(unit: Unit): { w: number; d: number } {
  const w = Math.sqrt((unit.area * UW) / UH);
  return { w: round1(w), d: round1(unit.area / w) };
}

/* ------------------------------------------------------------------ floor key plan */

/** Position of the unit on its floor: index among the floor's units sorted by code (same rule as the Floor plans page). */
export function floorSlot(unit: Unit, all: Unit[]): { index: number; count: number; codes: string[] } {
  const codes = all
    .filter((u) => u.building === unit.building && u.floor === unit.floor && (u.projectId ?? null) === (unit.projectId ?? null))
    .map((u) => u.code)
    .sort((a, b) => a.localeCompare(b));
  return { index: Math.max(0, codes.indexOf(unit.code)), count: Math.max(1, codes.length), codes };
}

/* ------------------------------------------------------------------ site key plan */

export type SiteItem = { code: string; label: string; x: number; y: number; w: number; h: number; round?: boolean; context?: boolean };
export type SitePlan = { name: string; items: SiteItem[]; water?: boolean };

/** Building names for headings ("Pine Residences A", "Onyx Tower", "Building C"). */
export function buildingName(code: string) {
  if (code === TOWER.code) return TOWER.name;
  if (code === VILLA.code) return VILLA.name;
  const block = VILLA_BLOCKS.find((b) => b.code === code);
  return block ? block.name : `Building ${code}`;
}

/** Schematic of the site the unit's section (building) belongs to, in a 100 × 64 box. */
export function sitePlanFor(building: string): SitePlan {
  const arc = (codes: string[], cx: number, cy: number, r: number, w: number, h: number): SiteItem[] => {
    const angles = [-1.75, -0.88, 0, 0.88, 1.75];
    return codes.map((code, i) => ({
      code,
      label: code,
      x: cx + Math.sin(angles[i]) * r * 1.45 - w / 2,
      y: cy - Math.cos(angles[i]) * r - h / 2,
      w,
      h,
    }));
  };
  if (building === TOWER.code) {
    // the tower with the 5 short demo blocks round it (context only) and the lake ring
    return {
      name: TOWER.name,
      water: true,
      items: [
        { code: TOWER.code, label: TOWER.code, x: 44, y: 26, w: 12, h: 12 },
        ...arc(["", "", "", "", ""], 50, 32, 17, 10, 5).map((it) => ({ ...it, label: "", context: true })),
      ],
    };
  }
  if (building === VILLA.code || VILLA_BLOCKS.some((b) => b.code === building)) {
    return {
      name: VILLA.name,
      items: [
        { code: VILLA.code, label: VILLA.code, x: 43, y: 34, w: 14, h: 11 },
        ...arc(VILLA_BLOCKS.map((b) => b.code), 50, 40, 22, 13, 6),
      ],
    };
  }
  // masterplan: hotspot positions (% of the aerial) → schematic blocks
  const items: SiteItem[] = DEFAULT_PROJECT.hotspots.map((h) => {
    const big = h.building === "M";
    const w = big ? 16 : 11, hgt = big ? 11 : 7;
    return { code: h.building, label: h.label, x: h.x - w / 2, y: (h.y / 100) * 64 - hgt / 2, w, h: hgt };
  });
  return { name: "Masterplan", items };
}

/* ------------------------------------------------------------------ compass */

/** Facing direction → degrees clockwise from north. */
export const ORIENT_DEG: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
export const ORIENT_NAME: Record<string, string> = {
  N: "North", NE: "North-east", E: "East", SE: "South-east", S: "South", SW: "South-west", W: "West", NW: "North-west",
};

/* ------------------------------------------------------------------ facade */

/** Rendered turntable that shows this building (null = only on the masterplan aerial). */
export function facadeRenderFor(building: string): { dir: string; title: string } | null {
  if (building === TOWER.code) return { dir: TOWER.renders, title: TOWER.name };
  if (building === VILLA.code || VILLA_BLOCKS.some((b) => b.code === building)) return { dir: VILLA.renders, title: VILLA.name };
  return null;
}

/* ------------------------------------------------------------------ similar units (P5 day 101) */

export type Similar = { unit: Unit; score: number; reasons: string[] };

/**
 * 3–4 similar homes a buyer would compare: available only, same kind (villa ↔ villa, apartment ↔ apartment),
 * scored by same rooms, size within ±15 %, price within ±20 %, same building, nearby floor, same orientation.
 * Each pick carries the reasons shown on its card ("Same size", "Same building", …).
 */
export function similarUnits(unit: Unit, all: Unit[], n = 4): Similar[] {
  const villa = unit.building === VILLA.code;
  const pool = all.filter(
    (u) => u.id !== unit.id && u.status === "available" && (u.building === VILLA.code) === villa && (u.projectId ?? null) === (unit.projectId ?? null)
  );
  const scored = pool.map((u) => {
    const reasons: string[] = [];
    let score = 0;
    if (u.rooms === unit.rooms) {
      score += 40;
      reasons.push(villa ? `${u.rooms} bedrooms too` : `${u.rooms} ${u.rooms === 1 ? "room" : "rooms"} too`);
    } else if (Math.abs(u.rooms - unit.rooms) === 1) score += 12;
    const da = Math.abs(u.area - unit.area) / unit.area;
    if (da <= 0.15) {
      score += 25 * (1 - da / 0.15);
      reasons.push(da <= 0.05 ? "Same size" : "Similar size");
    }
    if (u.price && unit.price) {
      const dp = Math.abs(u.price - unit.price) / unit.price;
      if (dp <= 0.2) {
        score += 20 * (1 - dp / 0.2);
        reasons.push(u.price < unit.price ? "Lower price" : "Similar price");
      }
    }
    if (u.building === unit.building) {
      score += 10;
      reasons.push("Same building");
    }
    if (!villa) score += Math.max(0, 6 - Math.abs(u.floor - unit.floor));
    if (u.orientation === unit.orientation) {
      score += 4;
      reasons.push(`Also faces ${u.orientation}`);
    }
    return { unit: u, score, reasons: reasons.slice(0, 3) };
  });
  const ranked = scored.sort((a, b) => b.score - a.score || a.unit.code.localeCompare(b.unit.code));
  const picks = ranked.filter((s) => s.score >= 30).slice(0, n);
  if (picks.length >= 3) return picks;
  // Few close matches (e.g. villas range from 5 Marla to 2 Kanal): top up with the nearest homes by size,
  // within ±1 room and ±35 % area, so the buyer still sees 3 sensible alternatives.
  const extra = ranked
    .filter((s) => !picks.includes(s) && Math.abs(s.unit.rooms - unit.rooms) <= 1 && Math.abs(s.unit.area - unit.area) / unit.area <= 0.35)
    .sort((a, b) => Math.abs(a.unit.area - unit.area) - Math.abs(b.unit.area - unit.area))
    .slice(0, 3 - picks.length)
    .map((s) => ({ ...s, reasons: s.reasons.length ? s.reasons : [s.unit.area > unit.area ? "A little larger" : "A little smaller"] }));
  const out = [...picks, ...extra];
  if (out.length >= 3) return out;
  // Still short (smallest / largest homes of a wide range): the nearest available sizes of the same kind.
  const nearest = ranked
    .filter((s) => !out.includes(s) && Math.abs(s.unit.rooms - unit.rooms) <= 1)
    .sort((a, b) => Math.abs(a.unit.area - unit.area) - Math.abs(b.unit.area - unit.area))
    .slice(0, 3 - out.length)
    .map((s) => {
      const d = Math.round((s.unit.area - unit.area) * SQFT_PER_M2);
      return { ...s, reasons: [d >= 0 ? `Next size up · +${d.toLocaleString("en-US")} sq ft` : `Next size down · ${d.toLocaleString("en-US")} sq ft`] };
    });
  return [...out, ...nearest];
}
