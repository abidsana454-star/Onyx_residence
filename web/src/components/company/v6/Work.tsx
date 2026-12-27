"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import type { TourRoom } from "@/lib/mediaApi";
import { Reveal, RevealTitle } from "../Reveal";
import { Dim } from "./Dim";
import { Gallery } from "./Gallery";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";
import type { InsideRoom } from "../StepInside";

const PanoViewer = dynamic(() => import("@/components/viewer/PanoViewer").then((m) => m.PanoViewer), { ssr: false });

type Item = { src: string; title: string; w?: number; h?: number };
type Tab = { id: string; label: string; items: Item[] };

/**
 * Our work: tabs (Portfolio / Exterior / Interior / Amenities / 360° tour). Each picture tab is a slideshow (Ken Burns,
 * auto-advance, thumbnails); the expand button opens a full-screen viewer with arrows (keyboard too). The 360° tab opens
 * the walk-through rooms.
 */
export function Work({
  kicker,
  title,
  note,
  tabs,
  rooms,
}: {
  kicker: string;
  title: string[];
  note: string;
  tabs: Tab[];
  rooms: InsideRoom[];
}) {
  const [tabId, setTabId] = useState(tabs[0]?.id);
  const [open, setOpen] = useState<number | null>(null);
  const [auto, setAuto] = useState(true);
  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  const tour: TourRoom[] = useMemo(
    () =>
      rooms.map((r, k) => ({ id: r.id, name: r.name, tour: "Onyx Tower", order: k, startYaw: r.startYaw, url: r.pano, links: r.links })),
    [rooms]
  );
  const items = tab?.items ?? [];
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((o) => (o === null ? o : (o + 1) % items.length));
      if (e.key === "ArrowLeft") setOpen((o) => (o === null ? o : (o - 1 + items.length) % items.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, items.length]);
  // full-screen viewer plays as a slideshow (4 s per picture) until paused
  useEffect(() => {
    if (open === null || !auto || items.length < 2) return;
    const t = setTimeout(() => setOpen((o) => (o === null ? o : (o + 1) % items.length)), 4000);
    return () => clearTimeout(t);
  }, [open, auto, items.length]);
  if (!tab) return null;
  return (
    <section id="work" className="scroll-mt-20 bg-white px-5 py-24 sm:px-10 sm:py-32" data-v6-work>
      <div className="mx-auto max-w-[1600px]">
        <Dim label={kicker} className="mb-10" />
        <div className="flex flex-wrap items-end justify-between gap-8">
          <div>
            <RevealTitle
              lines={title}
              className="mt-4 text-[clamp(36px,5vw,72px)] font-normal leading-[1.02] tracking-[-0.03em] text-[#0e3035]"
            />
          </div>
          <Reveal delay={150}>
            <div
              className={cn("flex flex-wrap gap-1 rounded-full bg-[#f3f4f6] p-1", tabs.length < 2 && "hidden")}
              role="tablist"
              aria-label="Work"
            >
              {tabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={t.id === tab.id}
                  onClick={() => {
                    setTabId(t.id);
                    track("filter_used", { filter: "work_tab", value: t.id });
                  }}
                  className={cn(
                    "rounded-full px-5 py-2.5 text-[13px] font-medium transition-all duration-300",
                    t.id === tab.id ? "bg-[#114046] text-white shadow" : "text-[#6b7280] hover:text-[#114046]"
                  )}
                  data-work-tab={t.id}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </Reveal>
        </div>

        {tab.id === "tour" ? (
          <div
            key="tour"
            className="v6-tab-in relative mt-12 aspect-[4/3] overflow-hidden rounded-[24px] bg-[#0e3035] sm:aspect-[16/9]"
            data-work-tour
          >
            <PanoViewer rooms={tour} startId={rooms[0]?.id} className="absolute inset-0 h-full w-full" />
          </div>
        ) : (
          <Gallery
            key={tab.id}
            items={items}
            onOpen={(k) => {
              setOpen(k);
              track("item_opened", { item: "work", src: items[k]?.src });
            }}
          />
        )}
        <p className="mt-6 text-[12px] text-[#7d7d7d]">{note}</p>
      </div>

      {open !== null && items[open] && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0e3035]/95 p-4 backdrop-blur-sm sm:p-10"
          role="dialog"
          aria-label={items[open].title}
          onClick={() => setOpen(null)}
          data-work-lightbox
        >
          <img
            key={items[open].src}
            src={items[open].src}
            alt={items[open].title}
            className="v6-zoom-in max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          {auto && items.length > 1 && (
            <div className="absolute inset-x-0 top-0 h-[3px] bg-white/10">
              <div key={open} className="h-full origin-left bg-white" style={{ animation: "v6Progress 4000ms linear forwards" }} />
            </div>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setAuto((v) => !v);
            }}
            aria-label={auto ? "Pause slideshow" : "Play slideshow"}
            className="absolute right-20 top-5 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
            data-lightbox-play
          >
            {auto ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[14px] font-medium text-white/85">
            {items[open].title} · {open + 1}/{items.length}
          </p>
          <button
            onClick={() => setOpen(null)}
            aria-label="Close"
            className="absolute right-5 top-5 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          {items.length > 1 && (
            <>
              <button
                onClick={(e) => (e.stopPropagation(), setOpen((open - 1 + items.length) % items.length))}
                aria-label="Previous"
                className="absolute left-4 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                onClick={(e) => (e.stopPropagation(), setOpen((open + 1) % items.length))}
                aria-label="Next"
                className="absolute right-4 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
