"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Mouse } from "lucide-react";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

export type HeroStage = { from: number; to: number; kicker: string; title: string; level: string; rise?: boolean };
type Dive = { atFrame: number; start: number; level: number; image: string; title: string; facts: string[] };
type Tag = { stage: number; x: number; y: number; label: string };

type Props = {
  kicker: string;
  headline: string[];
  subtitle: string;
  cta: string;
  secondaryCta: string;
  frames: { base: string; count: number; ext: string; from: number; to: number };
  rise: { fromFrame: number; toFrame: number; z0: number; z1: number; floorHeight: number };
  dives: Dive[];
  diveWidth: number;
  tags: Tag[];
  times: string[];
  stills: { pool: string; dusk: string };
  stages: HeroStage[];
  finale: { headline: string[]; text: string };
  poster: string;
  /** used as a page section below the hero (not the first screen): own id, h2, frames load when near */
  section?: boolean;
};

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Hero v6.2 — scroll walk-through modelled on the reference site. The section is pinned; page scroll drives the
 * Blender camera film frame by frame (street → lobby → climbing the facade → Floor 29 apartment), then the infinity
 * pool and the tower at dusk. While climbing, the camera stops at several floors and flies in through a window into
 * that floor's home (a separate render per floor), then back out and up. On top: level counter, stage rail, captions,
 * info tags, and a time-of-day bar (10:00 → dusk) with the light warming as you go.
 * Frames: /films/walk-seq/*.webp (tools/photoreal/walk.py). Floors: /renders/onyx-tower/floors/*.jpg.
 */
