// own copy of the API address: lib/auth is a client module and can't be used while the server renders the page
const API_URL = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");
// pictures are loaded by the visitor's browser, so they need the public address
const PUBLIC_API = (process.env.NEXT_PUBLIC_API_URL || API_URL).replace(/\/$/, "");

/*
 * Home page editor (Dec 2026). The owner's changes are stored by the backend (/api/site-content) as
 * { "path.in.company.json": value }. The home page reads them on the server and lays them over company.json.
 * The same list (with labels) drives the admin form; the backend has its own copy with the checks.
 */
export type SiteField = { path: string; label: string; kind: "text" | "long" | "number" | "image" | "phone"; max?: number; hint?: string };
export type SiteGroup = { id: string; title: string; text: string; fields: SiteField[] };

const t = (path: string, label: string, max: number, hint?: string): SiteField => ({ path, label, kind: max > 90 ? "long" : "text", max, hint });
const n = (path: string, label: string, hint?: string): SiteField => ({ path, label, kind: "number", hint });
const im = (path: string, label: string): SiteField => ({ path, label, kind: "image" });

export const SITE_GROUPS: SiteGroup[] = [
  {
    id: "hero",
    title: "First screen",
    text: "The film at the top of the page.",
    fields: [
      t("v6.nightHero.kicker", "Small line above the heading", 80),
      t("v6.nightHero.headline.0", "Heading, line 1", 40),
      t("v6.nightHero.headline.1", "Heading, line 2 (bold)", 40),
      t("v6.nightHero.subtitle", "Text under the heading", 220),
      t("v6.nightHero.cta", "Main button", 30),
      t("v6.nightHero.secondaryCta", "Second button", 30),
    ],
  },
  {
    id: "studio",
    title: "Studio statement and renders",
    text: "The grey section with the five tall renders. Click a render to change it.",
    fields: [
      t("v6.bhero.headline.0", "Statement, line 1", 60),
      t("v6.bhero.headline.1", "Statement, line 2 ({{clients}} = client number)", 60),
      t("v6.bhero.subtitle", "Text under the statement", 220),
      ...[0, 1, 2, 3, 4].flatMap((k) => [im(`v6.work.tabs.0.items.${k}.src`, `Render ${k + 1}`), t(`v6.work.tabs.0.items.${k}.title`, `Render ${k + 1} name`, 60)]),
    ],
  },
  {
    id: "interiors",
    title: "Full-screen interiors",
    text: "The two big pictures that wipe across each other.",
    fields: [0, 1].flatMap((k) => [
      im(`v6.interiors.slides.${k}.src`, `Picture ${k + 1}`),
      t(`v6.interiors.slides.${k}.title`, `Picture ${k + 1} name`, 40),
      t(`v6.interiors.slides.${k}.text`, `Picture ${k + 1} text`, 200),
    ]),
  },
  {
    id: "prices",
    title: "Prices",
    text: "In Pakistani rupees. The site converts to US dollars with the rate below.",
    fields: [
      n("v6.pricing.plans.0.price", "Stills package, from (Rs)"),
      n("v6.pricing.plans.1.price", "Launch package (Rs)"),
      n("v6.pricing.calculator.interior", "Calculator: interior view (Rs)"),
      n("v6.pricing.calculator.exterior", "Calculator: exterior view (Rs)"),
      n("v6.pricing.calculator.aerial", "Calculator: aerial view (Rs)"),
      n("v6.pricing.calculator.drafting", "Calculator: 2D AutoCAD, per floor (Rs)"),
      n("v6.pricing.calculator.model", "Calculator: full 3D model (Rs)"),
      n("v6.pricing.calculator.filmPerSecond", "Calculator: film, per second (Rs)"),
      n("v6.pricing.calculator.pano", "Calculator: 360° room (Rs)"),
      n("v6.pricing.calculator.rush", "Rush delivery extra", "0.3 = +30%"),
      n("v6.pricing.usdRate", "Rupees per US dollar"),
      t("v6.pricing.note", "Small print under the prices", 200),
    ],
  },
  {
    id: "contact",
    title: "Contact",
    text: "Shown in the contact section and on the WhatsApp button.",
    fields: [
      t("contact.owner", "Name", 60),
      { path: "contact.phone", label: "Phone", kind: "phone" },
      { path: "contact.whatsapp", label: "WhatsApp number", kind: "phone", hint: "With country code, e.g. 923029855623" },
      t("contact.email", "E-mail", 120),
      t("v6.visit.address", "Address", 160),
      t("v6.visit.hours", "Opening hours", 80),
      t("v6.visit.mapQuery", "Place on the map", 160),
    ],
  },
];

export type SiteValues = Record<string, string | number>;

export function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);
}

/** Copy of `content` with the owner's changes laid over it. Uploaded pictures get the API address in front. */
export function applySiteValues<T>(content: T, values: SiteValues | null | undefined): T {
  if (!values || !Object.keys(values).length) return content;
  const out = structuredClone(content) as unknown as Record<string, unknown>;
  for (const [path, raw] of Object.entries(values)) {
    const keys = path.split(".");
    let o: Record<string, unknown> | unknown[] = out;
    let ok = true;
    for (const k of keys.slice(0, -1)) {
      const next = (o as Record<string, unknown>)[k];
      if (next == null || typeof next !== "object") {
        ok = false;
        break;
      }
      o = next as Record<string, unknown>;
    }
    if (!ok) continue;
    const v = typeof raw === "string" && raw.startsWith("/api/") ? `${PUBLIC_API}${raw}` : raw;
    (o as Record<string, unknown>)[keys[keys.length - 1]] = v;
  }
  return out as unknown as T;
}

/** On the server: the saved changes (empty if the backend can't be reached — the page then shows the originals). */
export async function loadSiteValues(): Promise<SiteValues> {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(`${API_URL}/api/site-content`, { cache: "no-store", signal: ctl.signal }); // changes show on the next visit
    clearTimeout(timer);
    if (!r.ok) return {};
    const b = (await r.json()) as { values?: SiteValues };
    return b.values ?? {};
  } catch {
    return {};
  }
}
