"use client";
/* eslint-disable @next/next/no-img-element -- pre-sized webp renders with srcSet */

import { useEffect, useState } from "react";
import { cn } from "@/utils/cn";

export type ReelItem = { title: string; text: string; img: string; srcSet?: string; pos?: string };

/**
 * "Features — we give more": a numbered list on a glass panel; the full-screen picture behind it changes with the
 * chosen item (slow push-in), and moves on by itself until the visitor picks one.
 */
export function FeatureReel({ title, kicker, text, items, ms = 6500 }: { title: string; kicker: string; text: string; items: ReelItem[]; ms?: number }) {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => setI((k) => (k + 1) % items.length), ms);
    return () => clearTimeout(t);
  }, [i, auto, items.length, ms]);
  return (
    <section id="features" className="relative h-[100svh] min-h-[640px] overflow-hidden bg-black text-white" data-feature-reel>
      {items.map((it, k) => (
        <img key={it.title} src={it.img} srcSet={it.srcSet} sizes="100vw" alt={k === i ? it.title : ""} loading="lazy" className={cn("absolute inset-0 h-full w-full object-cover transition-[opacity,transform] ease-out", k === i ? "scale-100 opacity-100" : "scale-[1.07] opacity-0")} style={{ objectPosition: it.pos ?? "50% 50%", transitionDuration: k === i ? `1400ms, ${ms + 1500}ms` : "1400ms, 1400ms" }} />
      ))}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(5,7,8,0.85)_0%,rgba(5,7,8,0.35)_38%,rgba(5,7,8,0)_62%)]" />
      <div className="relative z-10 mx-auto flex h-full max-w-[1680px] items-center px-5 pt-16 sm:px-10">
        <div className="w-full max-w-[360px]">
          <h2 className="font-display text-[clamp(30px,3.2vw,46px)] font-extralight uppercase tracking-[0.06em]">{title}</h2>
          <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.34em] text-white/60">{kicker}</p>
          <p className="mt-4 text-[13px] leading-relaxed text-white/70">{text}</p>
          <ol className="mt-6 space-y-2" data-reel-list>
            {items.map((it, k) => (
              <li key={it.title}>
                <button
                  type="button"
                  onClick={() => {
                    setI(k);
                    setAuto(false);
                  }}
                  className={cn("relative flex w-full items-center gap-4 overflow-hidden rounded-lg px-4 py-3 text-left text-[11px] font-medium uppercase tracking-[0.22em] ring-1 transition", k === i ? "bg-white text-[#070a0b] ring-white" : "bg-black/25 text-white/80 ring-white/15 backdrop-blur hover:ring-white/50")}
                >
                  <span className={cn("font-display text-[12px] font-light", k === i ? "text-[#070a0b]/50" : "text-white/40")}>{String(k + 1).padStart(2, "0")}</span>
                  {it.title}
                  {k === i && auto && <span key={i} className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#070a0b]/40" style={{ animation: `reelBar ${ms}ms linear forwards` }} />}
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <p className="absolute bottom-8 right-5 z-10 max-w-[420px] text-right text-[14px] leading-relaxed text-white/85 sm:right-10" data-reel-text>
        {items[i].text}
      </p>
      <style>{`@keyframes reelBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}`}</style>
    </section>
  );
}
