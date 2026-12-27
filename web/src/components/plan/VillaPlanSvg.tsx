import type { PlanRoom, RoomKind, VillaPlan } from "@/data/villaPlans";
import { cn } from "@/utils/cn";

type Rect = { x: number; y: number; w: number; h: number };
type Placed = { room: PlanRoom; r: Rect };

const FILL: Record<RoomKind, string> = {
  bed: "#1b3358",
  bath: "#123d45",
  living: "#3a2e22",
  kitchen: "#43301b",
  dining: "#3b2a24",
  outdoor: "#163a24",
  porch: "#262c38",
  service: "#232838",
  stair: "#1f273b",
};
const STROKE = "#97a3b8";

/** Recursive area-proportional split (rooms sorted large → small) — gives tidy, architect-like rectangles. */
function layout(rooms: PlanRoom[], r: Rect, out: Placed[]) {
  if (!rooms.length) return;
  if (rooms.length === 1) {
    out.push({ room: rooms[0], r });
    return;
  }
  const total = rooms.reduce((a, x) => a + x.sqft, 0);
  let acc = 0, k = 0;
  while (k < rooms.length - 1 && acc + rooms[k].sqft <= total / 2) acc += rooms[k++].sqft;
  if (k === 0) acc = rooms[k++].sqft;
  const a = rooms.slice(0, k), b = rooms.slice(k), t = acc / total;
  if (r.w >= r.h) {
    layout(a, { x: r.x, y: r.y, w: r.w * t, h: r.h }, out);
    layout(b, { x: r.x + r.w * t, y: r.y, w: r.w * (1 - t), h: r.h }, out);
  } else {
    layout(a, { x: r.x, y: r.y, w: r.w, h: r.h * t }, out);
    layout(b, { x: r.x, y: r.y + r.h * t, w: r.w, h: r.h * (1 - t) }, out);
  }
}

/** Plot (feet) → placed rooms for one floor. Road is at the bottom (front). */
export function planLayout(plan: VillaPlan, floor: "ground" | "first") {
  const { w, d } = plan.plot;
  const rooms = (floor === "ground" ? plan.ground : plan.first).slice();
  const out: Placed[] = [];
  const front = rooms.filter((x) => x.name === "Lawn" || x.name === "Car Porch");
  const back = rooms.filter((x) => x.name === "Pool + Deck");
  const inner = rooms.filter((x) => !front.includes(x) && !back.includes(x)).sort((p, q) => q.sqft - p.sqft);
  const side = Math.max(3, w * 0.06); // side setbacks
  const frontD = Math.min(d * 0.3, Math.max(12, (front.reduce((a, x) => a + x.sqft, 0) / w) || d * 0.18));
  const backD = back.length ? Math.min(d * 0.18, back[0].sqft / (w - 2 * side)) : Math.max(4, d * 0.06);
  // building footprint (same on both floors so the plans stack)
  const fp: Rect = { x: side, y: backD, w: w - 2 * side, h: d - frontD - backD };
  if (floor === "ground") {
    const totF = front.reduce((a, x) => a + x.sqft, 0) || 1;
    let x = 0;
    for (const f of front.sort((p, q) => (p.name === "Car Porch" ? 1 : 0) - (q.name === "Car Porch" ? 1 : 0))) {
      const fw = (w * f.sqft) / totF;
      out.push({ room: f, r: { x, y: d - frontD, w: fw, h: frontD } });
      x += fw;
    }
    if (back.length) out.push({ room: back[0], r: { x: side, y: 0, w: w - 2 * side, h: backD } });
  }
  layout(inner, fp, out);
  return { out, fp };
}

const ft = (v: number) => `${Math.round(v)}'`;

