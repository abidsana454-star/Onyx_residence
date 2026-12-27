"use client";

import { useEffect, useRef, useState } from "react";
import { TOWER } from "@/data/projects";

const FRAMES = 36;

/**
 * Start page "360°" section: a tall sticky block — scrolling through it turns the tower once round
 * (the same 36 turntable frames the masterplan uses). Frames are preloaded after the section comes near the
 * screen; with "reduce motion" on, it stays on one still frame.
 */
export function TowerSpin({ dir, steps }: { dir: string; steps: { k: string; v: string; text: string }[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);

  // preload when the section approaches
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const w = window.innerWidth > 1400 ? 1920 : window.innerWidth > 700 ? 1280 : 640;
        let n = 0;
        for (let i = 0; i < FRAMES; i++) {
          const im = new Image();
          im.onload = im.onerror = () => {
            if (++n === FRAMES) setReady(true);
          };
          im.src = `${dir}/${w}/${i}.webp`;
        }
        if (img.current) img.current.dataset.w = String(w);
      },
      { rootMargin: "100% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [dir]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = wrap.current, im = img.current;
        if (!el || !im) return;
        const r = el.getBoundingClientRect();
        const total = el.offsetHeight - window.innerHeight;
        const p = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
        const f = Math.min(FRAMES - 1, Math.floor(p * FRAMES));
        if (ready) {
          const w = im.dataset.w || "1280";
          const src = `${dir}/${w}/${f}.webp`;
          if (!im.src.endsWith(src)) im.src = src;
        }
        setStep(Math.min(steps.length - 1, Math.floor(p * steps.length)));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [dir, ready, steps.length]);

  return (
    <section ref={wrap} className="relative h-[320vh] bg-[#040b0c]" aria-label="The tower, all the way round" data-tower-spin>
      <div className="sticky top-0 flex h-dvh items-center overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={img} src={`${dir}/1280/0.webp`} alt={`${TOWER.name} turning as you scroll`} className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#040b0c]/90 via-[#040b0c]/35 to-transparent" />
        <div className="relative mx-auto w-full max-w-7xl px-5 sm:px-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.42em] text-[#9dd0d6]">360° · scroll to turn</p>
          <ol className="mt-8 grid gap-8">
            {steps.map((s, i) => (
              <li key={s.k} className={`max-w-md transition-all duration-700 ${i === step ? "translate-x-0 opacity-100" : "-translate-x-2 opacity-25"}`}>
                <p className="font-display text-[44px] font-light leading-none tracking-tight text-white sm:text-[64px]">{s.v}</p>
                <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-white/60">{s.k}</p>
                <p className={`mt-3 font-serif text-[18px] leading-snug text-white/80 transition-opacity duration-700 ${i === step ? "opacity-100" : "opacity-0"}`}>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="absolute bottom-6 right-6 h-1 w-40 overflow-hidden rounded-full bg-white/15 sm:right-10">
          <div className="h-full bg-[#9dd0d6] transition-[width] duration-300" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
      </div>
    </section>
  );
}
