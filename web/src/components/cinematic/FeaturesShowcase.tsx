"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, Car, Dumbbell, Leaf, MoonStar, PenTool, Radio, ShieldCheck, Sparkles, Trees, Waves } from "lucide-react";
import { cn } from "@/utils/cn";

/** icon names (strings, so a server page can pass them) */
const ICONS = { building: Building2, car: Car, gym: Dumbbell, leaf: Leaf, moon: MoonStar, pen: PenTool, city: Radio, safe: ShieldCheck, sparkle: Sparkles, trees: Trees, water: Waves };
export type FeatureIcon = keyof typeof ICONS;
export type Feature = { title: string; text: string; img: string; pos?: string; icon?: FeatureIcon };

/**
 * "Features — we give more" (client request, like interactive archviz sites): the whole section is one picture,
 * a list on the left switches it. Moves on by itself until someone picks a feature.
 */
export function FeaturesShowcase({
  id = "features",
  eyebrow = "Features",
  title = "We give more",
  text,
  items,
  accent = "#9dd0d6",
  interval = 6500,
}: {
  id?: string;
  eyebrow?: string;
  title?: string;
  text?: string;
  items: Feature[];
  accent?: string;
  interval?: number;
}) {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!auto || !inView || items.length < 2) return;
    const t = setTimeout(() => setI((n) => (n + 1) % items.length), interval);
    return () => clearTimeout(t);
  }, [i, auto, inView, items.length, interval]);
  const cur = items[i];

  return (
    <section id={id} ref={ref} className="relative isolate min-h-[720px] overflow-hidden bg-[#05090a] text-white lg:h-[100svh]" data-features-showcase>
      <div className="absolute inset-0 -z-10" aria-hidden>
        {items.map((f, k) => (
          <div key={f.img + k} className={cn("absolute inset-0 transition-opacity duration-[1200ms]", k === i ? "opacity-100" : "opacity-0")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.img} alt="" loading="lazy" className={cn("h-full w-full object-cover", k === i && "animate-[heroDrift_12s_ease-out_forwards]")} style={{ objectPosition: f.pos ?? "50% 50%" }} />
          </div>
        ))}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,7,8,.82)_0%,rgba(3,7,8,.5)_32%,rgba(3,7,8,0)_60%)]" />
      </div>

      <div className="mx-auto grid h-full max-w-[1500px] gap-10 px-6 py-24 sm:px-12 lg:grid-cols-[360px_1fr] lg:py-28">
        <div className="flex flex-col">
          <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-white/65">{eyebrow}</p>
          <h2 className="mt-3 font-display text-[clamp(34px,4vw,56px)] font-light uppercase leading-none tracking-[-0.01em]">{title}</h2>
          {text && <p className="mt-5 max-w-[340px] text-[13.5px] leading-relaxed text-white/75">{text}</p>}
          <ul className="mt-8 space-y-2" role="tablist" aria-label={title}>
            {items.map((f, k) => {
              const Icon = f.icon ? ICONS[f.icon] : null;
              const on = k === i;
              return (
                <li key={f.title}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => {
                      setI(k);
                      setAuto(false);
                    }}
                    className={cn(
                      "group flex w-full items-center gap-3 border px-4 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.2em] backdrop-blur-sm transition",
                      on ? "border-white bg-white text-[#05090a]" : "border-white/25 bg-black/25 text-white/85 hover:border-white/60 hover:text-white"
                    )}
                    data-feature={f.title}
                  >
                    <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full", on ? "bg-[#05090a] text-white" : "bg-white/15")}>{Icon ? <Icon className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}</span>
                    {f.title}
                    {on && auto && inView && <span key={i} className="ml-auto h-[2px] w-10 overflow-hidden bg-black/15"><span className="block h-full animate-[heroBar_linear_forwards]" style={{ background: accent, animationDuration: `${interval}ms` }} /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        {/* what the picture shows */}
        <div className="flex items-end justify-end">
          <div key={i} className="max-w-[360px] rounded-2xl bg-black/45 p-5 backdrop-blur-md [animation:heroUp_.7s_ease-out_both]" data-feature-card>
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em]" style={{ color: accent }}>
              {String(i + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
            </p>
            <p className="mt-2 font-display text-[24px] font-light leading-tight">{cur.title}</p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-white/75">{cur.text}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
