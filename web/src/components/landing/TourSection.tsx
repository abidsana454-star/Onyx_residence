"use client";

import { useEffect, useRef, useState } from "react";
import { pilot } from "@/config/pilot";
import { cn } from "@/utils/cn";

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Start page "walk through the home": a tall sticky block, one full-screen render per stop
 * (src/config/pilot.json → tour). Scrolling cross-fades to the next room with a slow push-in,
 * the caption changes and the counter shows the level (Ground floor 01, Lower level -1 …).
 * Only the current and next pictures are loaded eagerly; the rest are lazy.
 */
export function TourSection() {
  const stops = pilot.tour?.stops ?? [];
  const wrap = useRef<HTMLDivElement>(null);
  const layers = useRef<(HTMLDivElement | null)[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);

  useEffect(() => {
    const el = wrap.current;
    if (!el || !stops.length) return;
    let raf = 0;
    const frame = () => {
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const p = total > 0 ? clamp(-r.top / total) : 0;
      const pos = p * (stops.length - 1); // 0 … n-1
      const i = Math.floor(pos);
      const f = pos - i;
      // hold each room for the first 45 % of its slot, then cross-fade
      const fade = clamp((f - 0.45) / 0.55);
      layers.current.forEach((l, k) => {
        if (!l) return;
        let o = 0;
        let s = 1.1;
        if (k === i) {
          o = 1;
          s = 1.0 + f * 0.06;
        } else if (k === i + 1) {
          o = fade;
          s = 1.1 - fade * 0.1;
        }
        l.style.opacity = o.toFixed(3);
        l.style.transform = `scale(${s.toFixed(4)})`;
        l.style.visibility = o > 0 ? "visible" : "hidden";
      });
      if (bar.current) bar.current.style.height = `${p * 100}%`;
      setCur(fade > 0.5 ? Math.min(i + 1, stops.length - 1) : i);
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    };
    frame();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [stops.length]);

  if (!stops.length) return null;
  const s = stops[cur];

  return (
    <section ref={wrap} className="relative bg-[#0b1214]" style={{ height: `${stops.length * 90 + 10}vh` }} data-tour aria-label={pilot.tour?.eyebrow ?? "Walk through the home"}>
      <div className="sticky top-0 h-dvh overflow-hidden">
        {stops.map((st, k) => (
          <div
            key={st.image}
            ref={(d) => {
              layers.current[k] = d;
            }}
            className="absolute inset-0 will-change-[opacity,transform]"
            style={{ opacity: k === 0 ? 1 : 0, visibility: k === 0 ? "visible" : "hidden" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={st.image}
              srcSet={st.imageSmall ? `${st.imageSmall} 960w, ${st.image} 1920w` : undefined}
              sizes="100vw"
              alt={st.title}
              loading={k <= 1 ? "eager" : "lazy"}
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
        ))}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,.7),rgba(0,0,0,.25)_30%,transparent_45%,transparent_60%,rgba(0,0,0,.6))]" />

        <div className="pointer-events-none absolute inset-x-0 top-0 px-5 pt-24 text-white [text-shadow:0_1px_14px_rgba(0,0,0,.45)] sm:px-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-white/75">{pilot.tour?.eyebrow ?? "Inside"}</p>
          <h2 key={s.title} className="mt-2 max-w-xl animate-[fadeUp_.5s_ease-out] font-serif text-[34px] leading-tight sm:text-[56px]" data-tour-title>
            {s.title}
          </h2>
          <p key={s.text} className="mt-2 max-w-sm animate-[fadeUp_.6s_ease-out] text-[14px] text-white/85">
            {s.text}
          </p>
        </div>

        <div className="pointer-events-none absolute bottom-8 right-5 flex items-end gap-4 text-white sm:bottom-12 sm:right-10" data-tour-stop={cur}>
          <div className="text-right [text-shadow:0_1px_12px_rgba(0,0,0,.4)]">
            <p key={s.label} className="animate-[fadeUp_.4s_ease-out] text-[10px] uppercase tracking-[0.35em] text-white/80">{s.label}</p>
            <p key={s.number} className="animate-[fadeUp_.4s_ease-out] font-display text-[56px] font-extralight leading-none tabular-nums sm:text-[84px]">{s.number}</p>
          </div>
          <div className="relative h-40 w-px bg-white/30 sm:h-56">
            <div ref={bar} className="absolute left-0 top-0 h-0 w-px bg-white" />
            {stops.map((_, k) => (
              <span
                key={k}
                className={cn("absolute left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white", k <= cur ? "bg-white" : "bg-transparent")}
                style={{ top: `${(k / (stops.length - 1)) * 100}%` }}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
