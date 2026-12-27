"use client";
/* eslint-disable @next/next/no-img-element -- pre-sized stills with srcSet */

import { useEffect, useRef, useState } from "react";
import { ChevronsLeftRight } from "lucide-react";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

export type BAPair = { label: string; before: string; after: string; beforeLabel: string; afterLabel: string };

const srcSet = (base: string) => `${base}-960.jpg 960w, ${base}.jpg 1600w`;

/**
 * Before / after: two pictures from the same camera, a line you drag (mouse, finger or arrow keys).
 * When it first comes into view the line sweeps once to show it can move. Tabs switch the pair.
 */
export function BeforeAfter({ title, subtitle, pairs }: { title: string; subtitle: string; pairs: BAPair[] }) {
  const [pi, setPi] = useState(0);
  const [pos, setPos] = useState(50);
  const [drag, setDrag] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const used = useRef(false);
  const pair = pairs[pi];

  // one gentle sweep the first time the slider is seen (skipped for reduced motion)
  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || used.current) return;
        io.disconnect();
        const t0 = performance.now();
        const step = (t: number) => {
          if (used.current) return;
          const k = Math.min(1, (t - t0) / 2200);
          setPos(50 + Math.sin(k * Math.PI * 2) * 22 * (1 - k));
          if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  const first = () => {
    if (used.current) return;
    used.current = true;
    track("cta_clicked", { cta: "before_after", pair: pair.label });
  };
  const moveTo = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  };

  return (
    <section id="before-after" className="bg-[#060708] text-white" aria-label="Before and after" data-before-after>
      <div className="mx-auto max-w-[1600px] px-5 py-20 sm:px-10 sm:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="text-[clamp(30px,4vw,56px)] font-semibold leading-[1.02] tracking-[-0.03em]">{title}</h2>
            <p className="mt-3 max-w-[560px] text-[15px] text-white/60">{subtitle}</p>
          </div>
          <div className="flex gap-1 rounded-full bg-white/[0.06] p-1 text-[13px]" role="tablist" aria-label="Choose a comparison">
            {pairs.map((p, k) => (
              <button
                key={p.label}
                type="button"
                role="tab"
                aria-selected={k === pi}
                onClick={() => {
                  setPi(k);
                  setPos(50);
                }}
                className={cn("rounded-full px-4 py-2 transition", k === pi ? "bg-white text-black" : "text-white/70 hover:text-white")}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div
          ref={box}
          className={cn("relative mt-10 aspect-[16/9] select-none overflow-hidden rounded-3xl ring-1 ring-white/10", drag ? "cursor-grabbing" : "cursor-ew-resize")}
          onPointerDown={(e) => {
            first();
            setDrag(true);
            (e.target as Element).setPointerCapture?.(e.pointerId);
            moveTo(e.clientX);
          }}
          onPointerMove={(e) => drag && moveTo(e.clientX)}
          onPointerUp={() => setDrag(false)}
          onPointerCancel={() => setDrag(false)}
          style={{ touchAction: "pan-y" }}
        >
          {/* after (full picture) */}
          <img key={`a-${pi}`} src={`${pair.after}.jpg`} srcSet={srcSet(pair.after)} sizes="(max-width: 1600px) 100vw, 1600px" alt={pair.afterLabel} className="absolute inset-0 h-full w-full object-cover" loading="lazy" draggable={false} />
          {/* before (clipped to the left of the line) */}
          <img
            key={`b-${pi}`}
            src={`${pair.before}.jpg`}
            srcSet={srcSet(pair.before)}
            sizes="(max-width: 1600px) 100vw, 1600px"
            alt={pair.beforeLabel}
            className="absolute inset-0 h-full w-full object-cover"
            style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
            loading="lazy"
            draggable={false}
          />
          <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-black/55 px-3 py-1.5 text-[12px] font-medium backdrop-blur" style={{ opacity: pos > 12 ? 1 : 0 }}>
            {pair.beforeLabel}
          </span>
          <span className="pointer-events-none absolute right-4 top-4 rounded-full bg-black/55 px-3 py-1.5 text-[12px] font-medium backdrop-blur" style={{ opacity: pos < 88 ? 1 : 0 }}>
            {pair.afterLabel}
          </span>
          {/* the line + handle (keyboard: a range input on top, invisible) */}
          <div className="pointer-events-none absolute inset-y-0 w-px bg-white shadow-[0_0_20px_rgba(255,255,255,0.6)]" style={{ left: `${pos}%` }}>
            <span className={cn("absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-black shadow-lg transition-transform", drag && "scale-110")}>
              <ChevronsLeftRight className="h-5 w-5" />
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(pos)}
            aria-label={`Compare ${pair.beforeLabel} and ${pair.afterLabel}`}
            onChange={(e) => {
              first();
              setPos(Number(e.target.value));
            }}
            className="peer absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
            onPointerDown={(e) => e.preventDefault()}
          />
        </div>
        <p className="mt-4 text-[12px] text-white/40">Pictures made from our 3D model of the sample villa — same camera, three stages.</p>
      </div>
    </section>
  );
}
