"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Reveal, RevealTitle } from "../Reveal";
import { useInView } from "@/lib/useInView";
import { cn } from "@/utils/cn";

type Step = { at: number; title: string; text: string };

/**
 * Sketch → render: a film where a pencil drawing draws itself and turns into the photoreal render. It plays when it
 * scrolls into view; the three steps on the left light up with the film.
 */
export function SketchToRender({
  kicker,
  title,
  text,
  video,
  poster,
  steps,
}: {
  kicker: string;
  title: string[];
  text: string;
  video: string;
  poster: string;
  steps: Step[];
}) {
  const vref = useRef<HTMLVideoElement>(null);
  const [wrap, inView] = useInView<HTMLDivElement>(0.35);
  const [t, setT] = useState(0);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    const v = vref.current;
    if (!v || !inView) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      v.currentTime = v.duration || 9.5;
      return;
    }
    void v.play().catch(() => {});
  }, [inView]);
  const current = [...steps].reverse().find((s) => t >= s.at) ?? steps[0];
  const replay = () => {
    const v = vref.current;
    if (!v) return;
    v.currentTime = 0;
    setEnded(false);
    void v.play();
  };
  return (
    <section id="process" className="scroll-mt-20 bg-white px-5 py-24 sm:px-10 sm:py-32" data-v6-process>
      <div className="mx-auto grid max-w-[1600px] gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] lg:items-center lg:gap-16">
        <div>
          <Reveal>
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#114046]">{kicker}</p>
          </Reveal>
          <RevealTitle
            lines={title}
            className="mt-4 text-[clamp(36px,5vw,72px)] font-semibold leading-[1] tracking-[-0.03em] text-[#0e3035]"
          />
          <Reveal delay={150}>
            <p className="mt-6 max-w-[460px] text-[16px] leading-relaxed text-[#6b7280]">{text}</p>
          </Reveal>
          <ol className="mt-10 space-y-2">
            {steps.map((s, k) => {
              const on = current.title === s.title;
              return (
                <li
                  key={s.title}
                  className={cn(
                    "relative rounded-2xl border p-5 pl-16 transition-all duration-500",
                    on ? "border-[#114046]/25 bg-[#bac3c8]/20" : "border-transparent"
                  )}
                  data-process-step={k}
                  data-on={on ? "1" : "0"}
                >
                  <span
                    className={cn(
                      "absolute left-5 top-5 grid h-8 w-8 place-items-center rounded-full text-[13px] font-semibold transition-colors duration-500",
                      on ? "bg-[#114046] text-white" : "bg-[#f3f4f6] text-[#7d7d7d]"
                    )}
                  >
                    {k + 1}
                  </span>
                  <p className={cn("text-[16px] font-semibold transition-colors", on ? "text-[#0e3035]" : "text-[#374151]/70")}>
                    {s.title}
                  </p>
                  <p className="mt-1 text-[14px] leading-relaxed text-[#6b7280]">{s.text}</p>
                </li>
              );
            })}
          </ol>
        </div>
        <div ref={wrap} className={cn("reveal-up relative", inView && "is-in")}>
          <div className="relative aspect-[16/9] overflow-hidden rounded-[24px] bg-[#f9fafb] shadow-[0_40px_80px_-40px_rgba(14,48,53,0.45)] ring-1 ring-black/[0.06]">
            <video
              ref={vref}
              src={video}
              poster={poster}
              muted
              playsInline
              preload="metadata"
              className="absolute inset-0 h-full w-full object-cover"
              onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
              onEnded={() => setEnded(true)}
              aria-label="Film: a pencil sketch of Onyx Tower turns into the photoreal render"
              data-process-video
            />
            <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-[#114046] shadow-sm backdrop-blur">
              {current.title}
            </span>
            <button
              onClick={replay}
              className={cn(
                "absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full bg-[#114046] px-4 py-2.5 text-[12px] font-medium text-white shadow-lg transition-all duration-500 hover:bg-[#0e3035]",
                ended ? "opacity-100" : "pointer-events-none translate-y-2 opacity-0"
              )}
              data-process-replay
            >
              <RotateCcw className="h-3.5 w-3.5" /> Play again
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
