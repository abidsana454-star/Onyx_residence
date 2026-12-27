/**
 * Validation for projects created / edited in the admin panel.
 * Images come in as data-URLs (the browser downscales them first) or as normal URLs.
 */
export type Hotspot = { id: string; label: string; building: string; x: number; y: number };
export type Visibility = "PUBLIC" | "PRIVATE";
export type ProjectInput = { name: string; city: string | null; tagline: string | null; heroImageUrl: string; floors: number; hotspots: Hotspot[]; visibility: Visibility };

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const CODE = /^[A-Z0-9]{1,3}$/;
const DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

type Result = { ok: true; value: ProjectInput } | { ok: false; errors: Record<string, string> };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function checkProject(body: Record<string, unknown>): Result {
  const errors: Record<string, string> = {};

  const name = str(body.name).replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60) errors.name = "Name must be 2–60 characters";

  const city = str(body.city) || null;
  if (city && city.length > 60) errors.city = "City must be at most 60 characters";

  const tagline = str(body.tagline) || null;
  if (tagline && tagline.length > 200) errors.tagline = "Description must be at most 200 characters";

  const image = str(body.heroImageUrl ?? body.image);
  if (!image) errors.image = "Image is required";
  else if (image.startsWith("data:")) {
    if (!DATA_URL.test(image)) errors.image = "Image must be a JPG, PNG or WebP";
    else if (image.length * 0.75 > MAX_IMAGE_BYTES) errors.image = "Image is too large (max 3 MB)";
  } else if (!/^(https:\/\/|\/)[^\s"'<>]{1,500}$/.test(image)) errors.image = "Image must be an https:// URL or an uploaded file";

  const floors = Number(body.floors);
  if (!Number.isInteger(floors) || floors < 1 || floors > 60) errors.floors = "Floors must be a whole number from 1 to 60";

  const hotspots: Hotspot[] = [];
  if (!Array.isArray(body.hotspots) || body.hotspots.length === 0) errors.hotspots = "Add at least one pin";
  else if (body.hotspots.length > 40) errors.hotspots = "At most 40 pins";
  else {
    for (const raw of body.hotspots as Record<string, unknown>[]) {
      const building = str(raw?.building).toUpperCase();
      const x = Number(raw?.x), y = Number(raw?.y);
      const id = str(raw?.id).slice(0, 40) || `h-${building}`;
      if (!CODE.test(building) || !(x >= 0 && x <= 100) || !(y >= 0 && y <= 100)) {
        errors.hotspots = "Each pin needs a building code (1–3 letters/digits) and a position";
        break;
      }
      hotspots.push({ id, label: building, building, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
    }
    if (!errors.hotspots && new Set(hotspots.map((h) => h.building)).size !== hotspots.length) errors.hotspots = "Building codes must be unique";
  }

  // Privacy: PUBLIC = on the client's public link, PRIVATE = only signed-in members of that client see it
  const vis = str(body.visibility ?? "PUBLIC").toUpperCase();
  if (vis !== "PUBLIC" && vis !== "PRIVATE") errors.visibility = "Visibility must be PUBLIC or PRIVATE";
  const visibility = vis as Visibility;

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name, city, tagline, heroImageUrl: image, floors, hotspots, visibility } };
}

/** "Villa Serena — Phase 2" → "villa-serena-phase-2" */
export function slugify(name: string) {
  return (
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "project"
  );
}