/** Architectural-style plan drawing of one villa floor (feet units, dark theme). */
export function VillaPlanSvg({
  plan,
  floor,
  className,
  compact,
  numberFrom,
}: {
  plan: VillaPlan;
  floor: "ground" | "first";
  className?: string;
  compact?: boolean;
  /** Unit page (P5 day 93): draw numbered badges matching the room legend; rooms are numbered in programme order from this number. */
  numberFrom?: number;
}) {
  const programme = floor === "ground" ? plan.ground : plan.first;
  const { w, d } = plan.plot;
  const { out, fp } = planLayout(plan, floor);
  const pad = compact ? 2 : Math.max(6, w * 0.14);
  const fs = Math.max(1.1, w / 30);
  return (
    <svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${d + pad * 2 + (compact ? 0 : fs * 3)}`} className={cn("h-auto w-full", className)} role="img" aria-label={`${plan.name} ${floor} floor plan`}>
      {/* plot */}
      <rect x={0} y={0} width={w} height={d} fill="#0f1a2e" stroke="#465069" strokeWidth={w / 220} strokeDasharray={`${w / 60} ${w / 90}`} />
      {floor === "first" && (
        <text x={w / 2} y={d - (d - fp.y - fp.h) / 2} textAnchor="middle" fontSize={fs * 0.85} fill="#5f6b82" fontFamily="var(--font-inter), Inter, sans-serif">
          open to sky
        </text>
      )}
      {out.map(({ room, r }, i) => {
        const big = Math.min(r.w, r.h);
        // shrink the label so long names fit narrow rooms
        const f = Math.min(fs, big / 4.2, r.w / (room.name.length * 0.58));
        const show = !compact && big > fs * 2.2;
        return (
          <g key={i}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={FILL[room.kind]} stroke={STROKE} strokeWidth={room.kind === "outdoor" || room.kind === "porch" ? w / 320 : w / 160} />
            {room.kind === "stair" &&
              Array.from({ length: 8 }, (_, k) => (
                <line key={k} x1={r.x + (r.w * (k + 1)) / 9} x2={r.x + (r.w * (k + 1)) / 9} y1={r.y + r.h * 0.1} y2={r.y + r.h * 0.9} stroke="#465069" strokeWidth={w / 400} />
              ))}
            {numberFrom != null && (
              <g data-room-badge={programme.indexOf(room) + numberFrom}>
                <circle cx={r.x + Math.min(fs * 1.1, r.w / 3)} cy={r.y + Math.min(fs * 1.1, r.h / 3)} r={Math.min(fs * 0.8, big / 3.2)} fill="#4a959f" />
                <text
                  x={r.x + Math.min(fs * 1.1, r.w / 3)}
                  y={r.y + Math.min(fs * 1.1, r.h / 3)}
                  dy="0.35em"
                  textAnchor="middle"
                  fontSize={Math.min(fs * 0.85, big / 3)}
                  fontWeight={700}
                  fill="#ffffff"
                  fontFamily="var(--font-inter), Inter, sans-serif"
                >
                  {programme.indexOf(room) + numberFrom}
                </text>
              </g>
            )}
            {show && (
              <text x={r.x + r.w / 2} y={r.y + r.h / 2} textAnchor="middle" fontFamily="var(--font-inter), Inter, sans-serif">
                <tspan x={r.x + r.w / 2} fontSize={f} fontWeight={600} fill="#eef2f8">
                  {room.name}
                </tspan>
                <tspan x={r.x + r.w / 2} dy={f * 1.3} fontSize={f * 0.8} fill="#97a3b8">
                  {ft(r.w)} × {ft(r.h)}
                </tspan>
              </text>
            )}
          </g>
        );
      })}
      {/* building outline */}
      <rect x={fp.x} y={fp.y} width={fp.w} height={fp.h} fill="none" stroke="#d6dde8" strokeWidth={w / 110} />
      {!compact && (
        <g fontFamily="var(--font-inter), Inter, sans-serif" fill="#7d899f">
          {/* plot dimensions */}
          <line x1={0} x2={w} y1={-pad * 0.45} y2={-pad * 0.45} stroke="#465069" strokeWidth={w / 400} />
          <text x={w / 2} y={-pad * 0.6} textAnchor="middle" fontSize={fs * 0.85}>
            {ft(w)} plot width
          </text>
          <line x1={-pad * 0.45} x2={-pad * 0.45} y1={0} y2={d} stroke="#465069" strokeWidth={w / 400} />
          <text x={-pad * 0.6} y={d / 2} textAnchor="middle" fontSize={fs * 0.85} transform={`rotate(-90 ${-pad * 0.6} ${d / 2})`}>
            {ft(d)} depth
          </text>
          {/* road */}
          <rect x={-pad} y={d + pad * 0.35} width={w + pad * 2} height={fs * 2.2} fill="#151c2e" />
          <text x={w / 2} y={d + pad * 0.35 + fs * 1.5} textAnchor="middle" fontSize={fs * 0.9} fontWeight={700} letterSpacing="0.3em" fill="#5f6b82">
            ROAD
          </text>
          {/* north arrow */}
          <g transform={`translate(${w + pad * 0.5} ${-pad * 0.3})`}>
            <path d={`M0 ${-fs} L${fs * 0.45} ${fs * 0.5} L0 ${fs * 0.2} L${-fs * 0.45} ${fs * 0.5} Z`} fill="#3b8bf0" />
            <text y={fs * 1.6} textAnchor="middle" fontSize={fs * 0.7} fontWeight={700}>
              N
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}
