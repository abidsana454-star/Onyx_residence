"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";

type Item = { src: string; title: string; w?: number; h?: number };

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Cinematic gallery: the pictures stand side by side as a film strip; scrolling the page down slides the strip
 * sideways (the section stays pinned), each picture drifts inside its frame (parallax), the one in the middle is
 * named with a big counter, and a "View" cursor follows the mouse. Click opens the full-screen slideshow.
 * Phones get a swipe strip instead of the pinned scroll.
 */
export function Gallery({ items, onOpen }: { items: Item[]; onOpen: (k: number) => void }) {
  const outer = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [extra, setExtra] = useState(0); // how far the strip must travel
  const [prog, setProg] = useState(0);
  const [mobile, setMobile] = useState(false);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

  useIso(() => {
    const measure = () => {
      setMobile(window.innerWidth < 768);
      const t = track.current;
      if (t) setExtra(Math.max(0, t.scrollWidth - window.innerWidth + 80));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (track.current) ro.observe(track.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [items]);

  useEffect(() => {
    if (mobile) return;
    let raf = 0;
    let cur = 0;
    const tick = () => {
      const el = outer.current;
      if (el) {
        const r = el.getBoundingClientRect();
        const target = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
        cur += (target - cur) * 0.12;
        if (Math.abs(target - cur) < 0.0005) cur = target;
        setProg((o) => (Math.abs(o - cur) > 0.0003 ? cur : o));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mobile]);

  const active = Math.min(items.length - 1, Math.round(prog * (items.length - 1)));
  const cur = items[active];

  if (mobile)
    return (
      <div className="no-scrollbar -mx-5 mt-10 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2" data-gallery data-mobile>
        {items.map((it, k) => (
          <button
            key={it.src}
            onClick={() => onOpen(k)}
            className="relative h-[62vh] shrink-0 snap-center overflow-hidden rounded-[20px] bg-[#f3f4f6]"
            style={{ aspectRatio: it.w && it.h ? `${Math.min(it.w / it.h, 1.1)}` : "0.8" }}
            data-gallery-item
          >
            <img src={it.src} alt={it.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0e3035]/80 to-transparent p-4 pt-10 text-left text-[14px] font-semibold text-white">
              {it.title}
            </span>
          </button>
        ))}
      </div>
    );

  return (
    <div ref={outer} className="relative mt-6" style={{ height: `calc(100vh + ${extra}px)` }} data-gallery>
      <div className="sticky top-0 flex h-[100vh] flex-col justify-center overflow-hidden">
        <div className="flex items-end justify-between pb-6">
          <div className="flex items-baseline gap-4">
            <span
              className="text-[clamp(48px,6vw,96px)] font-light leading-none tracking-[-0.04em] text-[#0e3035] tabular-nums"
              data-gallery-count
            >
              {String(active + 1).padStart(2, "0")}
            </span>
            <span className="text-[14px] text-[#7d7d7d]">/ {String(items.length).padStart(2, "0")}</span>
          </div>
          <p
            key={cur?.src}
            className="v6-caption-in max-w-[50%] text-right text-[clamp(18px,1.8vw,26px)] font-semibold tracking-[-0.01em] text-[#0e3035]"
            data-gallery-title
          >
            {cur?.title}
          </p>
        </div>

        <div
          ref={track}
          className="flex h-[62vh] w-max gap-5 will-change-transform"
          style={{ transform: `translate3d(${-prog * extra}px,0,0)` }}
          onMouseMove={(e) => setCursor({ x: e.clientX, y: e.clientY })}
          onMouseLeave={() => setCursor(null)}
        >
          {items.map((it, k) => {
            const ratio = it.w && it.h ? it.w / it.h : 1.6;
            const d = k / Math.max(1, items.length - 1) - prog; // -1..1 distance from the middle
            return (
              <button
                key={it.src}
                onClick={() => onOpen(k)}
                className={cn(
                  "group relative h-full shrink-0 cursor-none overflow-hidden rounded-[22px] bg-[#f3f4f6] transition-[filter,opacity] duration-500",
                  k === active ? "opacity-100" : "opacity-80 saturate-[0.85]"
                )}
                style={{ aspectRatio: `${Math.min(Math.max(ratio, 0.62), 1.9)}` }}
                data-gallery-item
              >
                <img
                  src={it.src}
                  alt={it.title}
                  loading={k < 3 ? "eager" : "lazy"}
                  className="absolute inset-y-0 -left-[8%] h-full w-[116%] max-w-none object-cover will-change-transform"
                  style={{
                    transform: `translate3d(${d * -60}px,0,0) scale(${k === active ? 1.02 : 1.06})`,
                    transition: "transform 0.8s cubic-bezier(0.16,1,0.3,1)",
                  }}
                />
                <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_60%,rgba(14,48,53,0.55)_100%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
              </button>
            );
          })}
        </div>

        <div className="mt-8 flex items-center gap-5">
          <div className="relative h-[2px] flex-1 overflow-hidden rounded-full bg-[#114046]/10">
            <div
              className="absolute inset-y-0 left-0 w-full origin-left bg-[#114046]"
              style={{ transform: `scaleX(${Math.max(0.02, prog)})` }}
            />
          </div>
          <span className="text-[12px] font-medium text-[#7d7d7d]">Scroll to move through the projects, click one to see it large</span>
        </div>
      </div>
      {cursor && (
        <span
          className="pointer-events-none fixed z-50 grid h-20 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#114046] text-[13px] font-medium text-white shadow-xl"
          style={{ left: cursor.x, top: cursor.y }}
          aria-hidden
        >
          View
        </span>
      )}
    </div>
  );
}