export function ScrollHero(props: Props) {
  const {
    kicker,
    headline,
    subtitle,
    cta,
    secondaryCta,
    frames,
    rise,
    dives,
    diveWidth,
    tags,
    times,
    stills,
    stages,
    finale,
    poster,
    section,
  } = props;
  const H = section ? "h2" : "h1";
  const wrap = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const imgs = useRef<HTMLImageElement[]>([]);
  const [p, setP] = useState(0);
  const [still, setStill] = useState(false);
  const [shown, setShown] = useState(false);

  const span = frames.to - frames.from - diveWidth * dives.length;
  /** scroll progress → film frame (frozen during a window dive) + which dive is running */
  const timeline = (q: number) => {
    let used = 0;
    for (let i = 0; i < dives.length; i++) {
      const d = dives[i];
      if (q >= d.start && q < d.start + diveWidth) return { frame: d.atFrame, dive: i, t: (q - d.start) / diveWidth };
      if (q >= d.start + diveWidth) used += diveWidth;
    }
    const f = clamp((q - frames.from - used) / span) * (frames.count - 1);
    return { frame: Math.round(f), dive: -1, t: 0 };
  };

  // frames: every 6th first (fast first paint), then the rest. As a page section they start loading when the
  // section comes near; as the first screen they report progress to the intro curtain.
  const [near, setNear] = useState(!section);
  useEffect(() => {
    if (near || !wrap.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "1600px 0px" });
    io.observe(wrap.current);
    return () => io.disconnect();
  }, [near]);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStill(true);
      if (!section) window.dispatchEvent(new CustomEvent("onyx:preload", { detail: 1 }));
      return;
    }
    if (!near) return;
    const n = frames.count;
    const order = [...Array(n).keys()].sort((a, b) => (a % 6 === 0 ? 0 : 1) - (b % 6 === 0 ? 0 : 1) || a - b);
    let done = 0;
    const firstWave = Math.ceil(n / 6) + 24;
    order.forEach((k, i) => {
      const im = new Image();
      im.decoding = "async";
      im.onload = im.onerror = () => {
        done++;
        if (!section) window.dispatchEvent(new CustomEvent("onyx:preload", { detail: Math.min(1, done / firstWave) }));
      };
      setTimeout(() => (im.src = `${frames.base}/${String(k + 1).padStart(3, "0")}.${frames.ext}`), i < firstWave ? 0 : 400 + i * 8);
      imgs.current[k] = im;
    });
    dives.forEach((d) => {
      const im = new Image();
      im.src = d.image;
    });
    const t = setTimeout(() => setShown(true), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames, dives, near]);

  useEffect(() => {
    if (still) return;
    let raf = 0;
    let cur = 0;
    let last = -1;
    let lastW = 0;
    const draw = (idx: number) => {
      const c = canvas.current;
      if (!c) return false;
      let im: HTMLImageElement | undefined;
      for (let d = 0; d < frames.count && !im; d++)
        im = [imgs.current[idx - d], imgs.current[idx + d]].find((x) => !!x && x.complete && x.naturalWidth > 0);
      if (!im) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = c.clientWidth * dpr;
      const h = c.clientHeight * dpr;
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      const ctx = c.getContext("2d");
      if (!ctx) return false;
      const s = Math.max(w / im.naturalWidth, h / im.naturalHeight);
      ctx.drawImage(im, (w - im.naturalWidth * s) / 2, (h - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
      return imgs.current[idx] === im;
    };
    const tick = () => {
      const el = wrap.current;
      if (el) {
        const r = el.getBoundingClientRect();
        const target = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
        cur += (target - cur) * 0.14;
        if (Math.abs(target - cur) < 0.0004) cur = target;
        setP((old) => (Math.abs(old - cur) > 0.0003 ? cur : old));
        const { frame } = timeline(cur);
        const cw = canvas.current?.clientWidth ?? 0;
        if (frame !== last || cw !== lastW) {
          const exact = draw(frame);
          last = exact ? frame : -1; // keep trying until the exact frame has loaded
          lastW = cw;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, frames.count]);

  const tl = timeline(p);
  const stageIdx = Math.max(
    0,
    stages.findIndex((s) => p >= s.from && p < s.to)
  );
  const stage = stages[p >= 1 ? stages.length - 1 : stageIdx];
  const si = stages.indexOf(stage);
  // level: counts with the camera height while climbing
  const riseLevel = (() => {
    const t = clamp((tl.frame - rise.fromFrame) / (rise.toFrame - rise.fromFrame));
    const z = rise.z0 + (rise.z1 - rise.z0) * ease(t);
    const n = Math.round(z / rise.floorHeight);
    return n <= 0 ? "G" : String(n).padStart(2, "0");
  })();
  const level = stage.rise ? riseLevel : stage.level;

  const FILM_TO = frames.to;
  const DUSK = stages[stages.length - 1].from;
  const intro = 1 - ease(clamp(p / 0.045));
  const poolA = ease(clamp((p - FILM_TO) / 0.035));
  const duskA = ease(clamp((p - DUSK) / 0.035));
  const fin = ease(clamp((p - DUSK - 0.03) / 0.035));
  const poolZoom = 1.12 - 0.12 * clamp((p - FILM_TO) / (DUSK - FILM_TO));
  const duskZoom = 1.08 - 0.08 * clamp((p - DUSK) / (1 - DUSK));
  const ui = clamp((p - 0.04) / 0.03) * (1 - fin);

  // window dive: 0–.15 window lights up · .15–.42 fly in · .42–.74 inside · .74–1 back out
  const dv = tl.dive >= 0 ? dives[tl.dive] : null;
  const dt = tl.t;
  const outline = dv ? (dt < 0.15 ? ease(dt / 0.15) : dt > 0.85 ? ease((1 - dt) / 0.15) : 1) : 0;
  const open = dv
    ? dt < 0.15
      ? 0
      : dt < 0.42
        ? ease((dt - 0.15) / 0.27)
        : dt < 0.74
          ? 1
          : dt < 0.95
            ? ease(1 - (dt - 0.74) / 0.21)
            : 0
    : 0;
  const inside = dv ? clamp((dt - 0.42) / 0.08) * clamp((0.74 - dt) / 0.06) : 0;
  // the window: a rectangle in the middle of the facade
  const WX = 42,
    WY = 30,
    WW = 16,
    WH = 34; // % of the screen
  // the camera moves up to the window; the room is seen through it (the window grows, the picture stays inside it)
  const R = { x: lerp(WX, 26, open), y: lerp(WY, 14, open), w: lerp(WW, 40, open), h: lerp(WH, 64, open) };
  const clip = `inset(${R.y}% ${100 - R.x - R.w}% ${100 - R.y - R.h}% ${R.x}%)`;
  const camZoom = 1 + open * 0.35;

  // time of day: 10:00 → dusk, light warms up
  const tod = clamp((p - 0.04) / (DUSK - 0.04));
  const warm = ease(clamp((tod - 0.35) / 0.65));

  if (still)
    return (
      <section
        id={section ? "walk" : "home"}
        className="relative h-[100svh] min-h-[640px] overflow-hidden bg-[#0e3035] text-white"
        data-scroll-hero
        data-still
        data-nav-light
      >
        <img src={poster} alt="Onyx Tower — photoreal render" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(14,48,53,0.4),rgba(14,48,53,0.1)_40%,rgba(14,48,53,0.85))]" />
        <div className="relative z-10 mx-auto flex h-full max-w-[1600px] flex-col justify-end px-5 pb-24 sm:px-10">
          <p className="text-[12px] font-medium text-white/80">{kicker}</p>
          <H className="mt-4 max-w-[15ch] text-[clamp(44px,7.6vw,116px)] font-semibold leading-[0.95] tracking-[-0.035em]">
            {headline.join(" ")}
          </H>
          <p className="mt-6 max-w-[560px] text-[17px] text-white/85">{subtitle}</p>
        </div>
      </section>
    );

  return (
    <section
      id={section ? "walk" : "home"}
      ref={wrap}
      data-nav-light
      className="relative h-[1000vh] bg-[#0e3035]"
      data-scroll-hero
      data-progress={p.toFixed(3)}
      data-dive={tl.dive}
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden text-white">
        <canvas
          ref={canvas}
          className="absolute inset-0 h-full w-full origin-center will-change-transform"
          style={{ transform: `scale(${camZoom})` }}
          aria-label="Walk-through of Onyx Tower: street, lobby, the facade floor by floor and a Floor 29 apartment"
          role="img"
        />
        <img
          src={stills.pool}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover will-change-transform"
          style={{ opacity: poolA * (1 - duskA), transform: `scale(${poolZoom})` }}
        />
        <img
          src={stills.dusk}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover object-[65%_50%] will-change-transform"
          style={{ opacity: duskA, transform: `scale(${duskZoom})` }}
        />
        {/* light of the day: warm late afternoon, then a little blue */}
        <div
          className="pointer-events-none absolute inset-0 mix-blend-soft-light"
          style={{ background: "linear-gradient(180deg,#ff9a55 0%,#ff7a3d 45%,#5a3c8c 100%)", opacity: warm * 0.55 * (1 - duskA) }}
        />

        {/* window dive */}
        {dv && (
          <>
            <div
              className="pointer-events-none absolute rounded-[2px] border-[1.5px] border-white/90 shadow-[0_0_40px_rgba(255,220,170,0.55),inset_0_0_30px_rgba(255,220,170,0.35)]"
              style={{
                left: `${R.x}%`,
                top: `${R.y}%`,
                width: `${R.w}%`,
                height: `${R.h}%`,
                opacity: outline,
              }}
            />
            <span
              className="pointer-events-none absolute -translate-x-1/2 text-[11px] font-semibold uppercase tracking-[0.2em]"
              style={{ left: `${R.x + R.w / 2}%`, top: `calc(${R.y + R.h}% + 14px)`, opacity: outline * (1 - inside) }}
            >
              Level {String(dv.level).padStart(2, "0")}
            </span>
            <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ clipPath: clip }} data-dive-view>
              <img
                src={dv.image}
                alt={dv.title}
                className="absolute inset-0 h-full w-full object-cover"
                style={{ transform: `scale(${lerp(1.15, 1.0, open) + inside * 0.03})` }}
              />
            </div>
            {/* window frame: mullion, transom and a little glass reflection over the room */}
            <div
              className="pointer-events-none absolute"
              style={{ left: `${R.x}%`, top: `${R.y}%`, width: `${R.w}%`, height: `${R.h}%`, opacity: open }}
              aria-hidden
            >
              <div className="absolute inset-0 border-[6px] border-[#1b2326] shadow-[0_30px_80px_rgba(0,0,0,0.45)]" />
              <div className="absolute inset-y-0 left-1/2 w-[5px] -translate-x-1/2 bg-[#1b2326]" />
              <div className="absolute inset-x-0 top-[72%] h-[5px] bg-[#1b2326]" />
              <div className="absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.22)_0%,rgba(255,255,255,0)_32%,rgba(255,255,255,0)_70%,rgba(255,255,255,0.08)_100%)]" />
            </div>
            <div
              className="absolute bottom-40 left-5 z-10 max-w-[340px] rounded-2xl border border-white/20 bg-[#0e3035]/65 p-5 backdrop-blur-md sm:bottom-auto"
              style={{
                opacity: inside,
                transform: `translateY(${(1 - inside) * 16}px)`,
                ...(typeof window !== "undefined" && window.innerWidth >= 640
                  ? { left: `calc(${R.x + R.w}% + 28px)`, top: `${R.y + 4}%` }
                  : {}),
              }}
              data-dive-card
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/70">
                Level {String(dv.level).padStart(2, "0")}
              </p>
              <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.01em]">{dv.title}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {dv.facts.map((f) => (
                  <span key={f} className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium">
                    {f}
                  </span>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(14,48,53,0.55)_0%,rgba(14,48,53,0)_24%,rgba(14,48,53,0)_60%,rgba(14,48,53,0.85)_100%)]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_0%_85%,rgba(14,48,53,0.6),transparent_55%)]" />

        {/* info tags of the current stage */}
        {!dv &&
          tags
            .filter((g) => g.stage === si)
            .map((g, k) => {
              const a = clamp((p - stage.from) / 0.015) * clamp((stage.to - p) / 0.015) * ui;
              return (
                <div
                  key={g.label}
                  className="pointer-events-none absolute z-10 flex items-center gap-2"
                  style={{
                    left: `${g.x}%`,
                    top: `${g.y}%`,
                    opacity: a,
                    transform: `translateY(${(1 - a) * 10}px)`,
                    transitionDelay: `${k * 80}ms`,
                  }}
                  data-hero-tag
                >
                  <span className="relative grid h-3 w-3 place-items-center">
                    <span className="absolute h-3 w-3 rounded-full bg-white/50 pulse-ring" />
                    <span className="h-2 w-2 rounded-full bg-white" />
                  </span>
                  <span className="h-px w-8 bg-white/70" />
                  <span className="whitespace-nowrap rounded-full bg-[#0e3035]/50 px-3 py-1.5 text-[11px] font-semibold tracking-[0.08em] backdrop-blur">
                    {g.label}
                  </span>
                </div>
              );
            })}

        {/* intro headline */}
        <div
          className="absolute inset-x-0 bottom-0 z-10 mx-auto max-w-[1600px] px-5 pb-28 sm:px-10 sm:pb-32"
          style={{ opacity: intro, transform: `translateY(${(1 - intro) * -60}px)`, pointerEvents: intro > 0.5 ? "auto" : "none" }}
        >
          <p
            className={cn(
              "text-[12px] font-medium tracking-[0.04em] text-white/80 transition-all duration-700",
              shown ? "opacity-100" : "translate-y-3 opacity-0"
            )}
          >
            {kicker}
          </p>
          <H className="mt-4 max-w-[15ch] text-[clamp(44px,7.6vw,116px)] font-semibold leading-[0.95] tracking-[-0.035em]">
            {headline.map((line, k) => (
              <span key={line} className="block overflow-hidden pb-[0.06em]">
                <span
                  className={cn(
                    "block transition-transform duration-[1100ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                    shown ? "translate-y-0" : "translate-y-full"
                  )}
                  style={{ transitionDelay: `${250 + k * 130}ms` }}
                >
                  {line}
                </span>
              </span>
            ))}
          </H>
          <p
            className={cn(
              "mt-6 max-w-[560px] text-[16px] leading-relaxed text-white/85 transition-all delay-500 duration-1000 sm:text-[18px]",
              shown ? "opacity-100" : "translate-y-4 opacity-0"
            )}
          >
            {subtitle}
          </p>
          <div
            className={cn(
              "mt-9 flex flex-wrap items-center gap-3 transition-all delay-700 duration-1000",
              shown ? "opacity-100" : "translate-y-4 opacity-0"
            )}
          >
            <a
              href="#pricing"
              onClick={() => track("cta_clicked", { cta: "hero", label: cta })}
              className="group inline-flex items-center gap-3 rounded-full bg-white px-7 py-4 text-[14px] font-medium text-[#114046] transition hover:bg-[#bac3c8]"
            >
              {cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </a>
            <a
              href="#work"
              onClick={() => track("cta_clicked", { cta: "hero_2", label: secondaryCta })}
              className="inline-flex items-center gap-3 rounded-full border border-white/45 px-7 py-4 text-[14px] font-medium text-white backdrop-blur-sm transition hover:bg-white/10"
            >
              {secondaryCta}
            </a>
          </div>
        </div>
        <div
          className="absolute bottom-8 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2 text-[11px] font-medium text-white/80"
          style={{ opacity: intro }}
        >
          <Mouse className="h-5 w-5 animate-bounce" strokeWidth={1.5} />
          Scroll to walk in
        </div>

        {/* stage caption */}
        <div className="absolute bottom-24 left-5 z-10 sm:bottom-28 sm:left-10" style={{ opacity: ui * (1 - inside) }} data-hero-stage={si}>
          <div key={stage.title} className="v6-caption-in">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">{stage.kicker}</p>
            <p className="mt-2 text-[clamp(26px,3.4vw,48px)] font-semibold leading-[1.05] tracking-[-0.02em]">{stage.title}</p>
          </div>
        </div>

        {/* level */}
        <div className="absolute bottom-24 right-16 z-10 text-right sm:bottom-28 sm:right-24" style={{ opacity: ui }}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">{stage.rise ? "Climbing" : "Level"}</p>
          <p className="text-[clamp(40px,5vw,72px)] font-semibold leading-none tracking-[-0.03em] tabular-nums" data-hero-level>
            {dv ? String(dv.level).padStart(2, "0") : level}
          </p>
        </div>

        {/* time of day */}
        <div className="absolute bottom-8 left-5 right-5 z-10 sm:left-10 sm:right-10" style={{ opacity: ui }} aria-hidden data-hero-time>
          <div className="relative h-px bg-white/25">
            <div className="absolute left-0 top-0 h-px origin-left bg-white" style={{ width: "100%", transform: `scaleX(${tod})` }} />
            <span
              className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)]"
              style={{ left: `${tod * 100}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-[10px] font-semibold tracking-[0.14em] text-white/60">
            {times.map((t, k) => (
              <span key={t} className={cn("transition-colors", tod >= k / (times.length - 1) - 0.02 && "text-white")}>
                {t}
              </span>
            ))}
          </div>
        </div>

        {/* stage rail */}
        <div
          className="absolute right-5 top-1/2 z-10 hidden -translate-y-1/2 sm:right-10 sm:block"
          aria-hidden
          style={{ opacity: clamp((p - 0.03) / 0.04) }}
        >
          <div className="relative h-[46vh] w-px bg-white/25">
            <div className="absolute left-0 top-0 w-px origin-top bg-white" style={{ height: "100%", transform: `scaleY(${clamp(p)})` }} />
            {stages.map((s, k) => (
              <span
                key={s.title}
                className={cn(
                  "absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border transition-all duration-500",
                  k <= si ? "scale-110 border-white bg-white" : "border-white/50 bg-transparent"
                )}
                style={{ top: `${(s.from + (s.to - s.from) / 2) * 100}%` }}
              >
                <span
                  className={cn(
                    "absolute right-5 top-1/2 -translate-y-1/2 whitespace-nowrap text-[10px] font-semibold tracking-[0.14em] transition-opacity duration-500",
                    k === si ? "opacity-100" : "opacity-0"
                  )}
                >
                  {s.kicker.split("·")[1]?.trim().toUpperCase()}
                </span>
              </span>
            ))}
            {dives.map((d) => (
              <span
                key={d.level}
                className="absolute left-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70"
                style={{ top: `${(d.start + diveWidth / 2) * 100}%` }}
              />
            ))}
          </div>
        </div>

        {/* finale */}
        <div
          className="absolute inset-x-0 bottom-0 z-10 mx-auto max-w-[1600px] px-5 pb-28 sm:px-10 sm:pb-32"
          style={{ opacity: fin, transform: `translateY(${(1 - fin) * 40}px)`, pointerEvents: fin > 0.5 ? "auto" : "none" }}
          data-hero-finale
        >
          <h2 className="max-w-[14ch] text-[clamp(40px,6.6vw,100px)] font-semibold leading-[0.95] tracking-[-0.035em]">
            {finale.headline.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </h2>
          <p className="mt-5 max-w-[520px] text-[16px] leading-relaxed text-white/85">{finale.text}</p>
          <a
            href="#work"
            className="group mt-8 inline-flex items-center gap-3 rounded-full bg-white px-7 py-4 text-[14px] font-medium text-[#114046] transition hover:bg-[#bac3c8]"
          >
            {secondaryCta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </a>
        </div>
      </div>
    </section>
  );
}
