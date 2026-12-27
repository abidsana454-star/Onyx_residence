"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Moon, Sun } from "lucide-react";
import { API_URL } from "@/lib/auth";
import type { SiteProfile } from "@/components/site/ProjectSiteView";
import { UnitSheet } from "@/components/site/UnitFinder";
import type { SiteUnit } from "@/lib/site";

/** Smaller WebP / AVIF copies made on upload (P9) — the browser picks the right size for the screen. */
type Sizes = { src: string; srcset: string; avifSrcset: string | null } | null;
type PublicView = { key: string; label: string; isDefault: boolean; frames: { day: ({ url: string | null; width: number; height: number; sizes?: Sizes } | null)[]; night: ({ url: string | null; sizes?: Sizes } | null)[] }; masks: { code: string; frame: number; points: [number, number][] }[] };
const FILL: Record<SiteUnit["status"], string> = { available: "rgba(31,157,85,.38)", reserved: "rgba(214,158,46,.42)", sold: "rgba(197,48,48,.42)" };
const LINE: Record<SiteUnit["status"], string> = { available: "#1F9D55", reserved: "#D69E2E", sold: "#C53030" };

/**
 * "Masterplan only" widget (P8 week 29): the camera views uploaded in the admin panel (week 25) with the unit masks
 * coloured by live status. Tap a home → its card. Arrows turn the camera when a view has several frames.
 */
export function MasterplanView({ p, units }: { p: SiteProfile; units: SiteUnit[] }) {
  const [views, setViews] = useState<PublicView[] | null>(null);
  const [vi, setVi] = useState(0);
  const [frame, setFrame] = useState(0);
  const [night, setNight] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<SiteUnit | null>(null);
  const byCode = useMemo(() => new Map(units.map((u) => [u.code, u])), [units]);

  useEffect(() => {
    fetch(`${API_URL}/api/projects/${encodeURIComponent(p.slug)}/views`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { views: [] }))
      .then((b: { views: PublicView[] }) => {
        const list = b.views.filter((v) => v.frames.day.some((f) => f?.url));
        setViews(list);
        setVi(Math.max(0, list.findIndex((v) => v.isDefault)));
      })
      .catch(() => setViews([]));
  }, [p.slug]);

  if (!views) return <div className="grid h-[420px] place-items-center text-[13px] text-[#6b7779]">Loading masterplan…</div>;
  if (!views.length)
    return (
      <div className="relative grid min-h-[420px] place-items-center overflow-hidden bg-[#0b1416] text-center text-white" data-masterplan-empty>
        {p.heroImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.heroImageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
        )}
        <div className="relative px-6">
          <p className="text-[22px] font-semibold">{p.name}</p>
          <p className="mt-2 text-[14px] text-white/80">{p.units.available} of {p.units.total} homes available</p>
          <p className="mt-4 text-[12px] text-white/60">The interactive masterplan opens here once its pictures are uploaded.</p>
        </div>
      </div>
    );

  const v = views[vi];
  const frames = v.frames.day;
  const f = Math.min(frame, frames.length - 1);
  const cur = (night && v.frames.night[f]?.url ? v.frames.night[f] : frames[f]) ?? null;
  const src = cur?.url || "";
  const sz = cur?.sizes ?? null;
  const size = frames[f] ?? { width: 16, height: 9 };
  const masks = v.masks.filter((m) => m.frame === f && byCode.has(m.code));
  const hasNight = v.frames.night.some((x) => x?.url);
  const money = (n: number | null) => (n === null ? (p.showPrices ? "—" : "Price on request") : `${p.currency} ${n.toLocaleString("en-US")}`);
  const step = (d: number) => setFrame((x) => (x + d + frames.length) % frames.length);
  const hovered = hover ? byCode.get(hover) : null;

  return (
    <div className="relative bg-[#0b1416]" dir="ltr" data-masterplan>
      <div className="relative w-full" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
        <picture>
          {sz?.avifSrcset && <source type="image/avif" srcSet={sz.avifSrcset} sizes="100vw" />}
          {sz && <source type="image/webp" srcSet={sz.srcset} sizes="100vw" />}
          <img src={src} alt={`${p.name} — ${v.label}`} className="absolute inset-0 h-full w-full select-none object-cover" draggable={false} data-has-sizes={sz ? "1" : undefined} />
        </picture>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          {masks.map((m) => {
            const u = byCode.get(m.code)!;
            return (
              <polygon
                key={m.code}
                points={m.points.map(([x, y]) => `${x},${y}`).join(" ")}
                fill={hover === m.code ? FILL[u.status].replace(/[\d.]+\)$/, ".65)") : FILL[u.status]}
                stroke={LINE[u.status]}
                strokeWidth={0.25}
                vectorEffect="non-scaling-stroke"
                className="cursor-pointer transition-[fill]"
                onMouseEnter={() => setHover(m.code)}
                onMouseLeave={() => setHover((h) => (h === m.code ? null : h))}
                onClick={() => setOpen(u)}
                data-mask={m.code}
              >
                <title>{`${u.code} · ${u.status}`}</title>
              </polygon>
            );
          })}
        </svg>
        {hovered && (
          <div className="pointer-events-none absolute left-3 top-3 rounded-xl bg-white/95 px-3 py-2 text-[13px] text-[#10181a] shadow-lg">
            <b>{hovered.code}</b> · {hovered.rooms} rooms · {hovered.area} m² · {hovered.status === "sold" ? "Sold" : money(hovered.price)}
          </div>
        )}
        {frames.length > 1 && (
          <>
            <button type="button" onClick={() => step(-1)} aria-label="Turn left" className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#10181a] shadow" data-mp-prev><ChevronLeft className="h-5 w-5" /></button>
            <button type="button" onClick={() => step(1)} aria-label="Turn right" className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#10181a] shadow" data-mp-next><ChevronRight className="h-5 w-5" /></button>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-[12px] text-white/85">
        <div className="flex flex-wrap gap-1">
          {views.length > 1 && views.map((x, i) => (
            <button key={x.key} type="button" onClick={() => (setVi(i), setFrame(0))} className={`rounded-full px-3 py-1 font-semibold ${i === vi ? "bg-white text-[#10181a]" : "bg-white/10"}`} data-mp-view={x.key}>{x.label}</button>
          ))}
          {hasNight && (
            <button type="button" onClick={() => setNight((n) => !n)} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 font-semibold" data-mp-night>
              {night ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />} {night ? "Day" : "Night"}
            </button>
          )}
        </div>
        <div className="flex gap-3">
          {(["available", "reserved", "sold"] as const).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5 capitalize"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: LINE[s] }} />{s} {p.units[s]}</span>
          ))}
        </div>
      </div>
      {open && <UnitSheet p={p} u={open} onClose={() => setOpen(null)} wa={p.whatsapp} money={money} />}
    </div>
  );
}
