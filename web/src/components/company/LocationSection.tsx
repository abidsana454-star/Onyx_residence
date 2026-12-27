"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, GraduationCap, HeartPulse, Plane, ShoppingBag, Trees, Route, Landmark, Utensils } from "lucide-react";
import { Reveal, RevealTitle } from "./Reveal";
import { useInView } from "@/lib/useInView";
import { useCountUp } from "@/lib/useCountUp";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

const ICONS = { school: GraduationCap, hospital: HeartPulse, mall: ShoppingBag, park: Trees, airport: Plane, road: Route, mosque: Landmark, food: Utensils } as const;

export type Place = { name: string; type: string; minutes: number; km: number; bearing: number };

const C = 300; // map centre (viewBox 600 x 600)
const R = 250; // radius used for the farthest place

/** Deterministic little street pattern so the map looks the same on every visit. */
function streets() {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const lines: string[] = [];
  for (let i = 0; i < 16; i++) {
    const y = 20 + i * 37 + rnd() * 10;
    lines.push(`M -20 ${y} L 620 ${y + (rnd() - 0.5) * 60}`);
    const x = 20 + i * 37 + rnd() * 10;
    lines.push(`M ${x} -20 L ${x + (rnd() - 0.5) * 60} 620`);
  }
  return lines;
}

/**
 * Location: a calm drawn map with Onyx Tower in the middle (pulsing), rings for 5 / 10 / 15 minutes and a line to
 * every nearby place that draws itself on scroll. Hover or tap a place in the list to light up its route.
 * Places in content/company.json → location (bearing = compass direction in degrees, km = distance).
 */
