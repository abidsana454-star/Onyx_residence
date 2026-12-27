"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { Box, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { PROJECT_MODELS } from "@/lib/projectModels";
import { fetchProjectMedia } from "@/lib/mediaApi";
import type { Branding, ContentBlock, Contact } from "@/lib/adminApi";
import { CinematicHero } from "@/components/cinematic/CinematicHero";

const ModelViewer = dynamic(() => import("@/components/viewer/ModelViewer").then((m) => m.ModelViewer), { ssr: false });

/** The project's 3D model: an uploaded one, else the one shipped for it (with surroundings + camera angles). */
function useProjectModel(slug: string) {
  const [url, setUrl] = useState<string | null>(PROJECT_MODELS[slug] ?? null);
  useEffect(() => {
    let alive = true;
    void fetchProjectMedia(slug).then((m) => alive && m?.model?.url && setUrl(m.model.url));
    return () => {
      alive = false;
    };
  }, [slug]);
  return url;
}

export type SiteProfile = {
  name: string; slug: string; city: string | null; tagline: string | null; heroImageUrl: string | null; published: boolean;
  branding: Branding; fonts: { id: string; css: string }[]; languages: string[]; defaultLanguage: string;
  content: Record<string, ContentBlock>; contact: Contact; currency: string; showPrices: boolean; whatsapp: string | null;
  units: { total: number; available: number; reserved: number; sold: number };
  sample: { code: string; section: string; floor: number; rooms: number; area: number; price: number | null; type: string | null }[];
};
const GOOGLE: Record<string, string> = { inter: "Inter:wght@400;600", montserrat: "Montserrat:wght@400;600", "dm-sans": "DM+Sans:wght@400;600", playfair: "Playfair+Display:wght@500;600", cormorant: "Cormorant+Garamond:wght@500;600", lora: "Lora:wght@500;600" };
export const LANG_LABEL: Record<string, string> = { en: "English", ur: "اردو", ar: "العربية" };
export const onColor = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#0B1416" : "#FFFFFF";
};
export const fontCss = (p: SiteProfile, id: string) => p.fonts.find((f) => f.id === id)?.css ?? "inherit";

/** Loads the project's Google fonts + favicon and sets the tab title (preview link, project site, widget). */
export function useProjectHead(p: SiteProfile | null, title: (p: SiteProfile) => string) {
  useEffect(() => {
    if (!p) return;
    const fam = [GOOGLE[p.branding.headingFont], GOOGLE[p.branding.bodyFont]].filter(Boolean).join("&family=");
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `https://fonts.googleapis.com/css2?family=${fam}&display=swap` });
    document.head.appendChild(link);
    document.title = title(p);
    let icon: HTMLLinkElement | null = null;
    if (p.branding.faviconUrl) {
      icon = Object.assign(document.createElement("link"), { rel: "icon", href: p.branding.faviconUrl });
      document.head.appendChild(icon);
    }
    return () => {
      link.remove();
      icon?.remove();
    };
  }, [p, title]);
}

/**
 * The project as buyers see it: header, hero, about, availability, sample units, contact.
 * Used by the private preview link (week 27), the project's own domain (P8 week 28) and the "full" widget mode (week 29).
 */
