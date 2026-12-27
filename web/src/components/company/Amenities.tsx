"use client";

import { Baby, Car, ConciergeBell, Dumbbell, ShieldCheck, Waves, Wifi, Zap } from "lucide-react";
import { Reveal, RevealTitle } from "./Reveal";
import { cn } from "@/utils/cn";

const ICONS = { pool: Waves, gym: Dumbbell, kids: Baby, security: ShieldCheck, parking: Car, concierge: ConciergeBell, power: Zap, wifi: Wifi } as const;

export type Amenity = { name: string; text: string; image: string };

/**
 * Amenities: three photoreal renders (one tall, two stacked) that uncover on scroll, plus a row of everyday features.
 * Pictures from tools/photoreal/amenities.py, text in content/company.json → amenities.
 */
export function Amenities({ kicker, title, text, items, features }: { kicker: string; title: string[]; text: string; items: Amenity[]; features: { icon: string; label: string }[] }) {
  const [first, ...rest] = items;
  return (
    <section id="amenities" className="scroll-mt-20 border-t border-white/10 bg-[#060708] px-5 py-24 text-white sm:px-10 sm:py-32" data-amenities>
      <div className="mx-auto max-w-[1600px]">
        <div className="grid gap-6 md:grid-cols-[1fr_minmax(0,460px)] md:items-end">
          <div>
            <Reveal>
              <p className="text-[12px] font-medium tracking-[0.04em] text-white/55">{kicker}</p>
            </Reveal>
            <RevealTitle lines={title} className="mt-3 text-[clamp(34px,5vw,72px)] font-semibold leading-[1] tracking-[-0.03em]" />
          </div>
          <Reveal delay={200}>
            <p className="text-[16px] leading-relaxed text-white/65">{text}</p>
          </Reveal>
        </div>

        <div className="mt-14 grid gap-4 md:grid-cols-[1.35fr_1fr] md:gap-5">
          {first && <Card a={first} big />}
          <div className="grid gap-4 md:gap-5">
            {rest.map((a, k) => (
              <Card key={a.name} a={a} delay={(k + 1) * 180} />
            ))}
          </div>
        </div>

        <Reveal variant="stagger" className="mt-12 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-white/10 pt-10 sm:grid-cols-4">
          {features.map((f) => {
            const Icon = ICONS[f.icon as keyof typeof ICONS] ?? ShieldCheck;
            return (
              <div key={f.label} className="flex items-center gap-3 text-[14px] text-white/75" data-amenity-feature>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/15">
                  <Icon className="h-4 w-4 text-white/80" strokeWidth={1.6} />
                </span>
                {f.label}
              </div>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}

function Card({ a, big, delay = 0 }: { a: Amenity; big?: boolean; delay?: number }) {
  return (
    <Reveal variant="mask" delay={delay} className={cn("group relative overflow-hidden rounded-[22px] bg-white/5", big ? "aspect-[4/3] md:aspect-auto md:min-h-[560px]" : "aspect-[16/10]")}>
      <img src={a.image} alt={`${a.name} — photoreal render`} loading="lazy" className="absolute inset-0 h-full w-full object-cover" data-amenity-img />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_50%,rgba(0,0,0,0.72)_100%)]" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6 sm:p-7">
        <div>
          <h3 className={cn("font-semibold tracking-[-0.02em]", big ? "text-[26px] sm:text-[32px]" : "text-[22px]")}>{a.name}</h3>
          <p className="mt-1.5 max-w-[420px] text-[14px] leading-relaxed text-white/70 transition-all duration-500 md:translate-y-2 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100">{a.text}</p>
        </div>
      </div>
    </Reveal>
  );
}
