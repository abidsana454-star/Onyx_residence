"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";
import { WireTower } from "./WireTower";

type Slide = { title: string; drawing: string; render: string };

/** One slide = 9 s:  draw in · drawing · scan → model · model · scan → render · render · fade. */
const T = { drawIn: 1.2, scan1: 2.0, scan1End: 3.2, scan2: 4.4, scan2End: 5.8, fade: 8.4, end: 9.0 };
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/**
 * Hero v7 — "From drawing to reality". Onyx Renders' own work tells the story of what the studio does: every picture
 * first appears as an architect's ink drawing (2D · AutoCAD), a scan line turns it into a white 3D model, a second scan
 * turns it into the photoreal render. The three steps on the left follow along. Move the mouse over the picture and a
 * lens shows the drawing underneath (or the render while it is still a drawing). Pictures:
 * /renders/portfolio/lines/<name>.webp (drawing, made by tools/photoreal/lines.py) + <name>-render.webp (same size).
 */
export function StudioHero({
  kicker,
  headline,
  subtitle,
  cta,
  secondaryCta,
  steps,
  slides,
  section = false,
}: {
  section?: boolean;
  kicker: string;
  headline: string[];
  subtitle: string;
  cta: string;
  secondaryCta: string;
  steps: { title: string; text: string }[];
  slides: Slide[];
}) {
  const [k, setK] = useState(0);
  const [t, setT] = useState(0);
  const [shown, setShown] = useState(false);
  const [lens, setLens] = useState<{ x: number; y: number } | null>(null);
  const [still, setStill] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const clock = useRef(0);
  const Heading = section ? "h2" : "h1";

  // preload (and tell the intro curtain how far we are)
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) setStill(true);
    let done = 0;
    const first = slides.slice(0, 2).flatMap((s) => [s.drawing, s.render]);
    first.forEach((src) => {
      const im = new Image();
      im.onload = im.onerror = () => !section && window.dispatchEvent(new CustomEvent("onyx:preload", { detail: ++done / first.length }));
      im.src = src;
    });
    slides.slice(2).forEach((s) => [s.drawing, s.render].forEach((src) => setTimeout(() => (new Image().src = src), 1500)));
    if (!section) {
      const id = setTimeout(() => setShown(true), 200);
      return () => clearTimeout(id);
    }
  }, [slides, section]);

  // as a page section: start the drawing → model → render sequence when it scrolls into view
  useEffect(() => {
    if (!section) return;
    const el = stage.current?.closest("section");
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          clock.current = 0;
          setK(0);
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [section]);

  // the clock of the current slide
  useEffect(() => {
    if (still) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      clock.current += Math.min(0.1, (now - last) / 1000);
      last = now;
      if (clock.current >= T.end) {
        clock.current = 0;
        setK((x) => (x + 1) % slides.length);
      }
      setT(clock.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still, slides.length]);

  const s = slides[k];
  const next = slides[(k + 1) % slides.length];
  const tt = still ? T.fade - 0.1 : t;
  const drawIn = ease(clamp(tt / T.drawIn)); // pen sweeps the drawing on
  const scan1 = ease(clamp((tt - T.scan1) / (T.scan1End - T.scan1))); // drawing → model
  const scan2 = ease(clamp((tt - T.scan2) / (T.scan2End - T.scan2))); // model → render
  const fade = clamp((tt - T.fade) / (T.end - T.fade));
  const zoom = 1.06 - 0.06 * clamp((tt - T.scan2) / (T.end - T.scan2));
  const step = tt < T.scan1End ? 0 : tt < T.scan2End ? 1 : 2;
  const scanX = tt >= T.scan1 && tt < T.scan1End ? scan1 : tt >= T.scan2 && tt < T.scan2End ? scan2 : -1;
  const pct = Math.round((step === 0 ? scan1 : scan2) * 100);

  const onMove = (e: React.MouseEvent) => {
    const r = stage.current?.getBoundingClientRect();
    if (r) setLens({ x: e.clientX - r.left, y: e.clientY - r.top });
  };

  return (
    <section
      id={section ? "process" : "home"}
      className={cn(
        "relative scroll-mt-20 overflow-hidden bg-[#f9fafb]",
        section ? "py-24 sm:py-32" : "pb-14 pt-24 sm:pb-20 sm:pt-28"
      )}
      data-studio-hero
      data-step={step}
      data-slide={k}
    >
      {/* the tower drawn in lines, turning slowly behind everything */}
      <WireTower className="pointer-events-none absolute inset-0 h-full w-full" opacity={0.45} focusX={0.2} size={1.25} />
      {/* drafting grid in the background */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.5] [background-image:linear-gradient(rgba(17,64,70,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(17,64,70,0.05)_1px,transparent_1px)] [background-size:48px_48px]" />
      <div className="relative mx-auto grid max-w-[1680px] gap-10 px-5 sm:px-10 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.5fr)] lg:items-center lg:gap-14">
        {/* text */}
        <div className="order-2 lg:order-1">
          <p className={cn("text-[15px] text-[#7d7d7d] transition-all duration-700", shown ? "opacity-100" : "translate-y-3 opacity-0")}>
            {kicker}
          </p>
          <Heading
            className="mt-6 text-[clamp(52px,6.4vw,112px)] font-normal leading-[0.94] tracking-[-0.035em] text-[#0e3035]"
            data-hero-headline
          >
            {headline.map((line, i) => (
              <span key={line} className="block overflow-hidden pb-[0.08em]">
                <span
                  className={cn(
                    "block transition-transform duration-[1100ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                    shown ? "translate-y-0" : "translate-y-full",
                    i === 0 ? "v6-outline" : "font-medium"
                  )}
                  style={{ transitionDelay: `${150 + i * 120}ms` }}
                >
                  {line}
                </span>
              </span>
            ))}
          </Heading>
          <p
            className={cn(
              "mt-6 max-w-[480px] text-[16px] leading-relaxed text-[#6b7280] transition-all delay-500 duration-1000 sm:text-[17px]",
              shown ? "opacity-100" : "translate-y-4 opacity-0"
            )}
          >
            {subtitle}
          </p>
          <div
            className={cn(
              "mt-8 flex flex-wrap gap-3 transition-all delay-700 duration-1000",
              shown ? "opacity-100" : "translate-y-4 opacity-0"
            )}
          >
            <a href="#visit" onClick={() => track("cta_clicked", { cta: "hero", label: cta })} className="v6-btn">
              {cta}
            </a>
            <a href="#work" onClick={() => track("cta_clicked", { cta: "hero_2", label: secondaryCta })} className="v6-btn-ghost">
              {secondaryCta}
            </a>
          </div>

          {/* the three steps follow the picture */}
          <ol
            className={cn("mt-12 grid gap-2 transition-all delay-1000 duration-1000", shown ? "opacity-100" : "opacity-0")}
            data-hero-steps
          >
            {steps.map((st, i) => {
              const on = i === step;
              const done = i < step;
              const prog =
                i === 0
                  ? step === 0
                    ? scan1
                    : 1
                  : i === 1
                    ? step === 1
                      ? scan2
                      : step > 1
                        ? 1
                        : 0
                    : step === 2
                      ? clamp((tt - T.scan2End) / (T.end - T.scan2End))
                      : 0;
              return (
                <li
                  key={st.title}
                  className={cn(
                    "relative overflow-hidden rounded-2xl border px-5 py-4 transition-all duration-500",
                    on ? "border-[#114046]/25 bg-white shadow-[0_18px_40px_-28px_rgba(14,48,53,0.5)]" : "border-transparent"
                  )}
                  data-hero-step={i}
                  data-on={on ? "1" : "0"}
                >
                  <div className="flex items-center gap-4">
                    <span
                      className={cn(
                        "grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold transition-colors duration-500",
                        on ? "bg-[#114046] text-white" : done ? "bg-[#114046]/15 text-[#114046]" : "bg-[#eef0f1] text-[#7d7d7d]"
                      )}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className={cn("text-[15px] font-semibold transition-colors", on ? "text-[#0e3035]" : "text-[#374151]/60")}>
                        {st.title}
                      </p>
                      <p
                        className={cn(
                          "text-[13px] text-[#7d7d7d] transition-all duration-500",
                          on ? "max-h-10 opacity-100" : "max-h-0 opacity-0"
                        )}
                      >
                        {st.text}
                      </p>
                    </div>
                  </div>
                  <span
                    className="absolute bottom-0 left-0 h-[2px] bg-[#114046] transition-[width] duration-150"
                    style={{ width: `${prog * 100}%`, opacity: on ? 1 : 0 }}
                  />
                </li>
              );
            })}
          </ol>
        </div>

        {/* the picture */}
        <div className="order-1 lg:order-2">
          <div
            ref={stage}
            className={cn(
              "relative aspect-[4/3] overflow-hidden rounded-[28px] bg-[#f3f2ee] shadow-[0_50px_100px_-50px_rgba(14,48,53,0.55)] ring-1 ring-black/[0.06] transition-all duration-[1200ms] sm:aspect-[16/10] lg:h-[min(78vh,760px)] lg:aspect-auto",
              shown ? "opacity-100" : "translate-y-6 opacity-0",
              lens && "cursor-none"
            )}
            onMouseMove={onMove}
            onMouseLeave={() => setLens(null)}
            data-hero-stage
          >
            {/* next slide's drawing waits underneath for the cross-fade */}
            <img src={next.drawing} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" style={{ opacity: fade }} />
            <div className="absolute inset-0" style={{ opacity: 1 - fade }}>
              {/* 1 · drawing (pen sweeps it on from the left) */}
              <img
                src={s.drawing}
                alt={`${s.title} — architectural drawing`}
                className="absolute inset-0 h-full w-full object-cover"
                style={{ clipPath: `inset(0 ${100 - drawIn * 100}% 0 0)` }}
              />
              {/* 2 · white model = the render without colour, with the ink lines on top */}
              <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - scan1 * 100}% 0 0)` }}>
                <img
                  src={s.render}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full object-cover [filter:grayscale(1)_contrast(0.8)_brightness(1.22)]"
                />
                <img
                  src={s.drawing}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full object-cover opacity-50 mix-blend-multiply"
                />
              </div>
              {/* 3 · render */}
              <img
                src={s.render}
                alt={`${s.title} — photoreal render by Onyx Renders`}
                className="absolute inset-0 h-full w-full object-cover will-change-transform"
                style={{ clipPath: `inset(0 ${100 - scan2 * 100}% 0 0)`, transform: `scale(${zoom})` }}
              />
              {/* scan line */}
              {scanX >= 0 && (
                <div className="pointer-events-none absolute inset-y-0" style={{ left: `${scanX * 100}%` }} aria-hidden>
                  <div className="absolute inset-y-0 -left-px w-[2px] bg-white shadow-[0_0_24px_6px_rgba(255,255,255,0.75)]" />
                  <div className="absolute inset-y-0 -left-24 w-24 bg-gradient-to-l from-white/25 to-transparent" />
                  <span className="absolute left-3 top-6 whitespace-nowrap rounded-full bg-[#0e3035] px-3 py-1.5 text-[12px] font-medium tabular-nums text-white shadow-lg">
                    {step === 0 ? "Modelling" : "Rendering"} {pct}%
                  </span>
                </div>
              )}
            </div>

            {/* lens: shows the other layer under the mouse */}
            {lens && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{ clipPath: `circle(120px at ${lens.x}px ${lens.y}px)` }}
                aria-hidden
                data-hero-lens
              >
                <img
                  src={step === 2 ? s.drawing : s.render}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                  style={{ transform: step === 2 ? undefined : `scale(${zoom})` }}
                />
              </div>
            )}
            {lens && (
              <span
                className="pointer-events-none absolute h-[240px] w-[240px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_10px_40px_rgba(0,0,0,0.25)]"
                style={{ left: lens.x, top: lens.y }}
                aria-hidden
              />
            )}

            {/* caption */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-[#0e3035]/70 to-transparent p-5 pt-16 text-white sm:p-7 sm:pt-20"
              style={{ opacity: clamp((tt - T.scan2End + 0.4) / 0.6) * (1 - fade) }}
            >
              <div>
                <p className="mt-1 text-[clamp(18px,1.8vw,26px)] font-semibold tracking-[-0.01em]" data-hero-title>
                  {s.title}
                </p>
              </div>
              <p className="text-[13px] tabular-nums text-white/80">
                {k + 1} of {slides.length}
              </p>
            </div>
            <span
              className="pointer-events-none absolute left-5 top-5 rounded-full bg-white/85 px-3 py-1.5 text-[11px] font-semibold text-[#114046] shadow-sm backdrop-blur sm:left-7 sm:top-7"
              data-hero-badge
            >
              {steps[step]?.title}
            </span>
          </div>

          {/* slide dots */}
          <div className="mt-5 flex items-center gap-2" role="tablist" aria-label="Projects">
            {slides.map((sl, i) => (
              <button
                key={sl.title}
                role="tab"
                aria-selected={i === k}
                aria-label={sl.title}
                onClick={() => {
                  setK(i);
                  clock.current = 0;
                  setT(0);
                }}
                className="group relative h-6 flex-1"
                data-hero-dot={i}
              >
                <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-[#114046]/12">
                  <span
                    className="block h-full origin-left bg-[#114046]"
                    style={{ transform: `scaleX(${i < k ? 1 : i === k ? tt / T.end : 0})` }}
                  />
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
