"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, Pause, Play } from "lucide-react";
import { useInView } from "@/lib/useInView";
import { cn } from "@/utils/cn";

type Item = { src: string; title: string; w?: number; h?: number };

const SLIDE_MS = 5000;

/**
 * Gallery slideshow: one big picture at a time — slow Ken Burns zoom, cross-fade to the next every 5 s, a progress
 * line, arrows, counter and a thumbnail strip. Pauses on hover and when off screen; portrait pictures sit on a
 * blurred copy of themselves. onOpen opens the full-screen viewer.
 */
export function Slideshow({ items, onOpen }: { items: Item[]; onOpen: (k: number) => void }) {
  const [k, setK] = useState(0);
  const [hover, setHover] = useState(false);
  const [paused, setPaused] = useState(false);
  const [ref, inView] = useInView<HTMLDivElement>(0.35);
  const thumbs = useRef<HTMLDivElement>(null);
  const n = items.length;
  const go = (d: number) => setK((x) => (x + d + n) % n);
  const running = inView && !hover && !paused && n > 1;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => go(1), SLIDE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, running]);
  useEffect(() => setK(0), [items]);
  useEffect(() => {
    // centre the active thumbnail inside the strip only (never scroll the page)
    const box = thumbs.current;
    const el = box?.children[k] as HTMLElement | undefined;
    if (box && el) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.clientWidth) / 2, behavior: "smooth" });
  }, [k]);
  if (!n) return null;
  return (
    <div ref={ref} className="mt-12" data-slideshow>
      <div
        className="group relative aspect-[4/3] overflow-hidden rounded-[24px] bg-[#0e3035] sm:aspect-[16/9]"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(1);
          if (e.key === "ArrowLeft") go(-1);
        }}
        aria-roledescription="carousel"
        aria-label="Our work"
      >
        {items.map((it, i) => {
          const on = i === k;
          const portrait = it.w && it.h ? it.h > it.w : false;
          return (
            <div
              key={it.src}
              className={cn("absolute inset-0 transition-opacity duration-[1200ms] ease-in-out", on ? "opacity-100" : "opacity-0")}
              aria-hidden={!on}
              data-slide={i}
              data-on={on ? "1" : "0"}
            >
              {portrait && (
                <img src={it.src} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
              )}
              <img
                src={it.src}
                alt={it.title}
                loading={i < 2 ? "eager" : "lazy"}
                className={cn(
                  "absolute inset-0 h-full w-full will-change-transform",
                  portrait ? "object-contain" : "object-cover",
                  on ? "v6-kenburns" : ""
                )}
                style={{ animationDirection: i % 2 ? "reverse" : "normal", animationPlayState: running ? "running" : "paused" }}
              />
            </div>
          );
        })}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(14,48,53,0.25)_0%,transparent_30%,transparent_60%,rgba(14,48,53,0.8)_100%)]" />

        <div className="absolute bottom-6 left-6 right-28 sm:bottom-8 sm:left-8">
          <p className="text-[12px] font-semibold tabular-nums tracking-[0.18em] text-white/70">
            {String(k + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
          </p>
          <p
            key={items[k].src}
            className="v6-caption-in mt-2 text-[clamp(22px,2.6vw,36px)] font-semibold tracking-[-0.02em] text-white"
            data-slide-title
          >
            {items[k].title}
          </p>
        </div>

        <div className="absolute bottom-6 right-6 flex items-center gap-2 sm:bottom-8 sm:right-8">
          <button
            onClick={() => setPaused((v) => !v)}
            aria-label={paused ? "Play" : "Pause"}
            className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white hover:text-[#114046]"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
          <button
            onClick={() => onOpen(k)}
            aria-label="Full screen"
            className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white hover:text-[#114046]"
            data-slide-open
          >
            <Expand className="h-4 w-4" />
          </button>
        </div>
        {n > 1 && (
          <>
            <button
              onClick={() => go(-1)}
              aria-label="Previous"
              className="absolute left-4 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#114046] opacity-0 shadow-lg transition group-hover:opacity-100 sm:left-6"
              data-slide-prev
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              onClick={() => go(1)}
              aria-label="Next"
              className="absolute right-4 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#114046] opacity-0 shadow-lg transition group-hover:opacity-100 sm:right-6"
              data-slide-next
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
        {/* progress of the current slide */}
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/15">
          <div
            key={`${k}-${running}`}
            className="h-full origin-left bg-white"
            style={{
              animation: running ? `v6Progress ${SLIDE_MS}ms linear forwards` : "none",
              transform: running ? undefined : "scaleX(0)",
            }}
          />
        </div>
      </div>

      {n > 1 && (
        <div ref={thumbs} className="no-scrollbar relative mt-4 flex gap-3 overflow-x-auto pb-1" role="tablist" aria-label="Pictures">
          {items.map((it, i) => (
            <button
              key={it.src}
              role="tab"
              aria-selected={i === k}
              onClick={() => setK(i)}
              className={cn(
                "relative h-16 w-28 shrink-0 overflow-hidden rounded-xl transition-all duration-300 sm:h-20 sm:w-36",
                i === k ? "ring-2 ring-[#114046] ring-offset-2" : "opacity-55 hover:opacity-100"
              )}
              data-thumb={i}
            >
              <img src={it.src} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
