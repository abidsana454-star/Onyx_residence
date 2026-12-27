import { layoutRooms, UW, UH } from "@/utils/planLayout";
import type { Unit } from "@/data/units";
import { cn } from "@/utils/cn";
import { magnoliaType } from "@/data/magnolia";

const FILL = { available: "#123a2f", reserved: "#3b2d12", sold: "#3d1d21" } as const;

/**
 * Small, label-free floor plan of ONE unit (same procedural layout as the Floor plans page).
 * Used in the masterplan popup so every pin shows a real plan of the unit.
 */
export function UnitPlanMini({ unit, className }: { unit: Unit; className?: string }) {
  // projects with real drawings (Magnolia Trace): show the builder's plan, not the procedural one
  const real = magnoliaType(unit);
  if (real)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- static plan drawing
      <img src={real.plan} alt={`${unit.code} · ${real.name} floor plan`} className={cn("block h-full w-full rounded bg-white object-contain p-1", className)} loading="lazy" />
    );
  const rooms = layoutRooms(unit.rooms);
  const T = 56; // terrace strip
  const pad = 14;
  return (
    <svg
      viewBox={`${-pad} ${-pad} ${UW + pad * 2} ${UH + T + pad * 2}`}
      className={cn("block h-full w-full", className)}
      role="img"
      aria-label={`${unit.code} floor plan`}
    >
      <rect x={16} y={UH} width={UW - 32} height={T} fill="#142a50" stroke="#3B8BF0" strokeWidth={3} strokeDasharray="10 7" />
      <rect x={0} y={0} width={UW} height={UH} fill={FILL[unit.status]} />
      {rooms.map((r, i) => (
        <g key={i}>
          <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={r.key === "bath" ? "#9dd0d6" : "transparent"} fillOpacity={0.1} stroke="#5f6b82" strokeWidth={3} />
          {r.y === 0 && <line x1={r.x + r.w * 0.25} x2={r.x + r.w * 0.75} y1={r.y} y2={r.y} stroke="#3B8BF0" strokeWidth={9} />}
          {Math.round(r.y + r.h) === UH && <line x1={r.x + r.w * 0.2} x2={r.x + r.w * 0.8} y1={r.y + r.h} y2={r.y + r.h} stroke="#3B8BF0" strokeWidth={9} />}
          {r.key === "bath" && <rect x={r.x + 14} y={r.y + 14} width={Math.min(r.w - 28, 40)} height={Math.min(r.h - 28, 70)} rx={12} fill="none" stroke="#465069" strokeWidth={3} />}
          {r.key === "kitchen" && <rect x={r.x + 12} y={r.y + 12} width={r.w - 24} height={18} fill="none" stroke="#465069" strokeWidth={3} />}
        </g>
      ))}
      <rect x={0} y={0} width={UW} height={UH} fill="none" stroke="#97a3b8" strokeWidth={8} />
    </svg>
  );
}
