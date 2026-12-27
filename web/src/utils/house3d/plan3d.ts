import { layoutRooms, UW, UH, type Room } from "@/utils/planLayout";
import type { Unit, UnitStatus } from "@/data/units";
import { formatArea } from "@/lib/format";

/**
 * Floor plan of ONE storey (two units around a stair/lift core) — the same geometry the
 * Floor plans page uses, but drawn onto a canvas so it can be mapped onto the 3D floor slab.
 */
const PY = 50;
const TERR_H = 56;
const SLOTS = [
  { x: 40, mirror: false },
  { x: 440, mirror: true },
];
const CORE = { x: 360, y: PY, w: 80, h: UH };

/** Crop rectangle (plan space) that is stretched over the building footprint. */
export const PLAN = { x: 20, y: 40, w: 760, h: 364 };
export const PLAN_ASPECT = PLAN.w / PLAN.h;

export type PlanRoom = { unit: Unit; room: Room; x: number; y: number; w: number; h: number };
export type PlanData = { slots: { unit: Unit; x: number; mirror: boolean }[]; rooms: PlanRoom[] };
export type RoomLabels = { living: string; kitchen: string; bedroom: string; bath: string; terrace: string; core: string };

export function buildPlan(units: Unit[]): PlanData {
  const sorted = [...units].sort((a, b) => a.code.localeCompare(b.code)).slice(0, 2);
  const slots: PlanData["slots"] = [];
  const rooms: PlanRoom[] = [];
  sorted.forEach((unit, i) => {
    const s = SLOTS[i];
    slots.push({ unit, x: s.x, mirror: s.mirror });
    for (const r of layoutRooms(unit.rooms)) {
      const rx = s.mirror ? s.x + (UW - r.x - r.w) : s.x + r.x;
      rooms.push({ unit, room: r, x: rx, y: PY + r.y, w: r.w, h: r.h });
    }
  });
  return { slots, rooms };
}

export function hitRoom(plan: PlanData, px: number, py: number): PlanRoom | null {
  // smallest room first so nested/adjacent rooms resolve predictably
  for (const r of plan.rooms) if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return r;
  return null;
}

export function roomName(r: Room, unit: Unit, l: RoomLabels): string {
  return r.key === "bedroom" ? `${l.bedroom}${unit.rooms > 2 ? ` ${r.n}` : ""}` : l[r.key];
}
export const roomArea = (pr: PlanRoom) => Math.round((pr.unit.area * pr.room.w * pr.room.h) / (UW * UH));

const FILL: Record<UnitStatus, string> = { available: "#EAF7F0", reserved: "#FDF5E6", sold: "#FBEDEB" };
const STROKE: Record<UnitStatus, string> = { available: "#2F9E6B", reserved: "#D99A22", sold: "#C9473F" };

