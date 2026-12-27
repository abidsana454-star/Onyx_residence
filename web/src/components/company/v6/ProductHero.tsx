"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

type Scene = { image: string; url: string; tab: number; note: string; noteAt: number[] };

const SCENE_MS = 4200;

/**
 * Hero v8 — the product sells itself. A browser window plays a short tour of the real Onyx platform (screenshots of
 * the demo project): a cursor moves to the next tab, clicks, the screen changes and a note points at what matters.
 * Behind it sits one of the studio's renders, because the platform is built on those pictures.
 */
export function ProductHero({
  kicker,
  headline,
  subtitle,
  cta,
  login,
  proof,
  backdrop,
  tabs,
  scenes,
}: {
  kicker: string;
  headline: string[];
  subtitle: string;
  cta: string;
  login: string;
  proof: string[];
  backdrop: string;
  tabs: string[];
  scenes: Scene[];
}) {
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<"show" | "move" | "click">("show");
  const [shown, setShown] = useState(false);
  const [paused, setPaused] = useState(false);
  const reduce = useRef(false);
  useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setShown(true), 120);
    let done = 0;
    scenes.forEach((s) => {
      const im = new Image();
      im.onload = im.onerror = () => window.dispatchEvent(new CustomEvent("onyx:preload", { detail: ++done / scenes.length }));
      im.src = s.image;
    });
    return () => clearTimeout(t);
  }, [scenes]);
  useEffect(() => {
    if (paused || reduce.current) return;
    const a = setTimeout(() => setPhase("move"), SCENE_MS - 1300);
    const b = setTimeout(() => setPhase("click"), SCENE_MS - 350);
    const c = setTimeout(() => {
      setI((x) => (x + 1) % scenes.length);
      setPhase("show");
    }, SCENE_MS);
    return () => [a, b, c].forEach(clearTimeout);
  }, [i, paused, scenes.length]);
  const cur = scenes[i];
  const nxt = scenes[(i + 1) % scenes.length];
  // cursor: rests near the note, then travels to the next tab
  const tabX = (t: number) => 33 + t * 9.3; // % across the window, measured on the screenshots
  const cx = phase === "show" ? cur.noteAt[0] + 6 : tabX(nxt.tab);
  const cy = phase === "show" ? cur.noteAt[1] + 8 : 3.4;
  return (
    <section id="home" className="relative overflow-hidden bg-[#f9fafb] pb-20 pt-28 sm:pt-32" data-product-hero data-scene={i}>
      <div className="mx-auto grid max-w-[1680px] gap-12 px-5 sm:px-10 xl:grid-cols-[minmax(0,0.72fr)_minmax(0,1.5fr)] xl:items-center">
        <div>
          <p className={cn("text-[15px] text-[#7d7d7d] transition-opacity duration-700", shown ? "opacity-100" : "opacity-0")}>{kicker}</p>
          <h1 className="mt-5 text-[clamp(46px,5.4vw,92px)] font-normal leading-[0.98] tracking-[-0.035em] text-[#0e3035]">
            {headline.map((l, k) => (
              <span key={l} className="block overflow-hidden pb-[0.08em]">
                <span
                  className={cn(
                    "block transition-transform duration-[1100ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                    shown ? "translate-y-0" : "translate-y-full"
                  )}
                  style={{ transitionDelay: `${120 + k * 120}ms` }}
                >
                  {l}
                </span>
              </span>
            ))}
          </h1>
          <p
            className={cn(
              "mt-7 max-w-[32em] text-[17px] leading-[1.6] text-[#4b5563] transition-all delay-500 duration-1000",
              shown ? "opacity-100" : "translate-y-3 opacity-0"
            )}
          >
            {subtitle}
          </p>
          <div
            className={cn(
              "mt-9 flex flex-wrap gap-3 transition-all delay-700 duration-1000",
              shown ? "opacity-100" : "translate-y-3 opacity-0"
            )}
          >
            <a href="#visit" className="v6-btn" onClick={() => track("cta_clicked", { cta: "hero", label: cta })}>
              {cta}
            </a>
            <Link
              prefetch={false}
              href="/login"
              className="v6-btn-ghost"
              onClick={() => track("cta_clicked", { cta: "hero_login", label: login })}
            >
              {login}
            </Link>
          </div>
          <ul
            className={cn(
              "mt-10 flex flex-wrap gap-x-8 gap-y-3 border-t border-[#0e3035]/12 pt-6 text-[15px] text-[#4b5563] transition-opacity delay-1000 duration-1000",
              shown ? "opacity-100" : "opacity-0"
            )}
          >
            {proof.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>

        <div
          className={cn(
            "relative transition-all duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
            shown ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0"
          )}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {/* the studio's render behind the product */}
          <div className="absolute -right-5 -top-8 bottom-10 left-16 overflow-hidden rounded-[28px] sm:-right-10" aria-hidden>
            <img src={backdrop} alt="" className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-[#0e3035]/35" />
          </div>

          <div
            className="relative mt-10 overflow-hidden rounded-[16px] bg-[#0b1416] shadow-[0_60px_120px_-40px_rgba(14,48,53,0.75)] ring-1 ring-black/20 xl:mt-14 xl:-ml-6"
            data-product-window
          >
            <div className="flex items-center gap-3 border-b border-white/10 bg-[#121c1e] px-4 py-2.5">
              <span className="flex gap-1.5" aria-hidden>
                <i className="h-3 w-3 rounded-full bg-[#ff5f57]" />
                <i className="h-3 w-3 rounded-full bg-[#febc2e]" />
                <i className="h-3 w-3 rounded-full bg-[#28c840]" />
              </span>
              <span
                className="mx-auto max-w-[60%] truncate rounded-md bg-white/8 px-4 py-1 text-center text-[12px] text-white/60"
                data-product-url
              >
                {cur.url}
              </span>
              <span className="w-12" />
            </div>
            <div className="relative aspect-[16/10]">
              {scenes.map((s, k) => (
                <img
                  key={s.image}
                  src={s.image}
                  alt={k === i ? `Onyx platform: ${tabs[s.tab]}` : ""}
                  aria-hidden={k !== i}
                  className={cn(
                    "absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-500",
                    k === i ? "opacity-100" : "opacity-0"
                  )}
                />
              ))}
              {/* note */}
              <div
                key={`n${i}`}
                className="v6-caption-in pointer-events-none absolute z-10 max-w-[230px] rounded-xl bg-white px-4 py-3 text-[14px] leading-snug text-[#0e3035] shadow-[0_16px_40px_-12px_rgba(0,0,0,0.5)]"
                style={{ left: `${cur.noteAt[0]}%`, top: `${cur.noteAt[1]}%`, animationDelay: "350ms" }}
                data-product-note
              >
                {cur.note}
              </div>
              {/* cursor */}
              <svg
                className="pointer-events-none absolute z-20 h-6 w-6 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)] transition-all duration-[950ms] ease-[cubic-bezier(0.65,0,0.35,1)]"
                style={{ left: `${cx}%`, top: `${cy}%`, transform: phase === "click" ? "scale(0.82)" : "scale(1)" }}
                viewBox="0 0 24 24"
                aria-hidden
              >
                <path
                  d="M4 2l15 9.5-6.6 1.4 3.9 7.3-2.8 1.5-3.9-7.4L4 19z"
                  fill="#fff"
                  stroke="#0e3035"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </svg>
              {phase === "click" && (
                <span
                  className="pointer-events-none absolute z-10 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/50 pulse-ring"
                  style={{ left: `${cx}%`, top: `${cy}%` }}
                  aria-hidden
                />
              )}
            </div>
          </div>

          <div className="relative mt-5 flex flex-wrap gap-2 xl:-ml-6" role="tablist" aria-label="Platform tour">
            {scenes.map((s, k) => (
              <button
                key={s.image}
                role="tab"
                aria-selected={k === i}
                onClick={() => {
                  setI(k);
                  setPhase("show");
                }}
                className={cn(
                  "rounded-full px-4 py-2 text-[14px] transition",
                  k === i ? "bg-[#114046] text-white" : "bg-white text-[#4b5563] ring-1 ring-[#0e3035]/12 hover:text-[#114046]"
                )}
                data-product-tab={k}
              >
                {tabs[s.tab]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
