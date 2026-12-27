"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";

/**
 * Opening (v12): Onyx teal screen with the ONYX wordmark while the walk-through frames load. Then the letters turn
 * into windows — the tower at dusk shows through them — and the camera flies through the Y into the hero.
 * ~3.5 s at most; skipped for reduced motion. Fires `onyx:intro-done` so the hero text animates in after the reveal.
 * Also draws the thin teal page-progress bar at the very top once the opening is gone.
 */
type Phase = "load" | "open" | "zoom" | "done";

export function Intro() {
  const [pct, setPct] = useState(0);
  const [phase, setPhase] = useState<Phase>("load");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState({ w: 1440, h: 900 });
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const word = useRef<SVGTextElement>(null);
  const [ready, setReady] = useState(false); // measured on the client: avoids a jump from the server-sized wordmark

  useLayoutEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    on();
    setReady(true);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const fs = Math.min(size.w * 0.22, size.h * 0.22, 230);
  // the wordmark sits low; the building sketch draws itself above it
  const ty = size.h * 0.66;
  const sketchTop = size.h * 0.07;
  const sketchH = Math.max(120, ty - fs * 0.5 - sketchTop - size.h * 0.03);

  // the point we fly through: middle of the stem of the Y
  useLayoutEffect(() => {
    const el = word.current;
    if (!el) return;
    try {
      const r = el.getExtentOfChar(2);
      // glyph cell includes the letter spacing; the lower stem sits just under the middle of the line
      setOrigin({ x: r.x + (r.width - fs * 0.04) / 2, y: ty + fs * 0.2 });
    } catch {
      setOrigin({ x: size.w / 2 + fs * 0.35, y: ty + fs * 0.25 });
    }
  }, [size, fs, ty]);

  useEffect(() => {
    const done = () => window.dispatchEvent(new CustomEvent("onyx:intro-done"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase("done");
      done();
      return;
    }
    document.documentElement.style.overflow = "hidden";
    const t0 = performance.now();
    let target = 0;
    let shownPct = 0;
    let raf = 0;
    const timers: number[] = [];
    const onP = (e: Event) => (target = Math.max(target, (e as CustomEvent<number>).detail));
    window.addEventListener("onyx:preload", onP);
    const tick = (t: number) => {
      const el = t - t0;
      const goal = el > 4000 ? 1 : Math.min(target, el / 2900); // long enough for the sketch to draw (~2.9 s), never longer than 4 s
      shownPct += (goal - shownPct) * 0.14;
      setPct(shownPct);
      if (shownPct > 0.995) {
        setPct(1);
        timers.push(window.setTimeout(() => setPhase("open"), 150));
        timers.push(window.setTimeout(() => setPhase("zoom"), 1050));
        timers.push(
          window.setTimeout(() => {
            document.documentElement.style.overflow = "";
            done();
          }, 1900)
        );
        timers.push(window.setTimeout(() => setPhase("done"), 2500));
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      window.removeEventListener("onyx:preload", onP);
      document.documentElement.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    const on = () => setPage(window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight));
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  const textProps = {
    x: size.w / 2,
    y: ty,
    textAnchor: "middle" as const,
    dominantBaseline: "central" as const,
    fontSize: fs,
    fontWeight: 600,
    letterSpacing: fs * 0.04,
    style: { fontFamily: "'Jost Variable', Jost, sans-serif" },
  };
  const zoom = phase === "zoom" || phase === "done";
  return (
    <>
      <div
        className="fixed inset-x-0 top-0 z-[70] h-[3px] origin-left bg-[#114046]"
        style={{ transform: `scaleX(${page})`, opacity: phase === "done" ? 1 : 0 }}
        aria-hidden
        data-page-progress
      />
      {phase !== "done" && (
        <div
          className={cn("pointer-events-none fixed inset-0 z-[80]", !ready && "bg-[#0e3035]")}
          data-intro
          data-intro-phase={phase}
          aria-hidden
        >
          <div className="absolute inset-0" style={{ visibility: ready ? "visible" : "hidden" }}>
            <svg
              width={size.w}
              height={size.h}
              className="absolute inset-0 will-change-transform"
              style={{
                transformOrigin: origin ? `${origin.x}px ${origin.y}px` : "50% 50%",
                transform: zoom ? "scale(90)" : "scale(1)",
                transition: zoom ? "transform 1100ms cubic-bezier(0.7, 0, 0.84, 0)" : "transform 900ms cubic-bezier(0.16,1,0.3,1)",
              }}
            >
              <defs>
                <mask id="onyx-intro-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={size.w} height={size.h}>
                  <rect width={size.w} height={size.h} fill="white" />
                  <text ref={word} {...textProps} fill="black">
                    ONYX
                  </text>
                </mask>
              </defs>
              <rect
                width={size.w}
                height={size.h}
                fill="#0e3035"
                mask="url(#onyx-intro-mask)"
                style={{ opacity: zoom ? 0 : 1, transition: zoom ? "opacity 400ms ease-in 650ms" : "none" }}
              />
              {/* solid letters while loading; they fade to reveal the tower behind */}
              <text
                {...textProps}
                fill="#ffffff"
                className="transition-opacity duration-700"
                style={{ ...textProps.style, opacity: phase === "load" ? 1 : 0 }}
              >
                ONYX
              </text>
            </svg>
            {/* pencil sketch of the tower, drawn line by line while the film loads */}
            <div
              className={cn(
                "absolute left-1/2 -translate-x-1/2 transition-opacity duration-500",
                phase === "load" ? "opacity-100" : "opacity-0"
              )}
              style={{ top: sketchTop, height: sketchH, width: sketchH }}
              data-intro-sketch
            >
              <SketchTower />
            </div>
            <div
              className={cn(
                "absolute inset-x-0 text-center transition-opacity duration-500",
                phase === "load" ? "opacity-100" : "opacity-0"
              )}
              style={{ top: ty + fs * 0.5 }}
            >
              <span className="font-display text-[clamp(11px,1.3vw,15px)] font-medium tracking-[0.6em] text-[#bac3c8]">RENDERS</span>
            </div>
            <div
              className={cn(
                "absolute bottom-10 left-1/2 w-[min(320px,70vw)] -translate-x-1/2 transition-opacity duration-500",
                phase === "load" ? "opacity-100" : "opacity-0"
              )}
            >
              <div className="h-px w-full bg-white/15">
                <div className="h-px origin-left bg-white" style={{ transform: `scaleX(${pct})` }} />
              </div>
              <p className="mt-3 text-center text-[12px] tabular-nums text-white/60">{Math.round(pct * 100)}%</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* Tower elevation as an architect's pencil sketch: construction lines run past the corners, floors are slightly
   uneven, then glazing, the twin blades of the crown, trees and a little shading. Each line draws itself in order. */
function SketchTower() {
  const j = (k: number) => Math.sin(k * 12.9898) * 1.6; // fixed "hand" wobble
  const lines: { d: string; w: number; o: number; t: number }[] = [];
  const add = (d: string, w: number, o: number, t: number) => lines.push({ d, w, o, t });
  // ground + construction lines
  add("M6 382 L394 381", 1.4, 0.9, 0);
  add("M150 392 L150 18", 0.5, 0.35, 0.05);
  add("M250 392 L250 14", 0.5, 0.35, 0.1);
  add("M60 320.5 L340 319.5", 0.5, 0.35, 0.12);
  // podium
  add("M84 320 L316 320", 1.5, 1, 0.25);
  add("M90 314 L91 386", 1.5, 1, 0.3);
  add("M310 314 L309 386", 1.5, 1, 0.33);
  for (let x = 108, k = 0; x <= 292; x += 23, k++) add(`M${x + j(k) * 0.3} 334 L${x} 381`, 0.8, 0.7, 0.42 + k * 0.025);
  add("M90 334 L310 333", 0.8, 0.7, 0.4);
  // tower body
  add("M150 322 L151 96", 1.7, 1, 0.55);
  add("M250 322 L249 70", 1.7, 1, 0.6);
  for (let y = 306, k = 0; y >= 116; y -= 12.5, k++)
    add(`M${146 + j(k)} ${y + j(k + 3) * 0.4} L${254 + j(k + 7)} ${y}`, 0.9, 0.85, 0.75 + k * 0.035);
  for (const [k, x] of [175, 200, 225].entries()) add(`M${x} 312 L${x + j(k) * 0.4} 112`, 0.6, 0.55, 1.15 + k * 0.05);
  // crown: two slanted blades
  add("M151 96 L183 42 L183 112", 1.6, 1, 1.3);
  add("M197 110 L249 28 L249 70", 1.6, 1, 1.38);
  add("M183 42 L188 34", 0.6, 0.5, 1.45);
  add("M249 28 L254 20", 0.6, 0.5, 1.48);
  // lit balconies on the west face
  for (let y = 132, k = 0; y <= 290; y += 25, k++) add(`M151 ${y} L138 ${y + 7} L151 ${y + 9}`, 1, 0.9, 1.5 + k * 0.04);
  // shading on the east face
  for (let y = 120, k = 0; y <= 300; y += 9, k++) add(`M${238 + j(k)} ${y + 8} L249 ${y}`, 0.5, 0.45, 1.75 + k * 0.012);
  // trees + people for scale
  add("M44 382 L45 352 M45 360 L36 352 M45 356 L54 349", 1, 0.85, 1.9);
  add("M45 346 m-17 0 a17 15 0 1 0 34 0 a17 15 0 1 0 -34 0", 1, 0.8, 1.95);
  add("M356 382 L355 356 M355 362 L347 356", 1, 0.85, 2.0);
  add("M355 348 m-14 0 a14 13 0 1 0 28 0 a14 13 0 1 0 -28 0", 1, 0.8, 2.05);
  add("M120 382 L120 371 M120 368 m-2.2 0 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0", 0.8, 0.8, 2.1);
  add("M276 382 L276 372 M276 369 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0", 0.8, 0.8, 2.12);
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" fill="none" stroke="white" strokeLinecap="round" strokeLinejoin="round">
      {lines.map((l, k) => (
        <path
          key={k}
          d={l.d}
          pathLength={1}
          className="v6-draw"
          style={{ strokeWidth: l.w, opacity: l.o, animationDelay: `${l.t * 900}ms`, animationDuration: "900ms" }}
        />
      ))}
    </svg>
  );
}
