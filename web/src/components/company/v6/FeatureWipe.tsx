"use client";

import { useEffect, useRef, useState } from "react";

type Slide = { src: string; title: string; text: string };

/*
 * Full-bleed interiors (v12): the section is pinned for a few screens; each render fills the screen with a slow push-in,
 * and the next one wipes across it from the right on scroll, behind a thin light line. Captions change with it.
 */
export function FeatureWipe({ title, slides }: { title: string[]; slides: Slide[] }) {
  const wrap = useRef<HTMLElement>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = wrap.current;
      if (el) {
        const r = el.getBoundingClientRect();
        const v = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
        setP((o) => (Math.abs(o - v) > 0.001 ? v : o));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const n = slides.length;
  const seg = 1 / Math.max(1, n - 1);
  const active = Math.min(n - 1, Math.round(p / seg));
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  return (
    <section
      ref={wrap}
      id="interiors"
      className="relative bg-[#0e3035]"
      style={{ height: `${100 + (n - 1) * 90}vh` }}
      data-nav-light
      data-feature-wipe
      data-active={active}
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden text-white">
        {slides.map((s, k) => {
          // slide k wipes in during segment k-1 → k
          const t = k === 0 ? 1 : ease(Math.min(1, Math.max(0, (p - (k - 1) * seg) / (seg * 0.8))));
          const zoom = 1.12 - 0.12 * Math.min(1, Math.max(0, (p - (k - 1) * seg) / (seg * 1.6)));
          return (
            <div
              key={s.src}
              className="absolute inset-0"
              style={{ clipPath: `inset(0 0 0 ${(1 - t) * 100}%)`, zIndex: k }}
              data-feature-slide={k}
            >
              <img
                src={s.src}
                alt={s.title}
                loading="lazy"
                className="h-full w-full object-cover will-change-transform"
                style={{ transform: `scale(${zoom})` }}
              />
              {k > 0 && t > 0 && t < 1 && (
                <span
                  className="absolute inset-y-0 w-[2px] bg-white shadow-[0_0_30px_8px_rgba(255,255,255,0.45)]"
                  style={{ left: `${(1 - t) * 100}%` }}
                />
              )}
            </div>
          );
        })}
        <div className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(180deg,rgba(14,48,53,0.45)_0%,transparent_30%,transparent_55%,rgba(14,48,53,0.85)_100%)]" />

        <div className="absolute inset-x-0 bottom-0 z-30 mx-auto flex max-w-[1600px] flex-wrap items-end justify-between gap-8 px-5 pb-12 sm:px-10 sm:pb-16">
          <div>
            <h2 className="text-[clamp(38px,5.4vw,88px)] font-light leading-[1] tracking-[-0.03em]">
              {title.map((l, k) => (
                <span key={l} className={k > 0 ? "block font-medium" : "block"}>
                  {l}
                </span>
              ))}
            </h2>
          </div>
          <div className="w-full max-w-[380px]">
            <div key={active} className="v6-caption-in">
              <p className="text-[13px] tabular-nums text-white/70">
                {String(active + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
              </p>
              <p className="mt-1 text-[24px] font-normal tracking-[-0.01em]">{slides[active].title}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-white/75">{slides[active].text}</p>
            </div>
            <div className="mt-5 flex gap-1.5">
              {slides.map((s, k) => (
                <span key={s.src} className="h-[2px] flex-1 overflow-hidden bg-white/25">
                  <span
                    className="block h-full origin-left bg-white transition-transform duration-500"
                    style={{ transform: `scaleX(${k <= active ? 1 : 0})` }}
                  />
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
