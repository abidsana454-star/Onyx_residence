"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowRight, Moon, Sun } from "lucide-react";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

/**
 * Hero v4: full-screen photoreal render of Onyx Tower (Blender Cycles) with a Day / Evening switch.
 * The picture drifts in slowly (off under reduced motion). Evening starts on its own after a few seconds once,
 * so visitors see the tower light up; after that the buttons decide.
 */
export function TowerHero({
  kicker,
  headline,
  subtitle,
  cta,
  secondaryCta,
  day,
  dusk,
}: {
  kicker: string;
  headline: string[];
  subtitle: string;
  cta: string;
  secondaryCta: string;
  day: string;
  dusk: string;
}) {
  const [shown, setShown] = useState(false);
  const [evening, setEvening] = useState(false);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), 60);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (touched || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setEvening(true), 6500);
    return () => clearTimeout(t);
  }, [touched]);
  const pick = (v: boolean) => {
    setTouched(true);
    setEvening(v);
    track("cta_clicked", { cta: "hero_light", label: v ? "evening" : "day" });
  };
  return (
    <section id="home" className="relative h-[100svh] min-h-[640px] overflow-hidden bg-black text-white" data-company-hero data-tower-hero>
      <div className={cn("absolute inset-0 hero-drift", shown && "is-on")}>
        <img src={day} alt="Onyx Tower by day — photoreal render" className="absolute inset-0 h-full w-full object-cover object-[72%_40%] md:object-[50%_40%]" fetchPriority="high" />
        <img
          src={dusk}
          alt="Onyx Tower in the evening with its lights on"
          className={cn("absolute inset-0 h-full w-full object-cover object-[72%_40%] md:object-[50%_40%] transition-opacity duration-[2200ms] ease-in-out", evening ? "opacity-100" : "opacity-0")}
          loading="eager"
          data-hero-dusk={evening ? "on" : "off"}
        />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.35)_0%,rgba(0,0,0,0)_25%,rgba(0,0,0,0)_62%,rgba(6,7,8,0.95)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_10%_75%,rgba(0,0,0,0.5),transparent_50%)]" />

      <div className="relative z-10 mx-auto flex h-full max-w-[1600px] flex-col justify-end px-5 pb-28 sm:px-10 sm:pb-32">
        <p className={cn("text-[12px] font-medium tracking-[0.04em] text-white/75 transition-all duration-700", shown ? "opacity-100" : "translate-y-3 opacity-0")}>{kicker}</p>
        <h1 className="mt-4 max-w-[14ch] text-[clamp(44px,8vw,120px)] font-semibold leading-[0.95] tracking-[-0.035em]">
          {headline.map((line, k) => (
            <span key={line} className={cn("block transition-all duration-1000 ease-out", shown ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0")} style={{ transitionDelay: `${150 + k * 140}ms` }}>
              {line}
            </span>
          ))}
        </h1>
        <p className={cn("mt-6 max-w-[540px] text-[16px] leading-relaxed text-white/80 transition-all delay-500 duration-1000 sm:text-[18px]", shown ? "opacity-100" : "translate-y-4 opacity-0")}>{subtitle}</p>
        <div className={cn("mt-9 flex flex-wrap items-center gap-3 transition-all delay-700 duration-1000", shown ? "opacity-100" : "translate-y-4 opacity-0")}>
          <a href="#inside" onClick={() => track("cta_clicked", { cta: "hero", label: cta })} className="group inline-flex items-center gap-3 rounded-full bg-white px-7 py-4 text-[14px] font-medium text-black transition hover:bg-white/85">
            {cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </a>
          <a href="#explore" onClick={() => track("cta_clicked", { cta: "hero_2", label: secondaryCta })} className="inline-flex items-center gap-3 rounded-full border border-white/40 px-7 py-4 text-[14px] font-medium text-white backdrop-blur-sm transition hover:bg-white/10">
            {secondaryCta}
          </a>
        </div>
      </div>

      <div className="absolute bottom-8 right-5 z-10 flex items-center gap-1 rounded-full border border-white/20 bg-black/35 p-1 backdrop-blur-md sm:right-10" role="group" aria-label="Light">
        {[
          { v: false, label: "Day", Icon: Sun },
          { v: true, label: "Evening", Icon: Moon },
        ].map(({ v, label, Icon }) => (
          <button
            key={label}
            onClick={() => pick(v)}
            aria-pressed={evening === v}
            className={cn("inline-flex items-center gap-2 rounded-full px-4 py-2 text-[12px] font-medium transition", evening === v ? "bg-white text-black" : "text-white/75 hover:text-white")}
            data-hero-light={label.toLowerCase()}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>
      <a href="#stats" aria-label="Scroll down" className="absolute bottom-8 left-1/2 z-10 hidden h-11 w-11 -translate-x-1/2 place-items-center rounded-full border border-white/30 text-white/80 transition hover:border-white hover:text-white sm:grid">
        <ArrowDown className="h-4 w-4 animate-bounce" />
      </a>
    </section>
  );
}