export function ProjectSiteView({ p, banner, children, initialLang, root = {} }: { p: SiteProfile; banner?: ReactNode; children?: (ctx: { lang: string; font: (id: string) => string }) => ReactNode; initialLang?: string; root?: Record<`data-${string}`, string | boolean> }) {
  const [lang, setLang] = useState(initialLang ?? p.defaultLanguage);
  const b = p.branding;
  const model = useProjectModel(p.slug);
  const font = (id: string) => fontCss(p, id);
  const c = p.content[lang] ?? p.content[p.defaultLanguage] ?? ({} as Partial<ContentBlock>);
  const rtl = lang === "ur" || lang === "ar";
  // the project's own picture; the Onyx demo project shows the demo renders
  const heroSlides = p.heroImageUrl
    ? [{ src: p.heroImageUrl, alt: p.name }]
    : p.slug === "aurelia-residences"
      ? [
          { src: "/renders/hero/hero.webp", alt: p.name, pos: "50% 55%" },
          { src: "/renders/onyx-hero.webp", alt: "", pos: "60% 50%" },
          { src: "/renders/story/night.webp", alt: "", pos: "50% 55%" },
        ]
      : [];
  const prices = p.sample.map((u) => u.price).filter((x): x is number => typeof x === "number" && x > 0);
  const fromPrice = prices.length ? Math.min(...prices) : null;
  const shortMoney = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
  const money = (n: number | null) => (n === null ? (p.showPrices ? "Sold" : "Price on request") : `${p.currency} ${n.toLocaleString("en-US")}`);

  return (
    <div className="min-h-screen bg-white text-[#10181a]" style={{ fontFamily: font(b.bodyFont) }} dir={rtl ? "rtl" : "ltr"} lang={lang} data-project-site {...root}>
      {banner}
      <header className="flex items-center justify-between px-6 py-4 sm:px-10" style={{ background: b.primaryColor, color: onColor(b.primaryColor) }}>
        {b.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.logoUrl} alt={p.name} className="h-9 max-w-[180px] object-contain" />
        ) : (
          <span className="text-[20px] font-semibold tracking-wide" style={{ fontFamily: font(b.headingFont) }}>{p.name}</span>
        )}
        {p.languages.length > 1 && (
          <div className="flex gap-1" dir="ltr">
            {p.languages.map((l) => (
              <button key={l} onClick={() => setLang(l)} className="rounded-full px-3 py-1 text-[12px] font-semibold" style={lang === l ? { background: b.accentColor, color: onColor(b.accentColor) } : { opacity: 0.8 }} data-preview-lang={l}>{LANG_LABEL[l] ?? l}</button>
            ))}
          </div>
        )}
      </header>
      {/* cinematic hero (client request Dec 2026): the project's own picture, key numbers, next steps */}
      {heroSlides.length ? (
        <div dir="ltr">
          <CinematicHero
            compact
            slides={heroSlides}
            eyebrow={p.city ?? undefined}
            upper={false}
            title={c.headline || p.name}
            text={c.tagline || p.tagline || undefined}
            accent={b.accentColor}
            stats={[
              { value: String(p.units.available), label: "homes available" },
              { value: String(p.units.total), label: "homes in the project" },
              ...(p.showPrices && fromPrice ? [{ value: shortMoney(fromPrice), label: `from (${p.currency})` }] : []),
            ]}
            location={p.contact.address || p.city}
            nav={[
              { label: "Home", href: "#about" },
              ...(model ? [{ label: "3D", href: "#model" }] : []),
              { label: "Homes", href: "#homes" },
              { label: "Contact", href: "#contact" },
            ]}
            links={[
              { label: "See the homes", href: "#homes", primary: true },
              ...(p.whatsapp ? [{ label: c.ctaLabel || "WhatsApp us", href: p.whatsapp, external: true }] : []),
            ]}
          />
        </div>
      ) : (
        <section className="relative overflow-hidden">
          <div className="relative px-6 py-20 sm:px-10" style={{ background: `linear-gradient(135deg, ${b.primaryColor}18, ${b.accentColor}30)` }}>
            <p className="text-[12px] font-semibold uppercase tracking-[0.25em]" style={{ color: b.accentColor }}>{p.city}</p>
            <h1 className="mt-3 max-w-3xl text-[44px] leading-[1.05] sm:text-[58px]" style={{ fontFamily: font(b.headingFont) }}>{c.headline || p.name}</h1>
            {(c.tagline || p.tagline) && <p className="mt-3 max-w-xl text-[17px] opacity-90">{c.tagline || p.tagline}</p>}
            <div className="mt-6 flex flex-wrap gap-2">
              {p.whatsapp && <a href={p.whatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-[14px] font-semibold" style={{ background: b.accentColor, color: onColor(b.accentColor) }}><MessageCircle className="h-4 w-4" />{c.ctaLabel || "WhatsApp us"}</a>}
            </div>
          </div>
        </section>
      )}
      {model && (
        <section id="model" className="mx-auto max-w-6xl px-6 pt-12 sm:px-10" data-site-model>
          <div className="mb-4 flex items-end justify-between gap-4">
            <h2 className="flex items-center gap-2 text-[26px]" style={{ fontFamily: font(b.headingFont) }}>
              <Box className="h-5 w-5" style={{ color: b.accentColor }} /> {p.name} in 3D
            </h2>
            <p className="text-[13px] text-[#6b7779]">Drag to turn · scroll to zoom · pick an angle below</p>
          </div>
          <div className="relative h-[68vh] min-h-[420px] overflow-hidden rounded-3xl bg-[#0b1416]">
            <ModelViewer src={model} className="absolute inset-0 h-full w-full" zoom={1.1} />
          </div>
        </section>
      )}
      <main id="about" className="mx-auto grid max-w-6xl gap-10 px-6 py-12 sm:px-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          {c.about && <p className="whitespace-pre-line text-[16px] leading-relaxed text-[#38464a]">{c.about}</p>}
          <div className="mt-8 grid grid-cols-3 gap-3 text-center" dir="ltr">
            {([["Available", p.units.available], ["Reserved", p.units.reserved], ["Sold", p.units.sold]] as const).map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-[#e3e7e8] p-4"><p className="text-[28px] font-semibold" style={{ fontFamily: font(b.headingFont), color: b.primaryColor }}>{v}</p><p className="text-[12px] text-[#6b7779]">{k}</p></div>
            ))}
          </div>
          {p.sample.length > 0 && (
            <div id="homes" className="mt-8 overflow-x-auto rounded-2xl border border-[#e3e7e8]" dir="ltr">
              <table className="w-full text-[14px]">
                <thead className="bg-[#f6f8f8] text-left text-[11px] uppercase tracking-[0.1em] text-[#6b7779]"><tr><th className="px-4 py-2.5">Unit</th><th className="px-3 py-2.5">Rooms</th><th className="px-3 py-2.5">Area</th><th className="px-3 py-2.5 text-right">Price</th></tr></thead>
                <tbody>{p.sample.map((u) => <tr key={u.code} className="border-t border-[#eef1f1]"><td className="px-4 py-2.5 font-semibold">{u.code}</td><td className="px-3 py-2.5">{u.rooms}</td><td className="px-3 py-2.5">{u.area} m²</td><td className="px-3 py-2.5 text-right">{money(u.price)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          {c.disclaimer && <p className="mt-8 whitespace-pre-line text-[12px] leading-relaxed text-[#8a9597]">{c.disclaimer}</p>}
        </div>
        {(p.contact.name || p.contact.phone || p.contact.email || p.contact.address || c.contactNote) && <aside id="contact" className="h-fit rounded-2xl border border-[#e3e7e8] p-5">
          <p className="text-[18px] font-semibold" style={{ fontFamily: font(b.headingFont) }}>{p.contact.name || "Contact"}</p>
          {c.contactNote && <p className="mt-1 text-[13px] text-[#6b7779]">{c.contactNote}</p>}
          <ul className="mt-4 space-y-2.5 text-[14px]" dir="ltr">
            {p.contact.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4" style={{ color: b.accentColor }} />{p.contact.phone}</li>}
            {p.contact.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4" style={{ color: b.accentColor }} />{p.contact.email}</li>}
            {p.contact.address && <li className="flex items-center gap-2"><MapPin className="h-4 w-4" style={{ color: b.accentColor }} />{p.contact.address}</li>}
          </ul>
        </aside>}
      </main>
      {children?.({ lang, font })}
    </div>
  );
}
