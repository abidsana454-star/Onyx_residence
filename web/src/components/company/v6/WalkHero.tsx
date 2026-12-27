"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

type Chapter = { at: number; label: string };

/**
 * Hero v6: full-screen walk-through film (Blender camera walking from the street, through the lobby, into a Floor 29
 * apartment). Chapter labels follow the film; a thin bar shows progress. Reduced motion: the poster only.
 */
export function WalkHero({
  kicker,
  headline,
  subtitle,
  cta,
  secondaryCta,
  video,
  poster,
  chapters,
}: {
  kicker: string;
  headline: string[];
  subtitle: string;
  cta: string;
  secondaryCta: string;
  video: string;
  poster: string;
  chapters: Chapter[];
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [shown, setShown] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(1);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setShown(true), 60);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setStill(true);
    return () => clearTimeout(id);
  }, []);
  const chapter = [...chapters].reverse().find((c) => t >= c.at) ?? chapters[0];
  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
    track("cta_clicked", { cta: "hero_film", label: v.paused ? "pause" : "play" });
  };
  return (
    <section id="home" className="relative h-[100svh] min-h-[640px] overflow-hidden bg-[#0e3035] text-white" data-walk-hero>
      {still ? (
        <img src={poster} alt="Walking into Onyx Tower — photoreal film still" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <video
          ref={ref}
          className="absolute inset-0 h-full w-full object-cover"
          src={video}
          poster={poster}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 1)}
          aria-label="Film: walking from the street into an apartment of Onyx Tower"
          data-walk-video
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(14,48,53,0.55)_0%,rgba(14,48,53,0)_28%,rgba(14,48,53,0)_55%,rgba(14,48,53,0.88)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_0%_80%,rgba(14,48,53,0.7),transparent_60%)]" />

      <div className="relative z-10 mx-auto flex h-full max-w-[1600px] flex-col justify-end px-5 pb-24 sm:px-10 sm:pb-28">
        <p
          className={cn(
            "text-[12px] font-medium tracking-[0.04em] text-white/80 transition-all duration-700",
            shown ? "opacity-100" : "translate-y-3 opacity-0"
          )}
        >
          {kicker}
        </p>
        <h1 className="mt-4 max-w-[15ch] text-[clamp(44px,7.6vw,116px)] font-semibold leading-[0.95] tracking-[-0.035em]">
          {headline.map((line, k) => (
            <span key={line} className="block overflow-hidden pb-[0.06em]">
              <span
                className={cn(
                  "block transition-transform duration-[1100ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                  shown ? "translate-y-0" : "translate-y-full"
                )}
                style={{ transitionDelay: `${150 + k * 130}ms` }}
              >
                {line}
              </span>
            </span>
          ))}
        </h1>
        <p
          className={cn(
            "mt-6 max-w-[560px] text-[16px] leading-relaxed text-white/85 transition-all delay-500 duration-1000 sm:text-[18px]",
            shown ? "opacity-100" : "translate-y-4 opacity-0"
          )}
        >
          {subtitle}
        </p>
        <div
          className={cn(
            "mt-9 flex flex-wrap items-center gap-3 transition-all delay-700 duration-1000",
            shown ? "opacity-100" : "translate-y-4 opacity-0"
          )}
        >
          <a
            href="#pricing"
            onClick={() => track("cta_clicked", { cta: "hero", label: cta })}
            className="group inline-flex items-center gap-3 rounded-full bg-white px-7 py-4 text-[14px] font-medium text-[#114046] transition hover:bg-[#bac3c8]"
          >
            {cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </a>
          <a
            href="#work"
            onClick={() => track("cta_clicked", { cta: "hero_2", label: secondaryCta })}
            className="inline-flex items-center gap-3 rounded-full border border-white/45 px-7 py-4 text-[14px] font-medium text-white backdrop-blur-sm transition hover:bg-white/10"
          >
            {secondaryCta}
          </a>
        </div>
      </div>

      {!still && (
        <div className="absolute inset-x-5 bottom-7 z-10 flex items-center gap-4 sm:inset-x-10">
          <button
            onClick={toggle}
            aria-label={paused ? "Play film" : "Pause film"}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/40 text-white transition hover:bg-white hover:text-[#114046]"
            data-walk-toggle
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <div className="flex flex-1 items-center gap-2">
            {chapters.map((c, k) => {
              const end = chapters[k + 1]?.at ?? dur;
              const p = Math.max(0, Math.min(1, (t - c.at) / Math.max(0.1, end - c.at)));
              return (
                <button
                  key={c.label}
                  onClick={() => {
                    if (ref.current) ref.current.currentTime = c.at + 0.05;
                  }}
                  className="group flex-1 text-left"
                  data-walk-chapter={k}
                >
                  <span className="block h-[2px] overflow-hidden rounded-full bg-white/25">
                    <span className="block h-full origin-left bg-white" style={{ transform: `scaleX(${p})` }} />
                  </span>
                  <span
                    className={cn(
                      "mt-2 hidden text-[11px] font-medium transition-colors sm:block",
                      chapter.label === c.label ? "text-white" : "text-white/50 group-hover:text-white/80"
                    )}
                  >
                    {c.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
