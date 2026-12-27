import pilotJson from "./pilot.json";

/**
 * Pilot project settings (roadmap M1, days 116–118).
 * One JSON file the import tool writes (tools/pilot/pilot.mjs) so a real client project can be switched in without
 * code changes: project name / city, client logo, accent colour, languages and the rendered building.
 */
export type PilotConfig = {
  importedAt: string;
  project: { name: string; city: string; description: string; showPrices: boolean };
  brand: { clientName: string; logo: string; accent: string; languages: string[] };
  tower: { code: string; name: string; floors: number; renders: string };
  /** start page scroll story: sketch → render builds floor by floor → zoom → night */
  /** start page film slot (Onyx Renders videos) — hidden while empty */
  films?: { items: { title: string; src: string; mobileSrc?: string; poster?: string; caption?: string }[] };
  /** start page scroll tour through the home (one render per stop) */
  tour?: { eyebrow?: string; stops: { image: string; imageSmall?: string; label: string; number: string; title: string; text: string }[] };
  rise?: {
    photo: string;
    photoSmall?: string;
    sketch: string;
    sketchSmall?: string;
    night?: string;
    nightSmall?: string;
    /** picture size in px (all three versions the same) */
    width: number;
    height: number;
    /** floors in the picture, and where the building's base / roof are (0 = top of the picture, 1 = bottom) */
    floors: number;
    ground: number;
    roof: number;
    /** where to zoom towards, 0 = left … 1 = right */
    focusX?: number;
    stops: { level: number; title: string; text: string; image?: string }[];
  };
};

export const pilot = pilotJson as unknown as PilotConfig;

/* ---------- accent colour → the 8 shades the design uses (accent-50 … accent-700) ---------- */
const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c: [number, number, number]) => `#${c.map((v) => clamp(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * CSS that overrides the app's accent tokens with the pilot client's colour (dark theme: light shades for text,
 * deep shades for tinted backgrounds). Empty string when no accent is set → Onyx Renders teal stays.
 */
export function accentCss(hex = pilot.brand.accent): string {
  const base = hexToRgb(hex);
  if (!base) return "";
  const white: [number, number, number] = [255, 255, 255];
  const black: [number, number, number] = [5, 13, 14]; // the app's canvas
  const shades: Record<string, [number, number, number]> = {
    "700": mix(base, black, 0.18),
    "600": base,
    "500": mix(base, white, 0.14),
    "400": mix(base, white, 0.32),
    "300": mix(base, white, 0.55),
    "200": mix(base, black, 0.55),
    "100": mix(base, black, 0.68),
    "50": mix(base, black, 0.78),
  };
  return `:root{${Object.entries(shades)
    .map(([k, v]) => `--color-accent-${k}:${toHex(v)};`)
    .join("")}}`;
}
