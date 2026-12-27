import type { Unit } from "@/data/units";
import { UW, UH } from "@/utils/planLayout";
import { TERRACE_H, unitDims, type RoomSchedule, type ScheduleRoom } from "@/lib/unitDetail";
import { VillaPlanSvg } from "@/components/plan/VillaPlanSvg";
import { formatArea } from "@/lib/format";

const FILL: Record<ScheduleRoom["kind"], string> = {
  living: "#1d3236",
  kitchen: "#2a2b22",
  dining: "#2a2b22",
  bedroom: "#17283a",
  bath: "#123d45",
  outdoor: "#163a24",
  porch: "#262c38",
  service: "#202a2c",
  stair: "#1c2a2d",
};
const WALL = "#d4dfe0";
const THIN = "#5a6e71";
const BADGE = "#4a959f";
const FONT = "var(--font-inter), Inter, sans-serif";
/** "8.7 m · 28′" — metres plus feet for buyers who think in feet. */
const m = (v: number) => `${v.toFixed(1)} m · ${Math.round(v * 3.28084)}′`;

/**
 * Unit page plan (P5 day 92–93): an architect-style drawing big enough to zoom into — numbered room badges
 * (same numbers as the legend), room names + areas, doors, windows, terrace and overall dimensions.
 * Villas: ground + first floor of the real villa plan with the same numbering.
 */