export function drawPlan(
  canvas: HTMLCanvasElement,
  plan: PlanData,
  o: { hover: PlanRoom | null; selectedUnitId: string | null; labels: RoomLabels }
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const k = canvas.width / PLAN.w;
  ctx.setTransform(k, 0, 0, k, -PLAN.x * k, -PLAN.y * k);
  ctx.fillStyle = "#F7F9FC";
  ctx.fillRect(PLAN.x, PLAN.y, PLAN.w, PLAN.h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Core (stairs + lift)
  ctx.fillStyle = "#E9EDF2";
  ctx.strokeStyle = "#7A8CA3";
  ctx.lineWidth = 2;
  ctx.fillRect(CORE.x, CORE.y, CORE.w, CORE.h);
  ctx.strokeRect(CORE.x, CORE.y, CORE.w, CORE.h);
  ctx.strokeStyle = "#A9B6C6";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(CORE.x + 10, CORE.y + 20 + i * 12);
    ctx.lineTo(CORE.x + 70, CORE.y + 20 + i * 12);
    ctx.stroke();
  }
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#7A8CA3";
  ctx.strokeRect(CORE.x + 16, CORE.y + 150, 48, 48);
  ctx.fillRect(CORE.x + 16, CORE.y + 150, 48, 48);
  ctx.strokeRect(CORE.x + 16, CORE.y + 150, 48, 48);
  ctx.strokeStyle = "#A9B6C6";
  ctx.beginPath();
  ctx.moveTo(CORE.x + 16, CORE.y + 150);
  ctx.lineTo(CORE.x + 64, CORE.y + 198);
  ctx.moveTo(CORE.x + 64, CORE.y + 150);
  ctx.lineTo(CORE.x + 16, CORE.y + 198);
  ctx.stroke();
  ctx.fillStyle = "#4F6683";
  ctx.font = "600 11px Inter, sans-serif";
  ctx.fillText(o.labels.core, CORE.x + CORE.w / 2, CORE.y + 228);

  for (const { unit, x, mirror } of plan.slots) {
    const rooms = plan.rooms.filter((r) => r.unit.id === unit.id);
    const selected = o.selectedUnitId === unit.id;

    // Terrace
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.fillStyle = "#E3EFFE";
    ctx.strokeStyle = "#3B8BF0";
    ctx.lineWidth = 1.4;
    ctx.fillRect(x + 16, PY + UH, UW - 32, TERR_H);
    ctx.strokeRect(x + 16, PY + UH, UW - 32, TERR_H);
    ctx.restore();
    ctx.fillStyle = "#1550B8";
    ctx.font = "500 14px Inter, sans-serif";
    ctx.fillText(`${o.labels.terrace} · ${formatArea(unit.terrace)}`, x + UW / 2, PY + UH + TERR_H / 2);

    // Base
    ctx.fillStyle = selected ? "#E3EFFE" : FILL[unit.status];
    ctx.fillRect(x, PY, UW, UH);
    if (unit.status === "sold") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, PY, UW, UH);
      ctx.clip();
      ctx.strokeStyle = "rgba(201,71,63,0.18)";
      ctx.lineWidth = 3;
      for (let d = -UH; d < UW + UH; d += 11) {
        ctx.beginPath();
        ctx.moveTo(x + d, PY + UH);
        ctx.lineTo(x + d + UH, PY);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Rooms
    for (const pr of rooms) {
      const hovered = o.hover === pr;
      ctx.fillStyle = hovered ? "rgba(195,160,108,0.55)" : pr.room.key === "bath" ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0)";
      ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
      ctx.strokeStyle = hovered ? "#1E6BE6" : "#7A8CA3";
      ctx.lineWidth = hovered ? 3 : 1.4;
      ctx.strokeRect(pr.x, pr.y, pr.w, pr.h);
      // windows
      ctx.strokeStyle = "#3B8BF0";
      ctx.lineWidth = 4;
      if (pr.room.y === 0) {
        ctx.beginPath();
        ctx.moveTo(pr.x + pr.w * 0.25, pr.y);
        ctx.lineTo(pr.x + pr.w * 0.75, pr.y);
        ctx.stroke();
      }
      if (Math.round(pr.room.y + pr.room.h) === UH) {
        ctx.beginPath();
        ctx.moveTo(pr.x + pr.w * 0.2, pr.y + pr.h);
        ctx.lineTo(pr.x + pr.w * 0.8, pr.y + pr.h);
        ctx.stroke();
      }
      if (pr.room.key === "bath") {
        ctx.strokeStyle = "#A9B6C6";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(pr.x + 10, pr.y + 10, Math.min(pr.w - 20, 34), Math.min(pr.h - 20, 60), 10);
        ctx.stroke();
      }
      if (pr.room.key !== "living") {
        ctx.fillStyle = "#22364F";
        ctx.font = "600 14px Inter, sans-serif";
        const cy = pr.y + pr.h / 2 + (pr.room.key === "bath" ? 18 : 0);
        ctx.fillText(roomName(pr.room, unit, o.labels), pr.x + pr.w / 2, cy - 8);
        ctx.fillStyle = "#7A8CA3";
        ctx.font = "500 12.5px Inter, sans-serif";
        ctx.fillText(`${formatArea(roomArea(pr))}`, pr.x + pr.w / 2, cy + 9);
      }
    }

    // Outline
    ctx.strokeStyle = selected ? "#1E6BE6" : "#344B68";
    ctx.lineWidth = selected ? 5 : 3.5;
    ctx.strokeRect(x, PY, UW, UH);

    // Code + living label
    const living = rooms.find((r) => r.room.key === "living");
    if (living) {
      const lx = living.x + living.w / 2;
      const ly = living.y + living.h / 2;
      ctx.fillStyle = "#0A1430";
      ctx.font = "700 30px Inter, sans-serif";
      ctx.fillText(unit.code, lx, ly - 6);
      ctx.fillStyle = "#4F6683";
      ctx.font = "500 13px Inter, sans-serif";
      ctx.fillText(`${o.labels.living} · ${formatArea(roomArea(living))}`, lx, ly + 22);
      if (o.hover === living) {
        /* hover tint already painted */
      }
    }
    // status dot
    ctx.beginPath();
    ctx.fillStyle = STROKE[unit.status];
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    const dx = mirror ? x + 24 : x + UW - 24;
    ctx.arc(dx, PY + UH - 22, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