export function LocationSection({ kicker, title, text, address, mapQuery, places }: { kicker: string; title: string[]; text: string; address: string; mapQuery: string; places: Place[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [ref, inView] = useInView<HTMLDivElement>(0.25);
  const maxKm = Math.max(...places.map((p) => p.km), 1);
  // log scale: near places spread out, the far ones (airport) still fit
  const rad = (km: number) => 70 + (Math.log1p(km) / Math.log1p(maxKm)) * (R - 70);
  const pts = useMemo(
    () =>
      places.map((p) => {
        const r = rad(p.km);
        const a = (p.bearing * Math.PI) / 180;
        return { x: C + Math.sin(a) * r, y: C - Math.cos(a) * r, len: r + 4 };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [places, maxKm],
  );
  const st = useMemo(streets, []);
  const ringFor = (min: number) => {
    const near = places.filter((p) => p.minutes <= min).map((p) => p.km);
    const km = near.length ? Math.max(...near) : (maxKm * min) / 30;
    return rad(km);
  };
  return (
    <section id="location" className="scroll-mt-20 border-t border-white/10 bg-[#060708] px-5 py-24 text-white sm:px-10 sm:py-32" data-location>
      <div className="mx-auto grid max-w-[1600px] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-20">
        <div>
          <Reveal>
            <p className="text-[12px] font-medium tracking-[0.04em] text-white/55">{kicker}</p>
          </Reveal>
          <RevealTitle lines={title} className="mt-3 text-[clamp(34px,5vw,72px)] font-semibold leading-[1] tracking-[-0.03em]" />
          <Reveal delay={150}>
            <p className="mt-6 max-w-[460px] text-[16px] leading-relaxed text-white/65">{text}</p>
          </Reveal>
          <Reveal variant="stagger" as="div" className="mt-10 divide-y divide-white/10 border-y border-white/10">
            {places.map((p, k) => (
              <PlaceRow key={p.name} p={p} on={inView} active={active === k} onEnter={() => setActive(k)} onLeave={() => setActive(null)} />
            ))}
          </Reveal>
          <Reveal delay={300}>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`}
              target="_blank"
              rel="noreferrer"
              onClick={() => track("cta_clicked", { cta: "open_map", label: mapQuery })}
              className="group mt-8 inline-flex items-center gap-2 text-[14px] font-medium text-white/85 hover:text-white"
            >
              {address} <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          </Reveal>
        </div>

        <div ref={ref} className={cn("reveal-up relative mx-auto aspect-square w-full max-w-[640px] overflow-hidden rounded-[28px] border border-white/10 bg-[#0d0f11]", inView && "is-in")} data-location-map>
          <svg viewBox="0 0 600 600" className="h-full w-full" role="img" aria-label="Map of nearby places">
            <defs>
              <radialGradient id="locFade" cx="50%" cy="50%" r="55%">
                <stop offset="60%" stopColor="#0d0f11" stopOpacity="0" />
                <stop offset="100%" stopColor="#0d0f11" stopOpacity="1" />
              </radialGradient>
            </defs>
            <path d="M -20 420 C 120 380, 200 470, 330 430 S 520 360, 640 400" stroke="#16242e" strokeWidth="26" fill="none" />
            <ellipse cx="160" cy="170" rx="70" ry="48" fill="#10201a" />
            <ellipse cx="470" cy="500" rx="60" ry="40" fill="#10201a" />
            {st.map((d, k) => (
              <path key={k} d={d} stroke="#1b1e22" strokeWidth={k % 5 === 0 ? 5 : 2} fill="none" />
            ))}
            <rect width="600" height="600" fill="url(#locFade)" />
            {[5, 10, 15].map((m, k) => (
              <g key={m} className={cn("transition-opacity duration-1000", inView ? "opacity-100" : "opacity-0")} style={{ transitionDelay: `${300 + k * 200}ms` }}>
                <circle cx={C} cy={C} r={ringFor(m)} fill="none" stroke="rgba(255,255,255,0.14)" strokeDasharray="3 6" />
                <text x={C + 6} y={C - ringFor(m) - 6} fill="rgba(255,255,255,0.4)" fontSize="12">
                  {m} min
                </text>
              </g>
            ))}
            {pts.map((pt, k) => (
              <line
                key={k}
                x1={C}
                y1={C}
                x2={pt.x}
                y2={pt.y}
                className="draw-line"
                style={{ ["--len" as string]: pt.len, transitionDelay: `${500 + k * 120}ms` } as React.CSSProperties}
                stroke={active === k ? "#fff" : "rgba(255,255,255,0.35)"}
                strokeWidth={active === k ? 2.5 : 1.2}
              />
            ))}
            {pts.map((pt, k) => {
              const Icon = ICONS[places[k].type as keyof typeof ICONS] ?? Landmark;
              return (
                <g
                  key={k}
                  transform={`translate(${pt.x} ${pt.y})`}
                  className={cn("cursor-pointer transition-opacity duration-500", inView ? "opacity-100" : "opacity-0")}
                  style={{ transitionDelay: `${1100 + k * 120}ms` }}
                  onMouseEnter={() => setActive(k)}
                  onMouseLeave={() => setActive(null)}
                  data-location-dot={k}
                >
                  <circle r={active === k ? 19 : 15} fill={active === k ? "#fff" : "#1d2024"} stroke="rgba(255,255,255,0.5)" style={{ transition: "r 0.25s" }} />
                  <Icon x={-8} y={-8} width={16} height={16} color={active === k ? "#000" : "#fff"} strokeWidth={1.7} />
                  {active === k && (
                    <text y={-28} textAnchor="middle" fill="#fff" fontSize="14" fontWeight="600">
                      {places[k].name} · {places[k].minutes} min
                    </text>
                  )}
                </g>
              );
            })}
            <circle cx={C} cy={C} r="14" fill="rgba(255,255,255,0.35)" className="pulse-ring" />
            <circle cx={C} cy={C} r="14" fill="rgba(255,255,255,0.35)" className="pulse-ring late" />
            <circle cx={C} cy={C} r="9" fill="#fff" />
            <text x={C} y={C + 32} textAnchor="middle" fill="#fff" fontSize="13" fontWeight="600">
              Onyx Tower
            </text>
          </svg>
        </div>
      </div>
    </section>
  );
}

function PlaceRow({ p, on, active, onEnter, onLeave }: { p: Place; on: boolean; active: boolean; onEnter: () => void; onLeave: () => void }) {
  const Icon = ICONS[p.type as keyof typeof ICONS] ?? Landmark;
  const min = useCountUp(String(on ? p.minutes : 0), 1200);
  return (
    <button onMouseEnter={onEnter} onMouseLeave={onLeave} onFocus={onEnter} onBlur={onLeave} onClick={onEnter} className={cn("flex w-full items-center gap-4 py-4 text-left transition", active ? "text-white" : "text-white/75 hover:text-white")} data-location-place>
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full border transition", active ? "border-white bg-white text-black" : "border-white/15")}>
        <Icon className="h-4 w-4" strokeWidth={1.6} />
      </span>
      <span className="flex-1 text-[15px]">{p.name}</span>
      <span className="text-[12px] text-white/40">{p.km} km</span>
      <span className="w-16 text-right text-[18px] font-semibold tabular-nums">
        {min}
        <span className="ml-1 text-[11px] font-normal text-white/45">min</span>
      </span>
    </button>
  );
}
