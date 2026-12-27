import Link from "next/link";
import type { Unit } from "@/data/units";
import type { FacadeShot } from "@/lib/server/facade";
import { buildingName, floorSlot } from "@/lib/unitDetail";

/**
 * Facade with this unit highlighted (P5 day 95). Rendered buildings (tower, villa estate): the turntable frame
 * where the unit's floor is seen best, with that floor outlined. Masterplan buildings: a drawn front elevation
 * with the unit filled. Pure server markup — no 3D engine on the unit page.
 */
export function FacadeView({ unit, shot, all }: { unit: Unit; shot: FacadeShot | null; all: Unit[] }) {
  const floorText = unit.building === "V" ? "this villa" : `floor ${unit.floor}`;
  if (shot) {
    return (
      <figure data-facade="render" data-frame={shot.frame}>
        <div className="relative overflow-hidden rounded-xl bg-canvas" style={{ aspectRatio: String(shot.aspect) }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot.src} srcSet={shot.srcSet} sizes="(min-width: 1024px) 55vw, 100vw" alt={`${shot.title} — ${buildingName(unit.building)}, ${floorText} highlighted`} className="absolute inset-0 h-full w-full object-cover" />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <defs>
              <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="0.5" />
              </filter>
            </defs>
            {shot.polys.map((p, i) => (
              <polygon key={`g${i}`} points={p.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="#9dd0d6" strokeWidth={0.9} vectorEffect="non-scaling-stroke" filter="url(#glow)" opacity={0.9} />
            ))}
            {shot.polys.map((p, i) => (
              <polygon key={i} data-facade-floor points={p.map(([x, y]) => `${x},${y}`).join(" ")} fill="rgb(74 149 159 / 0.45)" stroke="#e8fbfd" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          <span className="absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-[12px] font-semibold text-white backdrop-blur">
            {unit.code} · {floorText}
          </span>
        </div>
        <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-500">
          <span>
            {shot.title} · best view of {floorText} (angle {Math.round((shot.frame / shot.frames) * 360)}°)
          </span>
          <Link href="/masterplan" className="font-semibold text-accent-300 hover:text-accent-200">
            Rotate on the masterplan →
          </Link>
        </figcaption>
      </figure>
    );
  }
  return <ElevationView unit={unit} all={all} />;
}

/**
 * Masterplan buildings have no per-floor render, so their facade is a drawn front elevation: every floor and
 * every unit of the building (same left/right order as the floor key plan), this unit filled.
 */
function ElevationView({ unit, all }: { unit: Unit; all: Unit[] }) {
  const mine = all.filter((u) => u.building === unit.building && (u.projectId ?? null) === (unit.projectId ?? null));
  const floors = Math.max(1, ...mine.map((u) => u.floor));
  const { index, count } = floorSlot(unit, all);
  const W = 220, FH = 22, roof = 18, base = 14, H = roof + floors * FH + base;
  const left = Math.ceil(count / 2), half = (W - 24) / 2;
  const cellX = (i: number) => (i < left ? 12 + (half / left) * i : 12 + half + (half / (count - left)) * (i - left));
  const cellW = (i: number) => (i < left ? half / left : half / (count - left));
  return (
    <figure data-facade="elevation" data-floor={unit.floor} data-slot={index}>
      <div className="rounded-xl bg-gradient-to-b from-[#0c2226] to-[#132a24] p-4">
        <svg viewBox={`-30 -8 ${W + 60} ${H + 16}`} className="mx-auto block h-auto max-h-[460px] w-full" role="img" aria-label={`${buildingName(unit.building)} front elevation, floor ${unit.floor} unit ${unit.code} highlighted`}>
          <rect x={-30} y={H - base + 2} width={W + 60} height={base} fill="#1f3a2a" />
          <path d={`M4 ${roof} L${W / 2} 2 L${W - 4} ${roof} Z`} fill="#2c3c3f" stroke="#435558" />
          <rect x={6} y={roof} width={W - 12} height={floors * FH} fill="#1c2a2d" stroke="#5a6e71" strokeWidth={1.2} />
          {Array.from({ length: floors }, (_, k) => {
            const f = floors - k, y = roof + k * FH, on = f === unit.floor;
            return (
              <g key={f} data-elev-floor={f}>
                <line x1={6} x2={W - 6} y1={y + FH} y2={y + FH} stroke="#2c3c3f" strokeWidth={0.8} />
                <text x={-6} y={y + FH / 2} dy="0.35em" textAnchor="end" fontSize={8} fill={on ? "#9dd0d6" : "#5a6e71"} fontWeight={on ? 700 : 400}>
                  {f}
                </text>
                {Array.from({ length: count }, (_, i) => {
                  const hit = on && i === index;
                  return (
                    <g key={i} data-elev-cell={hit ? "on" : undefined}>
                      <rect x={cellX(i) + 2} y={y + 3} width={cellW(i) - 4} height={FH - 6} rx={1} fill={hit ? "#4a959f" : on ? "#22393d" : "#16272a"} stroke={hit ? "#e8fbfd" : "none"} strokeWidth={1.4} />
                      {Array.from({ length: 3 }, (_, w) => (
                        <rect key={w} x={cellX(i) + 6 + ((cellW(i) - 12) / 3) * w} y={y + 6} width={(cellW(i) - 12) / 3 - 3} height={FH - 12} fill={hit ? "#bff0f4" : "#2a4448"} opacity={hit ? 0.9 : 0.6} />
                      ))}
                    </g>
                  );
                })}
              </g>
            );
          })}
          <rect x={W / 2 - 9} y={roof + floors * FH} width={18} height={base - 2} fill="#0b1719" stroke="#5a6e71" />
        </svg>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-500">
        <span>
          {buildingName(unit.building)} · front elevation · {unit.code} on floor {unit.floor}
        </span>
        <Link href="/masterplan" className="font-semibold text-accent-300 hover:text-accent-200">
          Open the 3D site →
        </Link>
      </figcaption>
    </figure>
  );
}
