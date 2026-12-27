"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { track } from "@/lib/analytics";

type Tile = { src: string; title: string };

/*
 * Home hero (style B, chosen by Sana — Dec 2026): calm light-grey studio page, centred statement, and a mosaic of
 * our renders underneath. Tiles rise in on load, drift with the mouse at different depths, and on scroll they grow
 * level into one wide film strip. Click any tile (or "View portfolio") for the full-screen slideshow.
 */
const HEIGHTS = [0.62, 1, 0.78, 0.92, 0.66];
const DEPTH = [10, -14, 8, -10, 12];

export function BHero({
  headline,
  clients,
  subtitle,
  cta,
  secondaryCta,
  tiles,
  section = false,
}: {
  section?: boolean;
  headline: string[];
  clients: number;
  subtitle: string;
  cta: string;
  secondaryCta: string;
  tiles: Tile[];
}) {
  const [shown, setShown] = useState(false);
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const root = useRef<HTMLElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const Heading = section ? "h2" : "h1";

  // entrance + client count-up
  const [go, setGo] = useState(!section);
  useEffect(() => {
    if (go || !root.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setGo(true), io.disconnect()), { threshold: 0.25 });
    io.observe(root.current);
    return () => io.disconnect();
  }, [go]);
  useEffect(() => {
    if (!go) return;
    const t = setTimeout(() => setShown(true), 150);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(true);
      setCount(clients);
      return () => clearTimeout(t);
    }
    const start = performance.now() + 700;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / 1600));
      setCount(Math.round(clients * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => (clearTimeout(t), cancelAnimationFrame(raf));
  }, [clients, go]);

  // scroll: tiles grow level + strip rises; mouse: per-tile parallax. Written straight to style (no re-render).
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let mx = 0,
      my = 0,
      cx = 0,
      cy = 0,
      raf = 0;
    const onMove = (e: MouseEvent) => {
      mx = e.clientX / innerWidth - 0.5;
      my = e.clientY / innerHeight - 0.5;
    };
    const frame = () => {
      cx += (mx - cx) * 0.06;
      cy += (my - cy) * 0.06;
      const top = root.current ? root.current.getBoundingClientRect().top : 0;
      const p = Math.min(1, Math.max(0, -top / (innerHeight * 0.7)));
      const e = p * p * (3 - 2 * p);
      el.style.setProperty("--p", e.toFixed(4));
      [...el.children].forEach((c, i) => {
        const h = HEIGHTS[i] ?? 1;
        const node = c as HTMLElement;
        node.style.height = `${(h + (1 - h) * e) * 100}%`;
        node.style.transform = `translate3d(${cx * DEPTH[i] * (1 - e)}px, ${cy * DEPTH[i] * 0.6 * (1 - e)}px, 0)`;
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    addEventListener("mousemove", onMove, { passive: true });
    return () => (cancelAnimationFrame(raf), removeEventListener("mousemove", onMove));
  }, []);

  // full-screen viewer: keys + 4 s slideshow
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((o) => (o === null ? o : (o + 1) % tiles.length));
      if (e.key === "ArrowLeft") setOpen((o) => (o === null ? o : (o - 1 + tiles.length) % tiles.length));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, tiles.length]);
  useEffect(() => {
    if (open === null || !auto || tiles.length < 2) return;
    const t = setTimeout(() => setOpen((o) => (o === null ? o : (o + 1) % tiles.length)), 4000);
    return () => clearTimeout(t);
  }, [open, auto, tiles.length]);

  const openAt = (k: number) => {
    setAuto(true);
    setOpen(k);
    track("item_opened", { item: "work", src: tiles[k]?.src });
  };

  return (
    <section
      id={section ? "work" : "home"}
      ref={root}
      className={cn("relative scroll-mt-0 overflow-hidden bg-[#f2f3f5]", section ? "pt-24 sm:pt-32" : "pt-28 sm:pt-36")}
      data-b-hero
      data-shown={shown ? "1" : "0"}
    >
      {/* slow light moving across the grey, like sun over a model table */}
      <div className="b-sun pointer-events-none absolute -top-1/3 left-1/2 h-[120vh] w-[120vh] -translate-x-1/2 rounded-full" aria-hidden />

      <div className="relative mx-auto max-w-[1180px] px-5 text-center sm:px-10">
        <Heading
          className="text-[clamp(38px,5.6vw,84px)] font-light leading-[1.06] tracking-[-0.025em] text-[#0e3035]"
          data-hero-headline
        >
          {headline.map((line, i) => {
            const parts = line.split("{{clients}}");
            return (
              <span key={line} className="block overflow-hidden pb-[0.06em]">
                <span
                  className={cn(
                    "block transition-[transform,opacity] duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                    shown ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
                  )}
                  style={{ transitionDelay: `${120 + i * 140}ms` }}
                >
                  {parts[0]}
                  {parts.length > 1 && (
                    <>
                      <span className="font-medium tabular-nums text-[#114046]" data-hero-count>
                        {count}
                      </span>
                      {parts[1]}
                    </>
                  )}
                </span>
              </span>
            );
          })}
        </Heading>
        <p
          className={cn(
            "mx-auto mt-7 max-w-[620px] text-[17px] leading-[1.65] text-[#6b7280] transition-all delay-500 duration-1000 sm:text-[18px]",
            shown ? "opacity-100" : "translate-y-3 opacity-0"
          )}
        >
          {subtitle}
        </p>
        <div
          className={cn(
            "mt-9 flex flex-wrap items-center justify-center gap-3 transition-all delay-700 duration-1000",
            shown ? "opacity-100" : "translate-y-3 opacity-0"
          )}
        >
          <a
            href="#visit"
            className="rounded-full bg-[#114046] px-7 py-3.5 text-[14px] font-medium text-white shadow-[0_10px_30px_-12px_rgba(17,64,70,0.7)] transition-colors hover:bg-[#0e3035]"
            data-hero-cta
          >
            {cta}
          </a>
          <button
            type="button"
            onClick={() => openAt(0)}
            className="rounded-full border border-[#114046]/25 px-7 py-3.5 text-[14px] font-medium text-[#114046] transition-colors hover:border-[#114046] hover:bg-white"
            data-hero-portfolio
          >
            {secondaryCta}
          </button>
        </div>
      </div>

      {/* the render mosaic */}
      <div className="relative mx-auto mt-16 max-w-[1680px] px-3 sm:mt-20 sm:px-10">
        <div
          ref={strip}
          className="grid h-[300px] grid-cols-[1fr_1.4fr_1fr] items-end gap-2 sm:h-[480px] sm:grid-cols-[1fr_1.4fr_1fr_1.2fr_1fr] sm:gap-3.5 lg:h-[620px]"
          data-hero-mosaic
        >
          {tiles.map((t, i) => (
            <button
              key={t.src}
              type="button"
              onClick={() => openAt(i)}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              aria-label={`Open ${t.title}`}
              className={cn(
                "group relative overflow-hidden rounded-t-[18px] bg-[#dfe3e6] text-left will-change-transform sm:rounded-t-[22px]",
                i > 2 && "hidden sm:block"
              )}
              style={{ height: `${(HEIGHTS[i] ?? 1) * 100}%` }}
              data-hero-tile={i}
            >
              <span
                className={cn(
                  "absolute inset-0 block transition-[transform,opacity] duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                  shown ? "translate-y-0 opacity-100" : "translate-y-[40%] opacity-0"
                )}
                style={{ transitionDelay: `${600 + [2, 0, 3, 1, 4][i] * 110}ms` }}
              >
                <img
                  src={t.src}
                  alt={t.title}
                  className={cn(
                    "h-full w-full object-cover transition-[transform,filter] duration-[900ms] ease-out",
                    hover === i ? "scale-[1.06]" : "scale-100",
                    hover !== null && hover !== i && "saturate-[0.6]"
                  )}
                  loading={i < 3 ? "eager" : "lazy"}
                  draggable={false}
                />
                <span
                  className={cn(
                    "absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0e3035]/80 to-transparent px-4 pb-4 pt-12 text-[13px] font-medium text-white transition-all duration-500",
                    hover === i ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
                  )}
                >
                  {t.title}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {open !== null && tiles[open] && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0e3035]/95 p-4 backdrop-blur-sm sm:p-10"
          role="dialog"
          aria-label={tiles[open].title}
          onClick={() => setOpen(null)}
          data-work-lightbox
        >
          <img
            key={tiles[open].src}
            src={tiles[open].src}
            alt={tiles[open].title}
            className="v6-zoom-in max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          {auto && tiles.length > 1 && (
            <div className="absolute inset-x-0 top-0 h-[3px] bg-white/10">
              <div key={open} className="h-full origin-left bg-white" style={{ animation: "v6Progress 4000ms linear forwards" }} />
            </div>
          )}
          <button
            onClick={(e) => (e.stopPropagation(), setAuto((v) => !v))}
            aria-label={auto ? "Pause slideshow" : "Play slideshow"}
            className="absolute right-20 top-5 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
            data-lightbox-play
          >
            {auto ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <p className="absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[14px] font-medium text-white/85">
            {tiles[open].title} · {open + 1}/{tiles.length}
          </p>
          <button
            onClick={() => setOpen(null)}
            aria-label="Close"
            className="absolute right-5 top-5 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            onClick={(e) => (e.stopPropagation(), setOpen((open - 1 + tiles.length) % tiles.length))}
            aria-label="Previous"
            className="absolute left-4 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={(e) => (e.stopPropagation(), setOpen((open + 1) % tiles.length))}
            aria-label="Next"
            className="absolute right-4 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </section>
  );
}
