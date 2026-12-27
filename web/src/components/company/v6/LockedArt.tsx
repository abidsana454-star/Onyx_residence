/**
 * Line drawings that hint at what is inside each locked pane (no screenshots, no photos): a 3D massing, a status
 * grid, a floor plan, a 360° sphere, a film strip and a chart. Teal lines on dark, blurred by the pane's glass.
 */
export function LockedArt({ kind }: { kind: string }) {
  const s = { stroke: "#bac3c8", strokeWidth: 1.4, fill: "none" } as const;
  const g = (children: React.ReactNode) => (
    <svg viewBox="0 0 320 220" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {children}
    </svg>
  );
  switch (kind) {
    case "explorer":
      return g(
        <g {...s}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <path key={i} d={`M${110} ${150 - i * 16} l50 -22 l50 22 l-50 22 z`} opacity={0.4 + i * 0.08} />
          ))}
          <path d="M110 150 v-96 M210 150 v-96 M160 172 v-96" />
          <path d="M40 190 l120 -52 l120 52" opacity={0.4} />
        </g>
      );
    case "availability":
      return g(
        <g>
          {Array.from({ length: 8 }, (_, r) =>
            Array.from({ length: 10 }, (_, c) => {
              const v = (r * 7 + c * 3) % 9;
              const fill = v < 5 ? "#1f8a70" : v < 7 ? "#d39b2a" : "#b9534b";
              return <rect key={`${r}-${c}`} x={40 + c * 24} y={24 + r * 22} width={19} height={16} rx={3} fill={fill} opacity={0.75} />;
            })
          )}
        </g>
      );
    case "plans":
      return g(
        <g {...s}>
          <rect x="50" y="30" width="220" height="160" />
          <path d="M50 110 h90 M140 30 v100 M140 130 h60 M200 130 v60 M200 80 h70 M230 30 v50" />
          <path d="M90 110 a20 20 0 0 1 20 -20 M140 150 a18 18 0 0 0 18 18" opacity={0.6} />
          <rect x="68" y="48" width="44" height="30" opacity={0.5} />
          <rect x="214" y="146" width="40" height="28" opacity={0.5} />
        </g>
      );
    case "tours":
      return g(
        <g {...s}>
          <circle cx="160" cy="110" r="78" />
          <ellipse cx="160" cy="110" rx="78" ry="26" />
          <ellipse cx="160" cy="110" rx="26" ry="78" />
          <ellipse cx="160" cy="110" rx="56" ry="78" opacity={0.5} />
          <path d="M82 110 h156" opacity={0.5} />
        </g>
      );
    case "films":
      return g(
        <g {...s}>
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={36 + i * 64} y="62" width="56" height="96" rx="4" opacity={0.5 + i * 0.12} />
          ))}
          {Array.from({ length: 16 }, (_, i) => (
            <rect key={i} x={36 + i * 16} y="46" width="8" height="8" opacity={0.6} />
          ))}
          {Array.from({ length: 16 }, (_, i) => (
            <rect key={i} x={36 + i * 16} y="166" width="8" height="8" opacity={0.6} />
          ))}
          <path d="M150 96 l26 14 l-26 14 z" />
        </g>
      );
    default:
      return g(
        <g {...s}>
          {[52, 88, 64, 120, 98, 140, 126].map((h, i) => (
            <rect key={i} x={50 + i * 32} y={190 - h} width="20" height={h} opacity={0.45 + i * 0.07} />
          ))}
          <path d="M44 150 C 100 120, 150 140, 190 90 S 260 60, 280 50" strokeWidth={2} />
        </g>
      );
  }
}
