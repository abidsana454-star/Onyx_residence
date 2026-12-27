import { pilot } from "./pilot";

/**
 * Platform-wide brand + market settings.
 * Change these in one place (or via NEXT_PUBLIC_* env vars) — every page follows.
 */
export const brand = {
  name: "Onyx Renders",
  tagline: "3D Renders • Virtual Tours • Sales",
  /** Public site URL — used for SEO (canonical links, sitemap, Open Graph). */
  /**
   * Public address of THIS app (canonical URLs, sitemap, Open Graph). No domain is bought yet, so:
   * NEXT_PUBLIC_SITE_URL if set → the Vercel production address (set automatically on Vercel) → localhost.
   * Never a domain we don't own (links would open someone else's site).
   */
  siteUrl: (
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    "http://localhost:3000"
  ).replace(/\/$/, ""),
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "sales@onyxrenders.com",
  /** WhatsApp number in international format without "+" (e.g. 923001234567). Empty = button hidden. */
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP ?? "",
  colors: {
    navy: "#0c2226",
    /** Logo teal (from the Onyx Renders logo). */
    teal: "#223f45",
    navyDeep: "#061214",
    blue: "#2f6f78",
    blueLight: "#5fa9b2",
    silver: "#b9c0cc",
  },
} as const;

/** The project shown on the explorer (first client / demo project). */
export const project = {
  slug: process.env.NEXT_PUBLIC_PROJECT_SLUG ?? "aurelia-residences",
  // pilot project (src/config/pilot.json, written by tools/pilot) — falls back to the demo values
  name: pilot.project.name || "Onyx Residences",
  city: pilot.project.city || "Lahore",
  /** Pilot client's own logo (white-label). Empty = Onyx Renders logo. */
  clientLogo: pilot.brand.logo || "",
  clientName: pilot.brand.clientName || "",
  /**
   * Project setting (P5 day 97): show prices to the public? "0" hides every price (unit page, share card, PDF,
   * Google data, start page) and shows "Price on request" instead. Default: shown.
   */
  showPrices: process.env.NEXT_PUBLIC_SHOW_PRICES ? process.env.NEXT_PUBLIC_SHOW_PRICES !== "0" : pilot.project.showPrices !== false,
  country: "PK",
  description:
    pilot.project.description || "Premium apartments with live availability, interactive masterplan, floor plans and instant enquiries.",
  /**
   * Start page "Location" cards — DEMO values, replace with the real project's surroundings before launch.
   * minutes = drive time from the gate.
   */
  nearby: [
    { minutes: 5, place: "The ring road", note: "Straight onto the city's main loop" },
    { minutes: 8, place: "Schools & colleges", note: "Three within an easy school run" },
    { minutes: 10, place: "Shopping & dining", note: "Malls, cafés and the weekend market" },
    { minutes: 15, place: "Hospital", note: "24-hour emergency and specialists" },
  ],
} as const;

export type Currency = "PKR" | "USD";
export type AreaUnit = "sqft" | "m2";

export const market = {
  defaultCurrency: "PKR" as Currency,
  defaultAreaUnit: "sqft" as AreaUnit,
  /** PKR per 1 USD. Update regularly (or load from an FX API later). */
  usdPkrRate: Number(process.env.NEXT_PUBLIC_USD_PKR_RATE ?? 280),
};
