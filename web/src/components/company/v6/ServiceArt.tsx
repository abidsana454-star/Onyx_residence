/**
 * One line drawing per service, drawn in Onyx teal; every line draws itself when the service is chosen (pathLength
 * trick + CSS). Pictures of real projects live in the hero and the gallery — these drawings never repeat them.
 */
export function ServiceArt({ kind }: { kind: string }) {
  const P = (d: string, k = 0, w = 1.6) => (
    <path key={d.slice(0, 24) + k} d={d} pathLength={1} className="v6-draw" style={{ animationDelay: `${k * 90}ms`, strokeWidth: w }} />
  );
  const body: Record<string, React.ReactNode[]> = {
    // floor plan with dimension lines
    drafting: [
      P("M60 70 H340 V330 H60 Z", 0, 2.4),
      P("M60 190 H190 V70", 1),
      P("M190 250 H260 V330", 2),
      P("M260 190 H340", 3),
      P("M120 190 A40 40 0 0 1 160 150", 4, 1),
      P("M260 250 A34 34 0 0 0 294 284", 5, 1),
      P("M60 46 H340 M60 40 V52 M340 40 V52", 6, 1),
      P("M364 70 V330 M358 70 H370 M358 330 H370", 7, 1),
      P("M90 100 H160 V160 H90 Z", 8, 1),
    ],
    // wireframe massing in perspective
    modeling: [
      P("M200 60 L320 120 L200 180 L80 120 Z", 0, 2),
      P("M80 120 V280 L200 340 L320 280 V120", 1, 2),
      P("M200 180 V340", 2, 2),
      P("M80 173 L200 233 L320 173 M80 226 L200 286 L320 226", 3, 1),
      P("M120 140 V300 M160 160 V320 M240 160 V320 M280 140 V300", 4, 1),
    ],
    // elevation of a tower with sun
    exterior: [
      P("M140 340 V90 H260 V340", 0, 2.2),
      P("M110 340 H290", 1, 2),
      P("M140 130 H260 M140 170 H260 M140 210 H260 M140 250 H260 M140 290 H260", 2, 1),
      P("M180 90 V340 M220 90 V340", 3, 1),
      P("M200 90 V56", 4, 1.4),
      P("M330 80 m-26 0 a26 26 0 1 0 52 0 a26 26 0 1 0 -52 0", 5, 1.4),
    ],
    // one-point perspective room with a sofa
    interior: [
      P("M60 60 L150 140 H250 L340 60 M60 340 L150 260 H250 L340 340 M150 140 V260 M250 140 V260", 0, 2),
      P("M165 150 H235 V225 H165 Z", 1, 1),
      P("M120 300 H280 V272 H120 Z M120 272 V250 H280 V272", 2, 1.4),
      P("M200 60 V110 M184 110 H216", 3, 1),
    ],
    // film strip with play mark
    animation: [
      P("M50 120 H350 V280 H50 Z", 0, 2),
      P("M120 120 V280 M190 120 V280 M260 120 V280", 1, 1),
      P(
        "M60 100 H80 M100 100 H120 M140 100 H160 M180 100 H200 M220 100 H240 M260 100 H280 M300 100 H320 M60 300 H80 M100 300 H120 M140 300 H160 M180 300 H200 M220 300 H240 M260 300 H280 M300 300 H320",
        2,
        3
      ),
      P("M210 176 L238 200 L210 224 Z", 3, 1.6),
    ],
    // sphere with meridians
    panorama: [
      P("M200 80 m-120 120 a120 120 0 1 0 240 0 a120 120 0 1 0 -240 0", 0, 2),
      P("M80 200 a120 38 0 1 0 240 0 a120 38 0 1 0 -240 0", 1, 1.2),
      P("M200 80 a38 120 0 1 0 0 240 a38 120 0 1 0 0 -240", 2, 1.2),
      P("M200 80 a84 120 0 1 0 0 240 a84 120 0 1 0 0 -240", 3, 1),
    ],
  };
  return (
    <svg
      key={kind}
      viewBox="0 0 400 400"
      className="h-full w-full"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {body[kind] ?? body.drafting}
    </svg>
  );
}
