"use client";

import { useEffect, useRef, useState } from "react";
import { pilot } from "@/config/pilot";
import { cn } from "@/utils/cn";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const BG = { sketch: "#f3f0e6", build: "#6f93a3", night: "#0d1a3a" } as const;
const pad = (n: number) => (n <= 0 ? "Street" : n < 10 ? `0${n}` : String(n));


/**
 * Start page scroll story, built from the real render (src/config/pilot.json → rise):
 *   1. an architect's sketch of the building
 *   2. scrolling "builds" it — the real render wipes in from the street up, floor by floor, behind a light line,
 *      while the counter runs Street → Level N and the captions change at the stops
 *   3. the camera moves in on the building
 *   4. day turns to night and the windows light up
 * Plain images + CSS transforms (no 3D library), updated once per frame from the scroll position.
 */
export function RiseSection() {
  const cfg = pilot.rise;
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLDivElement>(null);
  const night = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const blurPhoto = useRef<HTMLImageElement>(null);
  const blurWrap = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<"cover" | "height" | "bottom">("cover");
  const [level, setLevel] = useState(0);
  const [phase, setPhase] = useState<"sketch" | "build" | "night">("sketch");
  // the top of the picture is still the light sketch → dark text
  const [ink, setInk] = useState(true);

  useEffect(() => {
    if (!cfg) return;
    const el = wrap.current!;
    const st = stage.current!;
    const { ground, roof, floors } = cfg;
    const fx = cfg.focusX ?? 0.5;
    const AR = cfg.width / cfg.height;
    let raf = 0;
    let box = { w: 0, h: 0, phone: false };

    // size the picture: cover the screen when the shapes are close; a wide picture on a phone sits at the bottom;
    // a tall picture on a wide screen fills the height in the middle and fades into the side colour
    const layout = () => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const va = vw / vh;
      let w: number, h: number, top: number;
      const bottom = AR > va * 2.2;
      const fitH = AR < va * 0.8;
      if (bottom) {
        h = vh * 0.66;
        w = h * AR;
        top = vh - h;
      } else if (fitH) {
        h = vh;
        w = h * AR;
        top = 0;
      } else {
        h = Math.max(vh, vw / AR);
        w = h * AR;
        top = (vh - h) / 2;
      }
      const left = fitH ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, vw / 2 - w * fx));
      st.style.width = `${w}px`;
      st.style.height = `${h}px`;
      st.style.left = `${left}px`;
      st.style.top = `${top}px`;
      st.dataset.fit = fitH ? "height" : bottom ? "bottom" : "cover";
      setFit(fitH ? "height" : bottom ? "bottom" : "cover");
      box = { w, h, phone: bottom };
    };

    const frame = () => {
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const p = total > 0 ? clamp(-r.top / total) : 0;

      const build = clamp((p - 0.08) / 0.52); // 8 % → 60 %: the render wipes in
      const zoom = ease(clamp((p - 0.62) / 0.2)); // 62 % → 82 %: camera moves in
      const dark = ease(clamp((p - 0.8) / 0.14)); // 80 % → 94 %: night

      const y = lerp(1.02, -0.02, build); // reveal line, 0 = top of the picture
      photo.current!.style.clipPath = `inset(${(y * 100).toFixed(2)}% 0 0 0)`;
      line.current!.style.top = `${(y * 100).toFixed(2)}%`;
      line.current!.style.opacity = build > 0 && build < 1 ? "1" : "0";
      night.current!.style.opacity = dark.toFixed(3);

      // camera: a slow push that follows the line up, then a move in towards the building
      const oy = lerp(lerp(ground, roof, build), roof, zoom);
      const s = (box.phone ? 1 : 1.04) + build * 0.05 + zoom * 0.2;
      st.style.transformOrigin = `${fx * 100}% ${oy * 100}%`;
      st.style.transform = `scale(${s.toFixed(4)})`;
      bar.current!.style.height = `${build * 100}%`;
      if (blurPhoto.current) blurPhoto.current.style.opacity = clamp(build * 1.6 - 0.4).toFixed(3);
      if (blurWrap.current) blurWrap.current.style.opacity = (1 - dark).toFixed(3);

      setLevel(Math.round(clamp((ground - y) / (ground - roof)) * floors));
      setPhase(dark > 0.45 ? "night" : build > 0 ? "build" : "sketch");
      setInk(dark <= 0.45 && y > 0.3);
    };

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    };
    const onResize = () => {
      layout();
      onScroll();
    };
    layout();
    frame();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [cfg]);

  if (!cfg) return null;
  const stops = [...cfg.stops].sort((a, b) => a.level - b.level);
  const stop = [...stops].reverse().find((s) => level >= s.level) ?? stops[0];
  const name = pilot.project.name;
  const img = (big: string, small: string | undefined, alt: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={big} srcSet={small ? `${small} 960w, ${big} 1478w` : undefined} sizes="(max-width: 640px) 1000px, 100vw" alt={alt} loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full select-none" />
  );

  const title = phase === "sketch" ? "It starts with a drawing." : phase === "night" ? "Live above the ordinary." : stop.title;
  const text = phase === "sketch" ? `Scroll to build ${name}, floor by floor.` : phase === "night" ? `${cfg.floors} floors · ${name}${pilot.project.city ? ` · ${pilot.project.city}` : ""}` : stop.text;

  return (
    <section ref={wrap} className="relative h-[480vh]" data-rise aria-label={`${name} — from drawing to home`}>
      <div className="sticky top-0 h-dvh overflow-hidden transition-colors duration-700" style={{ backgroundColor: phase === "night" ? BG.night : ink ? BG.sketch : BG.build }}>
        {fit === "height" && (
          <div ref={blurWrap} aria-hidden className="absolute inset-0 scale-110 blur-3xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cfg.sketchSmall || cfg.sketch} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={blurPhoto} src={cfg.photoSmall || cfg.photo} alt="" className="absolute inset-0 h-full w-full object-cover opacity-0" />
          </div>
        )}
        <div ref={stage} className="absolute will-change-transform [mask-image:linear-gradient(to_bottom,transparent,black_14%)] data-[fit=height]:[mask-image:linear-gradient(to_right,transparent,black_22%,black_78%,transparent)]" data-rise-stage>
          {img(cfg.sketch, cfg.sketchSmall, `${name} — architect's sketch`)}
          <div ref={photo} className="absolute inset-0" style={{ clipPath: "inset(100% 0 0 0)" }}>
            {img(cfg.photo, cfg.photoSmall, name)}
          </div>
          {cfg.night && (
            <div ref={night} className="absolute inset-0 opacity-0">
              {img(cfg.night, cfg.nightSmall, `${name} at night`)}
            </div>
          )}
          {!cfg.night && <div ref={night} className="hidden" />}
          {/* the light line the building "prints" behind */}
          <div ref={line} className="pointer-events-none absolute inset-x-0 opacity-0" data-rise-line>
            <div className="h-[2px] -translate-y-1/2 bg-white shadow-[0_0_18px_4px_rgba(157,208,214,.9)]" />
            <div className="absolute inset-x-0 top-0 h-24 -translate-y-full bg-gradient-to-t from-[#9dd0d6]/25 to-transparent" />
          </div>
        </div>

        {/* caption */}
        <div className={cn("pointer-events-none absolute inset-x-0 top-0 px-5 pb-20 pt-24 sm:px-10", ink ? "text-[#10181a]" : "bg-gradient-to-b from-black/55 to-transparent text-white")}>
          <p className={cn("text-[11px] font-semibold uppercase tracking-[0.32em]", ink ? "text-[#10181a]/60" : "text-white/70")}>
            {phase === "sketch" ? "The drawing" : phase === "night" ? "Complete" : "Rising"}
          </p>
          <h2 key={title} className="mt-2 max-w-lg animate-[fadeUp_.5s_ease-out] font-serif text-[34px] leading-tight sm:text-[52px]" data-rise-title>
            {title}
          </h2>
          <p key={text} className={cn("mt-2 max-w-sm animate-[fadeUp_.6s_ease-out] text-[14px]", ink ? "text-[#10181a]/70" : "text-white/80")}>
            {text}
          </p>
          {stop.image && phase === "build" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={stop.image} src={stop.image} alt={stop.title} className="mt-4 hidden w-72 animate-[fadeUp_.5s_ease-out] rounded-xl object-cover shadow-lift sm:block" />
          )}
        </div>

        {/* level counter + rail */}
        <div className={cn("pointer-events-none absolute bottom-8 right-5 flex items-end gap-4 sm:bottom-12 sm:right-10", phase === "sketch" || (ink && fit === "height") ? "text-[#10181a]" : "text-white")} data-rise-level={level}>
          <div className="text-right [text-shadow:0_1px_12px_rgba(0,0,0,.35)]">
            <p className="text-[10px] uppercase tracking-[0.35em] opacity-75">{level === 0 ? "Street level" : level >= cfg.floors ? "Top floor" : "Level"}</p>
            <p className="font-display text-[56px] font-extralight leading-none tabular-nums sm:text-[84px]">{pad(level)}</p>
          </div>
          <div className="relative h-40 w-px bg-current/30 sm:h-56">
            <div ref={bar} className="absolute bottom-0 left-0 h-0 w-px bg-current" />
            {stops.map((s) => (
              <span
                key={s.level}
                className={cn("absolute left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full border border-current", level >= s.level ? "bg-current" : "bg-transparent")}
                style={{ bottom: `${(s.level / cfg.floors) * 100}%` }}
              />
            ))}
          </div>
        </div>

        {phase === "sketch" && <p className="pointer-events-none absolute bottom-8 left-1/2 hidden -translate-x-1/2 animate-pulse text-[11px] uppercase tracking-[0.35em] text-[#10181a]/70 sm:block">Scroll ↓</p>}
      </div>
    </section>
  );
}
