"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Images, X } from "lucide-react";
import { VILLA_GALLERY, villaRenderSrc } from "@/data/villaGallery";
import { cn } from "@/utils/cn";

/** Onyx Villa — the client's 3D renders (exterior, foyer, living, dining & kitchen, leisure, outdoor) with a full-screen viewer. */
export function VillaGallery() {
  const [group, setGroup] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const list = useMemo(() => VILLA_GALLERY.filter((g) => !group || g.id === group).flatMap((g) => g.renders.map((r) => ({ ...r, group: g.title }))), [group]);
  const total = VILLA_GALLERY.reduce((n, g) => n + g.renders.length, 0);
  const shown = all || group ? list : list.slice(0, 8);
  const n = list.length;
  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n)), [n]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);
  // preload the neighbours so arrows feel instant
  useEffect(() => {
    if (open === null) return;
    for (const d of [1, -1]) new Image().src = villaRenderSrc(list[(open + d + n) % n].slug);
  }, [open, list, n]);

  return (
    <section className="space-y-3" data-villa-gallery>
      <div className="flex flex-col gap-2 @3xl:flex-row @3xl:items-end @3xl:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-[24px] font-medium text-ink-950"><Images className="h-5 w-5 text-accent-300" /> The villa in renders</h2>
          <p className="text-[13px] text-ink-600">{total} stills by Onyx Renders — tap one to open it full screen.</p>
        </div>
        <div className="no-scrollbar flex min-w-0 max-w-full gap-1 overflow-x-auto rounded-full bg-surface p-1 ring-1 ring-line">
          {[null, ...VILLA_GALLERY.map((g) => g.id)].map((id) => (
            <button
              key={id ?? "all"}
              type="button"
              onClick={() => setGroup(id)}
              className={cn("whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors", group === id ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900")}
              data-gallery-group={id ?? "all"}
            >
              {id ? VILLA_GALLERY.find((g) => g.id === id)!.title : "All"}
            </button>
          ))}
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-2 @3xl:grid-cols-3 @6xl:grid-cols-4">
        {shown.map((r, i) => (
          <li key={r.slug} className={cn(i === 0 && !group && "col-span-2 row-span-2")}>
            <button type="button" onClick={() => setOpen(i)} className="group relative block h-full w-full overflow-hidden rounded-xl bg-[#0b1214] text-left" aria-label={`Open render: ${r.title}`} data-gallery-tile={r.slug}>
              {/* eslint-disable-next-line @next/next/no-img-element -- Onyx Renders still */}
              <img src={villaRenderSrc(r.slug, !(i === 0 && !group))} alt={r.title} loading={i < 4 ? "eager" : "lazy"} className="aspect-[16/9] h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2 pt-8 text-[12px] font-semibold text-white">{r.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {!group && !all && list.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="mx-auto block rounded-full px-5 py-2 text-[13px] font-semibold text-accent-300 ring-1 ring-line hover:bg-white/5" data-gallery-more>
          Show all {list.length} renders
        </button>
      )}

      {open !== null && (
        <div className="fixed inset-0 z-[200] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Render viewer" data-gallery-lightbox>
          <div className="flex items-center justify-between px-5 py-4 text-white">
            <p className="text-[14px]">
              <span className="text-white/55">{list[open].group} · </span>
              <span className="font-semibold">{list[open].title}</span>
              <span className="ml-3 text-white/55">{open + 1} / {n}</span>
            </p>
            <button type="button" onClick={() => setOpen(null)} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-5 w-5" /></button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- Onyx Renders still */}
            <img key={list[open].slug} src={villaRenderSrc(list[open].slug)} alt={list[open].title} className="max-h-full max-w-full rounded-lg object-contain" />
            <button type="button" onClick={() => go(-1)} aria-label="Previous render" className="absolute left-4 grid h-12 w-12 place-items-center rounded-full bg-white/90 text-[#114046] hover:bg-white"><ChevronLeft className="h-6 w-6" /></button>
            <button type="button" onClick={() => go(1)} aria-label="Next render" className="absolute right-4 grid h-12 w-12 place-items-center rounded-full bg-white/90 text-[#114046] hover:bg-white" data-gallery-next><ChevronRight className="h-6 w-6" /></button>
          </div>
          <p className="px-5 pb-6 text-center text-[13px] text-white/70">{list[open].caption}</p>
        </div>
      )}
    </section>
  );
}