export function UnitPlanDetailed({ unit, schedule }: { unit: Unit; schedule: RoomSchedule }) {
  if (schedule.villa) {
    const groundCount = schedule.villa.ground.length;
    return (
      <div className="grid gap-4 sm:grid-cols-2" data-plan="villa">
        {(["ground", "first"] as const).map((level) => (
          <figure key={level} className="min-w-0">
            <VillaPlanSvg plan={schedule.villa!} floor={level} numberFrom={level === "ground" ? 1 : groundCount + 1} />
            <figcaption className="mt-1 text-center text-[12px] font-semibold uppercase tracking-[0.16em] text-ink-500">
              {level === "ground" ? "Ground floor" : "First floor"}
            </figcaption>
          </figure>
        ))}
      </div>
    );
  }

  const pad = 46;
  const { w: wm, d: dm } = unitDims(unit);
  const rooms = schedule.rooms;
  const hasTerrace = rooms.some((r) => r.kind === "outdoor");
  const H = UH + (hasTerrace ? TERRACE_H : 0);
  return (
    <svg
      viewBox={`${-pad} ${-pad} ${UW + pad * 2} ${H + pad * 2}`}
      className="block h-auto w-full"
      role="img"
      aria-label={`Floor plan of apartment ${unit.code}: ${rooms.map((r) => `${r.no} ${r.name} ${r.m2} m²`).join(", ")}`}
      data-plan="apartment"
    >
      {/* rooms */}
      {rooms.map((r) => {
        const b = r.rect!;
        const outdoor = r.kind === "outdoor";
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        const small = Math.min(b.w, b.h) < 70;
        return (
          <g key={r.no} data-room={r.no}>
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              fill={FILL[r.kind]}
              stroke={outdoor ? "#4a959f" : THIN}
              strokeWidth={outdoor ? 2 : 2.5}
              strokeDasharray={outdoor ? "9 6" : undefined}
            />
            {/* fixtures */}
            {r.kind === "bath" && (
              <>
                <rect x={b.x + 10} y={b.y + 10} width={Math.min(b.w - 20, 34)} height={Math.min(b.h - 20, 62)} rx={10} fill="none" stroke={THIN} strokeWidth={2} />
                <circle cx={b.x + b.w - 20} cy={b.y + b.h - 22} r={9} fill="none" stroke={THIN} strokeWidth={2} />
              </>
            )}
            {r.kind === "kitchen" && <rect x={b.x + 8} y={b.y + 8} width={b.w - 16} height={16} fill="none" stroke={THIN} strokeWidth={2} />}
            {r.kind === "bedroom" && (
              <rect x={cx - Math.min(b.w * 0.3, 34)} y={b.y + 12} width={Math.min(b.w * 0.6, 68)} height={Math.min(b.h * 0.42, 54)} rx={4} fill="none" stroke={THIN} strokeWidth={1.6} />
            )}
            {/* number badge + name + area */}
            <g data-room-badge={r.no}>
              <circle cx={cx} cy={cy - (small ? 0 : 12)} r={11} fill={BADGE} />
              <text x={cx} y={cy - (small ? 0 : 12)} dy="0.36em" textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff" fontFamily={FONT}>
                {r.no}
              </text>
            </g>
            {!small && (
              <text x={cx} y={cy + 14} textAnchor="middle" fontFamily={FONT}>
                <tspan x={cx} fontSize={11} fontWeight={600} fill="#eef4f4">
                  {r.name}
                </tspan>
                <tspan x={cx} dy={14} fontSize={10} fill="#93a6a9">
                  {formatArea(r.m2)}
                </tspan>
              </text>
            )}
          </g>
        );
      })}

      {/* outer walls */}
      <rect x={0} y={0} width={UW} height={UH} fill="none" stroke={WALL} strokeWidth={7} />
      {/* windows on the facade (top) and to the terrace (bottom) */}
      {rooms
        .filter((r) => r.rect && r.kind !== "outdoor")
        .flatMap((r) => {
          const b = r.rect!;
          const out = [];
          if (b.y === 0) out.push(<line key={`t${r.no}`} x1={b.x + b.w * 0.25} x2={b.x + b.w * 0.75} y1={0} y2={0} stroke="#9dd0d6" strokeWidth={8} />);
          if (Math.round(b.y + b.h) === UH) out.push(<line key={`b${r.no}`} x1={b.x + b.w * 0.2} x2={b.x + b.w * 0.8} y1={UH} y2={UH} stroke="#9dd0d6" strokeWidth={8} />);
          return out;
        })}
      {/* entrance door from the core (right wall) */}
      <g data-entrance>
        <line x1={UW} x2={UW} y1={UH - 70} y2={UH - 34} stroke="#0b1719" strokeWidth={9} />
        {/* door leaf swings out into the corridor so it never covers room labels */}
        <path d={`M${UW} ${UH - 34} A36 36 0 0 0 ${UW + 36} ${UH - 70}`} fill="none" stroke={THIN} strokeWidth={1.6} />
        <line x1={UW} x2={UW + 36} y1={UH - 70} y2={UH - 70} stroke={THIN} strokeWidth={1.6} />
        <text x={UW + 14} y={UH - 112} fontSize={10} fill="#93a6a9" fontFamily={FONT} transform={`rotate(90 ${UW + 14} ${UH - 112})`}>
          ENTRY
        </text>
      </g>

      {/* overall dimensions */}
      <g fontFamily={FONT} fill="#93a6a9" fontSize={11} data-dims>
        <line x1={0} x2={UW} y1={-22} y2={-22} stroke={THIN} strokeWidth={1.2} />
        <line x1={0} x2={0} y1={-28} y2={-16} stroke={THIN} strokeWidth={1.2} />
        <line x1={UW} x2={UW} y1={-28} y2={-16} stroke={THIN} strokeWidth={1.2} />
        <text x={UW / 2} y={-28} textAnchor="middle">
          {m(wm)}
        </text>
        <line x1={-22} x2={-22} y1={0} y2={UH} stroke={THIN} strokeWidth={1.2} />
        <line x1={-28} x2={-16} y1={0} y2={0} stroke={THIN} strokeWidth={1.2} />
        <line x1={-28} x2={-16} y1={UH} y2={UH} stroke={THIN} strokeWidth={1.2} />
        <text x={-28} y={UH / 2} textAnchor="middle" transform={`rotate(-90 -28 ${UH / 2})`}>
          {m(dm)}
        </text>
      </g>
    </svg>
  );
}
