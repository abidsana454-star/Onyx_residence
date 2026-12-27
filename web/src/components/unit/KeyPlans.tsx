import type { Unit } from "@/data/units";
import { ORIENT_DEG, ORIENT_NAME, buildingName, floorSlot, sitePlanFor } from "@/lib/unitDetail";

const FONT = "var(--font-inter), Inter, sans-serif";
const HI = "#4a959f";
const HI_FILL = "#2a6a73";

/**
 * Floor key plan (P5 day 94): the floor plate with its core and every unit on the floor; this unit filled.
 * Cells: left half = first ⌈n/2⌉ units, right half = the rest — for 2 units per floor that is exactly the
 * Floor plans page (left unit, core, right unit).
 */
export function FloorKeyPlan({ unit, all }: { unit: Unit; all: Unit[] }) {
  const { index, count, codes } = floorSlot(unit, all);
  const W = 200, H = 96, core = 26, left = Math.ceil(count / 2), right = count - left;
  const half = (W - core) / 2;
  const cells = codes.map((code, i) => {
    const onLeft = i < left;
    const n = onLeft ? left : right;
    const k = onLeft ? i : i - left;
    return { code, x: onLeft ? 0 : half + core, y: (H / n) * k, w: half, h: H / n };
  });
  return (
    <figure className="min-w-0" data-floor-key data-highlight={codes[index]}>
      <svg viewBox={`-6 -6 ${W + 12} ${H + 12}`} className="block h-auto w-full" role="img" aria-label={`Floor ${unit.floor} key plan, ${unit.code} highlighted (${index + 1} of ${count})`}>
        <rect x={0} y={0} width={W} height={H} fill="#0f2023" stroke="#435558" strokeWidth={1.5} />
        <rect x={half} y={0} width={core} height={H} fill="#1c2a2d" stroke="#435558" strokeWidth={1} />
        {[0.25, 0.5, 0.75].map((t) => (
          <line key={t} x1={half + 5} x2={half + core - 5} y1={H * t} y2={H * t} stroke="#2c3c3f" strokeWidth={1} />
        ))}
        {cells.map((c, i) => {
          const on = i === index;
          return (
            <g key={c.code} data-cell={c.code} data-on={on ? "true" : undefined}>
              <rect x={c.x + 1.5} y={c.y + 1.5} width={c.w - 3} height={c.h - 3} fill={on ? HI_FILL : "#16272a"} stroke={on ? HI : "#2c3c3f"} strokeWidth={on ? 2.5 : 1} />
              <text x={c.x + c.w / 2} y={c.y + c.h / 2} dy="0.35em" textAnchor="middle" fontSize={Math.min(11, c.h / 2.6)} fontWeight={on ? 700 : 500} fill={on ? "#fff" : "#788c8f"} fontFamily={FONT}>
                {c.code.split(".").pop()}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1.5 text-[12px] text-ink-500">
        Floor {unit.floor} · <span className="font-semibold text-ink-800">{unit.code}</span> ({index + 1} of {count})
      </figcaption>
    </figure>
  );
}

/** Site key plan: the site the unit's section (building) is part of, that section highlighted. */
export function SiteKeyPlan({ unit }: { unit: Unit }) {
  const site = sitePlanFor(unit.building);
  return (
    <figure className="min-w-0" data-site-key data-highlight={unit.building}>
      <svg viewBox="-2 -2 104 68" className="block h-auto w-full" role="img" aria-label={`Site key plan, ${buildingName(unit.building)} highlighted`}>
        <rect x={-2} y={-2} width={104} height={68} rx={3} fill="#12251f" />
        {site.water && <ellipse cx={50} cy={32} rx={47} ry={30} fill="none" stroke="#1f5a66" strokeWidth={5} strokeDasharray="250 14" />}
        {site.items.map((it, i) => {
          const on = !it.context && it.code === unit.building;
          return (
            <g key={`${it.code}-${i}`} data-section={it.context ? undefined : it.code} data-on={on ? "true" : undefined}>
              <rect
                x={it.x}
                y={it.y}
                width={it.w}
                height={it.h}
                rx={1}
                fill={on ? HI_FILL : it.context ? "#22302f" : "#1e3236"}
                stroke={on ? "#9dd0d6" : it.context ? "#2c3c3f" : "#435558"}
                strokeWidth={on ? 1.2 : 0.5}
              />
              {it.label && (
                <text x={it.x + it.w / 2} y={it.y + it.h / 2} dy="0.35em" textAnchor="middle" fontSize={on ? 4.4 : 3.6} fontWeight={on ? 700 : 500} fill={on ? "#fff" : "#788c8f"} fontFamily={FONT}>
                  {it.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1.5 text-[12px] text-ink-500">
        {site.name} · <span className="font-semibold text-ink-800">{buildingName(unit.building)}</span>
      </figcaption>
    </figure>
  );
}

/** Compass: north up, an arrow for the side the unit faces. */
export function Compass({ orientation }: { orientation: string }) {
  const deg = ORIENT_DEG[orientation] ?? 180;
  return (
    <figure className="flex min-w-0 flex-col items-center" data-compass data-facing={orientation}>
      <svg viewBox="-50 -50 100 100" className="block h-auto w-full max-w-[120px]" role="img" aria-label={`Compass: the unit faces ${ORIENT_NAME[orientation] ?? orientation}`}>
        <circle r={44} fill="#0f2023" stroke="#435558" strokeWidth={1.5} />
        {Array.from({ length: 16 }, (_, i) => (
          <line key={i} x1={0} x2={0} y1={-44} y2={i % 4 === 0 ? -36 : -40} stroke="#435558" strokeWidth={1.2} transform={`rotate(${i * 22.5})`} />
        ))}
        {(["N", "E", "S", "W"] as const).map((c, i) => (
          <text key={c} x={0} y={-27} dy="0.35em" textAnchor="middle" fontSize={9} fontWeight={700} fill={c === "N" ? "#9dd0d6" : "#788c8f"} fontFamily={FONT} transform={`rotate(${i * 90}) rotate(${-i * 90} 0 -27)`}>
            {c}
          </text>
        ))}
        {/* facing arrow */}
        <g transform={`rotate(${deg})`} data-facing-arrow>
          <line x1={0} y1={8} x2={0} y2={-18} stroke={HI} strokeWidth={4} strokeLinecap="round" />
          <path d="M0 -24 L7 -13 L-7 -13 Z" fill={HI} />
        </g>
        <circle r={4} fill="#d4dfe0" />
      </svg>
      <figcaption className="mt-1 text-center text-[12px] text-ink-500">
        Faces <span className="font-semibold text-ink-800">{ORIENT_NAME[orientation] ?? orientation}</span>
      </figcaption>
    </figure>
  );
}
