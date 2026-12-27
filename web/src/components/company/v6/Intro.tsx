"use client";

import { useEffect, useState } from "react";
import { cn } from "@/utils/cn";

/**
 * Opening (v12.2): Onyx teal screen. A pencil sketch of the tower draws itself above the ONYX RENDERS wordmark while the
 * walk-through frames load. Then a line of light sweeps up the screen from the ground: below it the drawing is gone
 * and the real rendered tower at dusk stands in its place (drawing → reality). ~4.5 s at most; skipped for reduced
 * motion. Fires `onyx:intro-done` so the hero text animates in after the reveal. Also draws the thin teal
 * page-progress bar at the very top once the opening is gone.
 */
type Phase = "load" | "wipe" | "done";

export function Intro() {
  const [pct, setPct] = useState(0);
  const [phase, setPhase] = useState<Phase>("load");
  const [page, setPage] = useState(0);
  const [wipe, setWipe] = useState(0); // 0 → 1: how far the light line has climbed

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
    let fired = false;
    const onP = (e: Event) => (target = Math.max(target, (e as CustomEvent<number>).detail));
    window.addEventListener("onyx:preload", onP);
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    let w0 = 0;
    const tick = (t: number) => {
      const el = t - t0;
      if (!w0) {
        const goal = el > 4000 ? 1 : Math.min(target, el / 2900); // long enough for the sketch to draw, never over 4 s
        shownPct += (goal - shownPct) * 0.14;
        setPct(shownPct);
        if (shownPct > 0.995) {
          setPct(1);
          w0 = t + 250;
          setPhase("wipe");
        }
      } else {
        const k = Math.min(1, Math.max(0, (t - w0) / 1500));
        setWipe(ease(k));
        if (k > 0.55 && !fired) {
          fired = true;
          document.documentElement.style.overflow = "";
          done();
        }
        if (k >= 1) {
          setPhase("done");
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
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

  const edge = (1 - wipe) * 100; // % from the top where the light line is
  return (
    <>
      <div
        className="fixed inset-x-0 top-0 z-[70] h-[3px] origin-left bg-[#114046]"
        style={{ transform: `scaleX(${page})`, opacity: phase === "done" ? 1 : 0 }}
        aria-hidden
        data-page-progress
      />
      {phase !== "done" && (
        <div className="pointer-events-none fixed inset-0 z-[80]" data-intro data-intro-phase={phase} aria-hidden>
          {/* the teal drawing sheet; the part below the light line is cut away */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-end bg-[#0e3035] pb-[13vh] text-white"
            style={{ clipPath: `inset(0 0 ${wipe * 100}% 0)` }}
          >
            <div className="pointer-events-none absolute inset-0 opacity-50 [background-image:linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:48px_48px]" />
            <div className="relative h-[min(46vh,58vw)] w-[min(46vh,58vw)]" data-intro-sketch>
              <SketchTower />
            </div>
            <div className="relative mt-[3vh] flex flex-col items-center">
              <div className="flex overflow-hidden">
                {"ONYX".split("").map((l, k) => (
                  <span
                    key={k}
                    className="v6-letter font-display text-[clamp(56px,10vw,150px)] font-semibold leading-none tracking-[0.22em] [margin-right:-0.22em]"
                    style={{ animationDelay: `${150 + k * 90}ms` }}
                  >
                    {l}
                  </span>
                ))}
              </div>
              <span
                className="v6-letter mt-4 font-display text-[clamp(11px,1.3vw,15px)] font-medium tracking-[0.6em] text-[#bac3c8] [margin-right:-0.6em]"
                style={{ animationDelay: "550ms" }}
              >
                RENDERS
              </span>
            </div>
            <div
              className={cn(
                "absolute bottom-[5vh] left-1/2 w-[min(320px,70vw)] -translate-x-1/2 transition-opacity duration-300",
                phase === "load" ? "opacity-100" : "opacity-0"
              )}
            >
              <div className="h-px w-full bg-white/15">
                <div className="h-px origin-left bg-white" style={{ transform: `scaleX(${pct})` }} />
              </div>
              <p className="mt-3 text-center text-[12px] tabular-nums text-white/60">{Math.round(pct * 100)}%</p>
            </div>
          </div>
          {/* the line of light climbing the screen */}
          {phase === "wipe" && wipe < 1 && (
            <div className="absolute inset-x-0" style={{ top: `${edge}%` }}>
              <div className="h-[2px] -translate-y-1/2 bg-white shadow-[0_0_24px_6px_rgba(255,236,200,0.75),0_0_80px_20px_rgba(255,220,170,0.35)]" />
              <div className="h-[18vh] bg-gradient-to-b from-[rgba(255,236,200,0.22)] to-transparent" />
            </div>
          )}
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
