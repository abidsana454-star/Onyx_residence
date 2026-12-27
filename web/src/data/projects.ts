import { pilot } from "@/config/pilot";
const houseImg = "/images/aurelia-house.jpg";

/** A clickable pin placed on the project image. x / y are percentages (0–100) of the image. */
export type Hotspot = {
  id: string;
  /** Text shown inside the pin (usually the building letter). */
  label: string;
  /** Building code used by the units (unit.building). */
  building: string;
  x: number;
  y: number;
};

export type Project = {
  id: string;
  name: string;
  /** URL or data-URL of the project's hero image (house / site). */
  image: string;
  hotspots: Hotspot[];
  /** Floors per building (used when demo units are generated). */
  floors: number;
  updatedAt: number;
  /** Built-in project: its units come from the backend, structure can't be edited. */
  builtin?: boolean;
  /** Saved on the server (added in the admin panel) — otherwise only in this browser. */
  remote?: boolean;
  slug?: string;
  city?: string | null;
  /** Short description shown on the project card. */
  tagline?: string | null;
  /** Privacy: PUBLIC = on the company's public link, PRIVATE = only signed-in members of that company. */
  visibility?: "PUBLIC" | "PRIVATE";
  /** Project settings → false = buyers see "Price on request" (set in the admin panel). */
  showPrices?: boolean;
  /** Shipped with the app (data + files in the code) — always there, nothing to upload, read-only. */
  bundled?: boolean;
  /** Bundled projects: their 3D model and floor plans (static files). */
  model?: string;
  plans?: { id: string; title: string; for: string[]; order: number; contentType: string; url: string }[];
  /** Bundled projects: their stand-alone page for buyers (opened from the Projects card). */
  clientPage?: string;
  /** A real client's project bundled with the app (Magnolia Trace, Onyx Villa): only the Onyx team may see it —
   *  never guests, never another company's members. */
  onyxTeamOnly?: boolean;
};

export const DEFAULT_PROJECT_ID = "aurelia";

export const DEFAULT_PROJECT: Project = {
  id: DEFAULT_PROJECT_ID,
  name: "Masterplan",
  image: houseImg,
  floors: 4,
  updatedAt: Date.now() - 12 * 60 * 1000,
  builtin: true,
  hotspots: [
    // Mansion in the centre
    { id: "h-M", label: "M", building: "M", x: 50, y: 50 },
    // North side
    { id: "h-A", label: "A", building: "A", x: 26, y: 15.7 },
    { id: "h-B", label: "B", building: "B", x: 50, y: 15.7 },
    { id: "h-C", label: "C", building: "C", x: 74, y: 15.7 },
    // West side
    { id: "h-G", label: "G", building: "G", x: 20, y: 37.1 },
    { id: "h-H", label: "H", building: "H", x: 20, y: 62.9 },
    // East side
    { id: "h-I", label: "I", building: "I", x: 80, y: 37.1 },
    { id: "h-J", label: "J", building: "J", x: 80, y: 62.9 },
    // South side
    { id: "h-D", label: "D", building: "D", x: 26, y: 84.3 },
    { id: "h-E", label: "E", building: "E", x: 50, y: 84.3 },
    { id: "h-F", label: "F", building: "F", x: 74, y: 84.3 },
  ],
};

/** Bump when DEFAULT_PROJECT's pins change so old saved layouts don't override it. */
export const DEFAULT_LAYOUT_VERSION = 3;
/** Building code reserved for the mansion (drawn as a mansion in 3D, labelled "Mansion"). */
export const MANSION_CODE = "M";

export const PIN_LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function nextLabel(used: string[]): string {
  return PIN_LABELS.find((l) => !used.includes(l)) ?? String(used.length + 1);
}

export function newId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

/** Read an uploaded image, downscale it and return a compact JPEG data-URL (keeps localStorage small). */
export function fileToDataUrl(file: File, maxSide = 1800, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Not a valid image"));
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * k);
        canvas.height = Math.round(img.height * k);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas not supported"));
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * The tower from the client's GLB (assets-3d/Test_1.0). Rendered into turntable frames + floor masks
 * by tools/render-frames + tools/masks (see public/renders/tower/masks.json). Floors must match the masks.
 */
// the pilot import (tools/pilot) can point this at a new, versioned renders folder — see src/config/pilot.json
export const TOWER = {
  code: pilot.tower.code || "T",
  name: pilot.tower.name || "Onyx Tower",
  floors: pilot.tower.floors || 33,
  renders: pilot.tower.renders || "/renders/tower",
} as const;

/** The villa from the client's GLB (assets-3d/Test_1_11 = Test_1_11_1), rendered on a dusk landscape. */
export const VILLA = { code: "V", name: "Onyx Villa", floors: 2, renders: "/renders/villa" } as const;

/** VELMY-style apartment blocks rendered around the villa (same render, clickable per building + floor). */
export const VILLA_BLOCKS = [
  { code: "PA", name: "Pine Residences A", floors: 7 },
  { code: "PB", name: "Pine Residences B", floors: 6 },
  { code: "PC", name: "Pine Residences C", floors: 7 },
  { code: "PD", name: "Pine Residences D", floors: 6 },
  { code: "PE", name: "Pine Residences E", floors: 7 },
] as const;

/** Rendered buildings shown as turntables on the masterplan (order = tab order). */
export const RENDERED = [VILLA, TOWER] as const;
