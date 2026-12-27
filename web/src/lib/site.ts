"use client";

import { API_URL } from "@/lib/auth";
import type { SiteProfile } from "@/components/site/ProjectSiteView";

/* P8 (weeks 28–29): project sites on their own domain + the embeddable widget. */

export type DomainStatus = "pending" | "active" | "failed";
export type SiteDomain = { host: string; status: DomainStatus; addedAt: string; checkedAt: string | null; message: string | null };
export type Intro = { enabled: boolean; tagline: string; buttonLabel: string; imageUrl: string | null };
export type EmbedMode = "full" | "masterplan" | "finder";
export const EMBED_MODES: { id: EmbedMode; label: string; hint: string }[] = [
  { id: "full", label: "Full app", hint: "Project page: intro text, availability, units, contact" },
  { id: "masterplan", label: "Masterplan only", hint: "The aerial picture — tap a home to see it" },
  { id: "finder", label: "Unit finder only", hint: "Filter by rooms, status and price" },
];
export type EmbedSettings = { enabled: boolean; allowedOrigins: string[]; modes: EmbedMode[] };
export type SiteSettings = { subdomain: string | null; domains: SiteDomain[]; intro: Intro; embed: EmbedSettings };
export type SiteAdmin = { site: SiteSettings; urls: { primary: string | null; all: string[] }; root: string; cnameTarget: string; webUrl: string; suggestion: string; published: boolean; slug: string };

export type SiteUnit = { code: string; section: string; floor: number; rooms: number; area: number; terrace: number | null; price: number | null; status: "available" | "reserved" | "sold"; orientation: string | null; type: string | null };
export type SiteData = { project: SiteProfile; intro: Intro; urls: string[]; embedModes: EmbedMode[]; hasMasterplan: boolean; units: SiteUnit[] };

export async function fetchSite(slug: string, tries = 3): Promise<{ ok: true; data: SiteData } | { ok: false; status: number; message: string }> {
  try {
    const r = await fetch(`${API_URL}/api/sites/${encodeURIComponent(slug)}`, { cache: "no-store", credentials: "include" });
    // busy server: wait a moment and try again instead of showing an error inside the client's website
    if ((r.status === 429 || r.status >= 502) && tries > 1) {
      await new Promise((ok) => setTimeout(ok, (4 - tries) * 1500));
      return fetchSite(slug, tries - 1);
    }
    const b = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, status: r.status, message: b?.error?.message ?? "Project not found" };
    return { ok: true, data: b as SiteData };
  } catch {
    return { ok: false, status: 0, message: "Server not reachable. Please try again in a moment." };
  }
}

export function formatBytes(n: number) {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i >= 2 ? 1 : 0)} ${u[i]}`;
}

/** The code a client pastes into their website. */
export function embedCode(o: { webUrl: string; slug: string; mode: EmbedMode; method: "script" | "iframe"; height: number }) {
  const src = `${o.webUrl}/embed/${o.slug}?mode=${o.mode}`;
  if (o.method === "iframe")
    return `<iframe src="${src}" title="Interactive ${o.mode === "finder" ? "unit finder" : o.mode === "masterplan" ? "masterplan" : "project"}" style="width:100%;height:${o.height}px;border:0;display:block" loading="lazy" allow="fullscreen; clipboard-write" allowfullscreen></iframe>`;
  return `<div data-onyx-embed data-project="${o.slug}" data-mode="${o.mode}" data-min-height="${o.height}"></div>\n<script src="${o.webUrl}/embed.js" async></script>`;
}

/** Inside the widget: tell the page around us how tall we are (embed.js sets the iframe height). */
export function reportHeight(slug: string, mode: EmbedMode) {
  if (typeof window === "undefined" || window.parent === window) return () => {};
  let last = 0;
  const send = () => {
    const h = Math.ceil(document.documentElement.scrollHeight);
    if (Math.abs(h - last) < 2) return;
    last = h;
    // height isn't secret, so any parent may read it; embed.js only accepts it from our own origin
    window.parent.postMessage({ type: "onyx:embed:height", slug, mode, height: h }, "*");
  };
  const ro = new ResizeObserver(send);
  ro.observe(document.documentElement);
  ro.observe(document.body);
  window.addEventListener("load", send);
  send();
  return () => {
    ro.disconnect();
    window.removeEventListener("load", send);
  };
}
