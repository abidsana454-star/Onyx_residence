"use client";
/* eslint-disable @next/next/no-img-element -- pre-sized webp renders with srcSet */

import { useEffect, useRef, useState } from "react";
import { ArrowRight, MapPin, Play } from "lucide-react";
import { cn } from "@/utils/cn";

export type HeroShot = { src: string; srcSet?: string; caption: string; pos?: string };
type Stat = { value: string; label: string };

/** Film grain over the whole hero (tiny SVG noise, no download). */
const GRAIN = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='0.5'/></svg>\")";

/**
 * Start page v2 — cinematic hero: full-screen renders that slowly push in and cross-fade (or a film when one is given),
 * a thin wide headline that reveals letter by letter, a glass panel with travel times and the location,
 * and a numbered slide strip you can click.
 */
export function HomeHero({ shots, title, kicker, text, stats, location, video, slideMs = 7000 }: { shots: HeroShot[]; title: [string, string]; kicker: string; text: string; stats: Stat[]; location: string; video?: string; slideMs?: number }) {
  const [i, setI] = useState(0);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const started = useRef(Date.now());
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 80);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (paused || shots.length < 2) return;
    started.current = Date.now();
    const t = setTimeout(() => setI((v) => (v + 1) % shots.length), slideMs);
    return () => clearTimeout(t);
  }, [i, paused, shots.length, slideMs]);
  const letters = (s: string, offset: number) =>
    s.split("").map((c, k) => (
      <span key={k} className="inline-block transition-all duration-[900ms] ease-out" style={{ transitionDelay: `${offset + k * 35}ms`, opacity: ready ? 1 : 0, transform: ready ? "none" : "translateY(0.4em)", filter: ready ? "none" : "blur(6px)" }}>
        {c === " " ? " " : c}
      </span>
    ));

  return (
    <section id="home" className="relative h-[100svh] min-h-[640px] w-full overflow-hidden bg-black text-white" data-home-hero onMouseEnter={() => setPaused(false)}>
      {/* pictures (or a film) */}
      {video ? (
        <video className="absolute inset-0 h-full w-full object-cover" src={video} autoPlay muted loop playsInline poster={shots[0]?.src} />
      ) : (
        shots.map((s, k) => (
          <img
            key={s.src}
            src={s.src}
            srcSet={s.srcSet}
            sizes="100vw"
            alt={k === 0 ? s.caption : ""}
            fetchPriority={k === 0 ? "high" : "low"}
            className={cn("absolute inset-0 h-full w-full object-cover transition-[opacity,transform] ease-out", k === i ? "scale-100 opacity-100" : "scale-[1.08] opacity-0")}
            style={{ objectPosition: s.pos ?? "50% 50%", transitionDuration: k === i ? `1600ms, ${slideMs + 2000}ms` : "1600ms, 1600ms" }}
          />
        ))
      )}
      {/* light: left shade for the text, bottom shade, vignette, grain */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(4,7,8,0.82)_0%,rgba(4,7,8,0.45)_38%,rgba(4,7,8,0)_65%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(4,7,8,0.75)_0%,rgba(4,7,8,0)_35%)]" />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_220px_rgba(0,0,0,0.65)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />

      <div className="relative z-10 mx-auto flex h-full max-w-[1680px] flex-col justify-center px-5 pt-16 sm:px-10">
        <p className={cn("text-[10.5px] font-medium uppercase tracking-[0.42em] text-white/70 transition-all duration-1000", ready ? "opacity-100" : "translate-y-3 opacity-0")}>{kicker}</p>
        <h1 className="mt-5 font-display text-[clamp(40px,7vw,112px)] font-extralight uppercase leading-[0.98] tracking-[0.02em]" aria-label={title.join(" ")}>
          <span className="block" aria-hidden>
            {letters(title[0], 150)}
          </span>
          <span className="block" aria-hidden>
            {letters(title[1], 150 + title[0].length * 35)}
          </span>
        </h1>

        <div className={cn("mt-8 max-w-[460px] rounded-2xl bg-black/25 p-6 ring-1 ring-white/10 backdrop-blur-md transition-all delay-700 duration-1000 sm:p-7", ready ? "opacity-100" : "translate-y-6 opacity-0")} data-hero-panel>
          <p className="text-[14px] leading-relaxed text-white/80">{text}</p>
          <div className="mt-6 grid grid-cols-3 gap-4 border-t border-white/15 pt-5">
            {stats.map((s) => (
              <div key={s.label}>
                <p className="font-display text-[34px] font-extralight leading-none">{s.value}</p>
                <p className="mt-2 text-[10px] uppercase leading-snug tracking-[0.18em] text-white/55">{s.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 flex items-center gap-2 text-[12px] text-white/70">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-[#070a0b]">
              <MapPin className="h-3.5 w-3.5" />
            </span>
            {location}
          </p>
        </div>

        <div className={cn("mt-8 flex flex-wrap gap-3 transition-all delay-1000 duration-1000", ready ? "opacity-100" : "translate-y-6 opacity-0")}>
          <a href="#apartments" className="group inline-flex items-center gap-3 rounded-full bg-white px-7 py-4 text-[11px] font-semibold uppercase tracking-[0.26em] text-[#070a0b] transition hover:bg-[#d9c8a9]">
            Select an apartment <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </a>
          <a href="#contact" className="inline-flex items-center gap-3 rounded-full border border-white/40 px-7 py-4 text-[11px] font-semibold uppercase tracking-[0.26em] backdrop-blur-sm transition hover:border-white hover:bg-white/10">
            <Play className="h-3.5 w-3.5 fill-current" /> Book a private visit
          </a>
        </div>
      </div>

      {/* slide strip */}
      {!video && shots.length > 1 && (
        <div className="absolute bottom-7 right-5 z-10 flex items-end gap-6 sm:right-10" data-hero-slides>
          <div className="hidden text-right sm:block">
            <p className="font-display text-[13px] font-light tracking-[0.3em] text-white/90">
              {String(i + 1).padStart(2, "0")} <span className="text-white/40">/ {String(shots.length).padStart(2, "0")}</span>
            </p>
            <p className="mt-1 max-w-[260px] text-[11px] text-white/55">{shots[i].caption}</p>
          </div>
          <div className="flex gap-2" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
            {shots.map((s, k) => (
              <button key={s.src} type="button" aria-label={`Picture ${k + 1}: ${s.caption}`} onClick={() => setI(k)} className="group relative h-10 w-10 sm:w-14">
                <span className="absolute inset-x-0 bottom-2 h-[2px] overflow-hidden bg-white/25">
                  <span
                    key={`${i}-${k}-${paused}`}
                    className={cn("block h-full bg-white", k < i ? "w-full" : "w-0")}
                    style={k === i ? { animation: paused ? undefined : `heroBar ${slideMs}ms linear forwards`, width: paused ? "50%" : undefined } : undefined}
                  />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <a href="#apartments" aria-label="Scroll down" className="absolute bottom-7 left-1/2 z-10 hidden -translate-x-1/2 flex-col items-center gap-2 text-[9px] uppercase tracking-[0.4em] text-white/60 md:flex">
        <span className="relative h-9 w-5 rounded-full border border-white/50">
          <span className="absolute left-1/2 top-1.5 h-1.5 w-0.5 -translate-x-1/2 animate-[heroWheel_1.8s_ease-in-out_infinite] rounded bg-white" />
        </span>
        Scroll
      </a>
      <style>{`@keyframes heroBar{from{width:0}to{width:100%}}@keyframes heroWheel{0%{opacity:0;transform:translate(-50%,0)}30%{opacity:1}100%{opacity:0;transform:translate(-50%,10px)}}`}</style>
    </section>
  );
}
