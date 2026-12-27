/**
 * An apartment plan drawn from the unit's numbers (rooms, area, terrace) — wood floors, thick walls, door swings,
 * room names and m². Indicative only (labelled as such where it is shown) until the architect's plans are uploaded.
 */
export function UnitPlanSvg({ rooms, area, terrace, className }: { rooms: number; area: number; terrace: number; className?: string }) {
  const W = 400, H = 300, wall = 6;
  const beds = Math.max(0, rooms - 1);
  const ter = terrace > 0;
  const top = ter ? 46 : 12;
  const h = H - top - 12;
  // living + kitchen on the left, bedrooms stacked on the right, hall + bath in the middle
  const leftW = beds ? W * 0.5 : W - 24;
  const midW = beds ? 70 : 0;
  const rightW = W - 24 - leftW - midW;
  const bedH = beds ? h / beds : 0;
  const k = area / (W * H * 0.0042); // scale labels to the real m²
  const m2 = (w: number, hh: number) => Math.max(3, Math.round(w * hh * 0.0042 * k));
  const rooms_: { x: number; y: number; w: number; h: number; name: string; floor: "wood" | "tile" }[] = [];
  rooms_.push({ x: 12, y: top, w: leftW, h: h * 0.62, name: "Living", floor: "wood" });
  rooms_.push({ x: 12, y: top + h * 0.62, w: leftW, h: h * 0.38, name: "Kitchen", floor: "tile" });
  if (beds) {
    rooms_.push({ x: 12 + leftW, y: top, w: midW, h: h * 0.45, name: "Hall", floor: "wood" });
    rooms_.push({ x: 12 + leftW, y: top + h * 0.45, w: midW, h: h * 0.55, name: "Bath", floor: "tile" });
    for (let b = 0; b < beds; b++) rooms_.push({ x: 12 + leftW + midW, y: top + b * bedH, w: rightW, h: bedH, name: beds > 1 ? `Bed ${b + 1}` : "Bedroom", floor: "wood" });
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`Plan: ${rooms} rooms, ${area} m²`}>
      <defs>
        <pattern id="wood" width="28" height="7" patternUnits="userSpaceOnUse">
          <rect width="28" height="7" fill="#d8b98f" />
          <path d="M0 6.5H28M14 0V7" stroke="#b8956a" strokeWidth="0.6" />
        </pattern>
        <pattern id="tile" width="12" height="12" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" fill="#e9e6df" />
          <path d="M0 11.5H12M11.5 0V12" stroke="#cfc9bd" strokeWidth="0.6" />
        </pattern>
        <pattern id="deck" width="40" height="5" patternUnits="userSpaceOnUse">
          <rect width="40" height="5" fill="#b89a74" />
          <path d="M0 4.6H40" stroke="#8d7454" strokeWidth="0.7" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="#f6f4ef" />
      {ter && (
        <g>
          <rect x={12} y={10} width={W - 24} height={top - 12} fill="url(#deck)" />
          <text x={W / 2} y={top / 2 + 6} textAnchor="middle" fontSize="10" fill="#3b3226" fontFamily="sans-serif" letterSpacing="2">
            TERRACE {terrace} m²
          </text>
        </g>
      )}
      {rooms_.map((r) => (
        <g key={r.name}>
          <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={`url(#${r.floor})`} />
          <text x={r.x + r.w / 2} y={r.y + r.h / 2} textAnchor="middle" fontSize="10" fill="#22201c" fontFamily="sans-serif" letterSpacing="1.2">
            {r.name.toUpperCase()}
          </text>
          <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 13} textAnchor="middle" fontSize="8.5" fill="#5b544a" fontFamily="sans-serif">
            {m2(r.w, r.h)} m²
          </text>
        </g>
      ))}
      {/* walls */}
      <g stroke="#1d1d1b" strokeWidth={wall} fill="none" strokeLinecap="square">
        <rect x={12} y={top} width={W - 24} height={h} />
        <line x1={12} y1={top + h * 0.62} x2={12 + leftW * 0.55} y2={top + h * 0.62} />
        {beds > 0 && <line x1={12 + leftW} y1={top} x2={12 + leftW} y2={top + h * 0.3} />}
        {beds > 0 && <line x1={12 + leftW} y1={top + h * 0.48} x2={12 + leftW} y2={top + h} />}
        {beds > 0 && <line x1={12 + leftW} y1={top + h * 0.45} x2={12 + leftW + midW} y2={top + h * 0.45} />}
        {beds > 0 && <line x1={12 + leftW + midW} y1={top} x2={12 + leftW + midW} y2={top + h} strokeWidth={wall - 2} />}
        {Array.from({ length: Math.max(0, beds - 1) }, (_, b) => (
          <line key={b} x1={12 + leftW + midW} y1={top + (b + 1) * bedH} x2={W - 12} y2={top + (b + 1) * bedH} strokeWidth={wall - 2} />
        ))}
      </g>
      {/* windows (light breaks in the outer wall) + door swings */}
      <g stroke="#f6f4ef" strokeWidth={wall - 2.5}>
        <line x1={40} y1={top} x2={leftW - 30} y2={top} />
        <line x1={12} y1={top + 30} x2={12} y2={top + h * 0.5} />
        {Array.from({ length: beds }, (_, b) => (
          <line key={b} x1={W - 12} y1={top + b * bedH + bedH * 0.25} x2={W - 12} y2={top + b * bedH + bedH * 0.75} />
        ))}
      </g>
      <g stroke="#1d1d1b" strokeWidth="1" fill="none">
        {Array.from({ length: beds }, (_, b) => (
          <path key={b} d={`M ${12 + leftW + midW} ${top + b * bedH + 6} a 18 18 0 0 1 -18 18`} />
        ))}
        {beds > 0 && <path d={`M ${12 + leftW} ${top + h * 0.3} a 18 18 0 0 1 18 18`} />}
      </g>
    </svg>
  );
}
