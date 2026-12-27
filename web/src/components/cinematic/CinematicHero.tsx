"use client";

import { useEffect, useState } from "react";
import { ArrowRight, MapPin } from "lucide-react";
import { cn } from "@/utils/cn";

export type HeroSlide = { src: string; alt: string; srcSet?: string; pos?: string };
export type HeroStat = { value: string; label: string };
export type HeroLink = { label: string; href: string; primary?: boolean; external?: boolean };

/**
 * Cinematic, full-screen hero (client request, Dec 2026 — "pro level", like interactive archviz sites):
 * slow camera drift over each render, soft cross-fades between them (or a film when one is supplied),
 * a large thin title on the left, a short text, three key numbers, the location and the next steps.
 * Section links sit centred at the top, the active one underlined.
 */
export function CinematicHero({
  slides,
  video,
  eyebrow,
  title,
  text,
  stats = [],
  location,
  links = [],
  nav = [],
  accent = "#9dd0d6",
  interval = 7000,
  compact = false,
  upper = true,
  className,
}: {
  slides: HeroSlide[];
  /** an mp4/webm fly-through; shown instead of the slides when it plays */
  video?: string | null;
  eyebrow?: string;
  title: string;
  text?: string;
  stats?: HeroStat[];
  location?: string | null;
  links?: HeroLink[];
  nav?: { label: string; href: string }[];
  accent?: string;
  interval?: number;
  /** a little shorter, for project pages with a header above */
  compact?: boolean;
  /** capitals (home page); project sites keep the client's own spelling */
  upper?: boolean;
  className?: string;
}) {
  const [i, setI] = useState(0);
  const [videoOk, setVideoOk] = useState(!!video);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const m = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    setStill(!!m?.matches);
  }, []);
  useEffect(() => {
    if (slides.length < 2 || still) return;
    const t = setInterval(() => setI((n) => (n + 1) % slides.length), interval);
    return () => clearInterval(t);
  }, [slides.length, interval, still]);
  const lines = title.split("\n");

  return (
    <section
      className={cn("relative isolate flex flex-col overflow-hidden bg-[#05090a] text-white", compact ? "min-h-[640px] h-[88svh]" : "min-h-[680px] h-[100svh]", className)}
      data-cinematic-hero
      data-hero
    >
      {/* pictures: each drifts slowly (a camera move), the next one fades in over it */}
      <div className="absolute inset-0 -z-10" aria-hidden>
        {video && videoOk ? (
          <video className="h-full w-full object-cover" src={video} autoPlay muted loop playsInline onError={() => setVideoOk(false)} />
        ) : (
          slides.map((s, k) => (
            <div key={s.src} className={cn("absolute inset-0 transition-opacity duration-[1600ms] ease-out", k === i ? "opacity-100" : "opacity-0")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.src}
                srcSet={s.srcSet}
                sizes="100vw"
                alt={k === 0 ? s.alt : ""}
                fetchPriority={k === 0 ? "high" : "low"}
                loading={k === 0 ? "eager" : "lazy"}
                className={cn("h-full w-full object-cover will-change-transform", !still && k === i && "animate-[heroDrift_14s_ease-out_forwards]")}
                style={{ objectPosition: s.pos ?? "50% 50%" }}
              />
            </div>
          ))
        )}
        {/* shade: darker on the left for the text, top for the menu, bottom for the numbers */}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,7,8,.78)_0%,rgba(3,7,8,.45)_34%,rgba(3,7,8,0)_62%)]" />
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/55 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/60 to-transparent" />
      </div>

      {/* section links, centred at the top */}
      {nav.length > 0 && (
        <nav className={cn("relative z-10 mx-auto hidden gap-10 md:flex", compact ? "mt-6" : "mt-24")} aria-label="Sections">
          {nav.map((n, k) => (
            <a key={n.href} href={n.href} className={cn("relative pb-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-white/75 transition hover:text-white", k === 0 && "text-white")}>
              {n.label}
              {k === 0 && <span className="absolute inset-x-0 -bottom-px h-px" style={{ background: accent }} />}
            </a>
          ))}
        </nav>
      )}

      <div className="relative z-10 mx-auto flex w-full max-w-[1500px] flex-1 flex-col justify-center px-6 sm:px-12">
        <div className="max-w-[560px]">
          {eyebrow && <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.32em] text-white/70 [animation:heroUp_.9s_ease-out_both]">{eyebrow}</p>}
          <h1 className={cn("font-display text-[clamp(40px,5.2vw,80px)] font-light leading-[0.98] tracking-[-0.02em]", upper && "uppercase")}>
            {lines.map((l, k) => (
              <span key={k} className="block [animation:heroUp_1s_ease-out_both]" style={{ animationDelay: `${0.12 + k * 0.12}s` }}>
                {l}
              </span>
            ))}
          </h1>
          {text && <p className="mt-6 max-w-[420px] text-[15px] leading-relaxed text-white/80 [animation:heroUp_1s_.45s_ease-out_both]">{text}</p>}

          {stats.length > 0 && (
            <>
              <div className="mt-8 h-px w-full max-w-[420px] bg-white/25" />
              <dl className="mt-7 flex gap-10 [animation:heroUp_1s_.6s_ease-out_both]" data-hero-stats>
                {stats.map((s) => (
                  <div key={s.label} className="max-w-[110px]">
                    <dd className="font-display text-[34px] font-light leading-none tracking-tight">{s.value}</dd>
                    <dt className="mt-2 text-[11px] leading-snug text-white/65">{s.label}</dt>
                  </div>
                ))}
              </dl>
            </>
          )}
          {location && (
            <p className="mt-8 flex items-center gap-3 text-[12px] text-white/80 [animation:heroUp_1s_.7s_ease-out_both]">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#05090a]">
                <MapPin className="h-4 w-4" />
              </span>
              {location}
            </p>
          )}
          {links.length > 0 && (
            <div className="mt-9 flex flex-wrap gap-3 [animation:heroUp_1s_.8s_ease-out_both]">
              {links.map((l) => (
                <a
                  key={l.href + l.label}
                  href={l.href}
                  target={l.external ? "_blank" : undefined}
                  rel={l.external ? "noreferrer" : undefined}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.22em] transition",
                    l.primary ? "bg-white text-[#05090a] hover:opacity-90" : "border border-white/45 text-white hover:border-white"
                  )}
                  style={l.primary ? { background: "#fff" } : undefined}
                >
                  {l.label}
                  {l.primary && <ArrowRight className="h-4 w-4" />}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* slide markers + scroll hint */}
      <div className="relative z-10 mx-auto mb-8 flex w-full max-w-[1500px] items-end justify-between px-6 sm:px-12">
        <div className="flex gap-2" role="tablist" aria-label="Pictures">
          {slides.length > 1 &&
            !(video && videoOk) &&
            slides.map((s, k) => (
              <button
                key={s.src}
                type="button"
                role="tab"
                aria-selected={k === i}
                aria-label={`Picture ${k + 1}`}
                onClick={() => setI(k)}
                className="relative h-[2px] w-10 overflow-hidden bg-white/25"
              >
                {k === i && <span key={i} className={cn("absolute inset-y-0 left-0 bg-white", still ? "w-full" : "animate-[heroBar_linear_forwards]")} style={{ animationDuration: `${interval}ms` }} />}
              </button>
            ))}
        </div>
        <a href={nav[0]?.href ?? "#next"} className="hidden flex-col items-center gap-2 text-white/70 hover:text-white sm:flex" aria-label="Scroll down">
          <span className="relative h-9 w-[22px] rounded-full border border-white/60">
            <span className="absolute left-1/2 top-2 h-2 w-[2px] -translate-x-1/2 rounded bg-white animate-[heroWheel_1.8s_ease-in-out_infinite]" />
          </span>
        </a>
        <span className="w-[120px]" />
      </div>
    </section>
  );
}
