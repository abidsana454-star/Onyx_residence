"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/* Onyx Renders — Magnolia Trace stills (web/public/projects/magnolia/*.webp) */
export const MAGNOLIA_RENDERS = [
  { slug: "aerial-north", title: "Aerial · North", caption: "The full community from the north, with the green buffer all round." },
  { slug: "aerial", title: "Aerial · Main street", caption: "Both terrace rows along the central drive." },
  { slug: "aerial-wide", title: "Aerial · Wide", caption: "The site in its landscape, from the main road." },
  { slug: "drone-low", title: "Drone · Low pass", caption: "Rooflines, dormers and porches at eye-catching height." },
  { slug: "street", title: "Street view", caption: "Walking the drive: garages on the right, guest parking on the left." },
] as const;

const src = (slug: string, small = false) => `/projects/magnolia/${slug}${small ? "-960" : ""}.webp`;

export function RenderGallery({ brand = "#114046" }: { brand?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = MAGNOLIA_RENDERS.length;
  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n)), [n]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, go]);

  const [first, ...rest] = MAGNOLIA_RENDERS;

  return (
    <>
      <div className="mt-8 grid gap-3 md:grid-cols-4 md:grid-rows-2" data-render-gallery>
        <Tile r={first} i={0} big onOpen={setOpen} />
        {rest.map((r, k) => (
          <Tile key={r.slug} r={r} i={k + 1} onOpen={setOpen} />
        ))}
      </div>

      {open !== null && (
        <div className="fixed inset-0 z-[200] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Render viewer" data-render-lightbox>
          <div className="flex items-center justify-between px-5 py-4 text-white">
            <p className="text-[14px]">
              <span className="font-semibold">{MAGNOLIA_RENDERS[open].title}</span>
              <span className="ml-3 text-white/55">{open + 1} / {n}</span>
            </p>
            <button type="button" onClick={() => setOpen(null)} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="relative flex flex-1 items-center justify-center px-4 pb-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- Onyx Renders still */}
            <img src={src(MAGNOLIA_RENDERS[open].slug)} alt={MAGNOLIA_RENDERS[open].title} className="max-h-full max-w-full rounded-lg object-contain" />
            <button type="button" onClick={() => go(-1)} aria-label="Previous render" className="absolute left-4 grid h-12 w-12 place-items-center rounded-full bg-white/90 hover:bg-white" style={{ color: brand }}>
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next render" className="absolute right-4 grid h-12 w-12 place-items-center rounded-full bg-white/90 hover:bg-white" style={{ color: brand }}>
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>
          <p className="px-5 pb-6 text-center text-[13px] text-white/70">{MAGNOLIA_RENDERS[open].caption}</p>
        </div>
      )}
    </>
  );
}

function Tile({ r, i, big, onOpen }: { r: (typeof MAGNOLIA_RENDERS)[number]; i: number; big?: boolean; onOpen: (i: number) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(i)}
      className={`group relative overflow-hidden rounded-2xl bg-[#0b1214] text-left ${big ? "md:col-span-2 md:row-span-2" : ""}`}
      aria-label={`Open render: ${r.title}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Onyx Renders still */}
      <img
        src={src(r.slug, !big)}
        srcSet={big ? `${src(r.slug, true)} 960w, ${src(r.slug)} 1920w` : undefined}
        sizes={big ? "(max-width: 768px) 100vw, 640px" : undefined}
        alt={r.title}
        loading="lazy"
        className={`w-full object-cover transition-transform duration-700 group-hover:scale-[1.04] ${big ? "aspect-[16/10] md:aspect-auto md:h-full" : "aspect-[16/10]"}`}
      />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10 text-[13px] font-semibold text-white">{r.title}</span>
    </button>
  );
}
