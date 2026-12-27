"use client";
/* eslint-disable @next/next/no-img-element -- pre-sized webp renders with srcSet */

import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/utils/cn";

export type TourView = { key: string; title: string; caption: string; src: string; srcSet?: string; x: number; y: number; dir: number; level?: "ground" | "lower" };
type Fact = { value: string; label: string };

/**
 * "Choose view on plan" — a full-screen interior render; a glass card holds the home's facts and its plan
 * with a camera dot in each room (the cone shows where the camera looks). Click a dot to walk to that room.
 */
export function InteriorTour({ name, kicker, facts, views }: { name: string; kicker: string; facts: Fact[]; views: TourView[] }) {
  const [i, setI] = useState(0);
  const v = views[i];
  const go = (d: number) => setI((k) => (k + d + views.length) % views.length);
  const ground = views.filter((x) => x.level !== "lower");
  const lower = views.filter((x) => x.level === "lower");
  const Dot = ({ t }: { t: TourView }) => {
    const k = views.indexOf(t);
    const on = k === i;
    return (
      <g transform={`translate(${t.x} ${t.y})`} className="cursor-pointer" onClick={() => setI(k)} role="button" aria-label={t.title} data-tour-dot={t.key}>
        <path d="M0 0 L46 -17 A48 48 0 0 1 46 17 Z" transform={`rotate(${t.dir})`} fill={on ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0)"} className="transition-all" />
        <circle r={on ? 8 : 6} fill={on ? "#fff" : "#141412"} stroke="#fff" strokeWidth="2" />
        {on && <circle r="14" fill="none" stroke="#fff" strokeWidth="1" opacity="0.6" className="animate-ping" style={{ transformOrigin: "center" }} />}
      </g>
    );
  };
  return (
    <section id="interior" className="relative h-[100svh] min-h-[640px] overflow-hidden bg-black text-white" data-interior-tour>
      {views.map((t, k) => (
        <img key={t.key} src={t.src} srcSet={t.srcSet} sizes="100vw" alt={k === i ? `${name} — ${t.title}` : ""} loading="lazy" className={cn("absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-[1200ms] ease-out", k === i ? "scale-100 opacity-100" : "scale-105 opacity-0")} />
      ))}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(5,7,8,0.75)_0%,rgba(5,7,8,0.2)_40%,rgba(5,7,8,0)_60%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(5,7,8,0.6)_0%,rgba(5,7,8,0)_30%)]" />

      <div className="relative z-10 mx-auto flex h-full max-w-[1680px] items-center px-5 pt-16 sm:px-10">
        <div className="w-full max-w-[400px] rounded-2xl bg-black/35 p-6 ring-1 ring-white/10 backdrop-blur-xl">
          <p className="text-[10px] font-medium uppercase tracking-[0.34em] text-white/55">{kicker}</p>
          <h2 className="mt-2 font-display text-[28px] font-extralight uppercase leading-tight tracking-[0.06em]">{name}</h2>
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-white/10 py-4">
            {facts.map((f) => (
              <div key={f.label} className="flex items-baseline gap-2">
                <dd className="font-display text-[20px] font-light">{f.value}</dd>
                <dt className="text-[10px] uppercase tracking-[0.2em] text-white/55">{f.label}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-5 text-[10px] font-medium uppercase tracking-[0.34em] text-white/55">Choose view on plan</p>
          <svg viewBox="0 0 360 250" className="mt-3 w-full rounded-lg bg-[#f6f4ef]" data-tour-plan>
            <defs>
              <pattern id="tw" width="26" height="6" patternUnits="userSpaceOnUse">
                <rect width="26" height="6" fill="#dcc29e" />
                <path d="M0 5.6H26M13 0V6" stroke="#bf9f74" strokeWidth="0.5" />
              </pattern>
              <pattern id="tg" width="8" height="8" patternUnits="userSpaceOnUse">
                <rect width="8" height="8" fill="#9db27f" />
                <circle cx="2" cy="3" r="0.7" fill="#86a06a" />
              </pattern>
            </defs>
            {/* garden + pool courtyard */}
            <rect x="0" y="0" width="360" height="40" fill="url(#tg)" />
            <rect x="12" y="40" width="336" height="168" fill="url(#tw)" />
            <rect x="128" y="86" width="104" height="62" fill="#7fc6e0" />
            <rect x="128" y="86" width="104" height="62" fill="none" stroke="#5aa3bd" strokeWidth="2" />
            <g stroke="#1d1d1b" strokeWidth="5" fill="none">
              <rect x="12" y="40" width="336" height="168" />
              <path d="M128 40V70M232 40V70M128 160V208M232 160V208M12 124H90M270 124H348" />
            </g>
            <g fontFamily="sans-serif" fontSize="8.5" fill="#2b2620" letterSpacing="1" textAnchor="middle">
              <text x="70" y="62">LIVING</text>
              <text x="290" y="62">LOUNGE</text>
              <text x="70" y="196">DINING</text>
              <text x="290" y="196">KITCHEN</text>
              <text x="180" y="200">FOYER</text>
              <text x="180" y="120" fill="#1f5567">POOL</text>
              <text x="180" y="24" fill="#2e4520">GARDEN</text>
            </g>
            <rect x="160" y="208" width="40" height="18" fill="#cdbfa8" />
            {ground.map((t) => (
              <Dot key={t.key} t={t} />
            ))}
            {lower.length > 0 && (
              <g>
                <rect x="280" y="214" width="76" height="32" rx="4" fill="#141412" />
                <text x="290" y="234" fontSize="8" fill="#fff" fontFamily="sans-serif" letterSpacing="1">
                  LOWER LEVEL
                </text>
                {lower.map((t) => (
                  <Dot key={t.key} t={t} />
                ))}
              </g>
            )}
          </svg>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-[13px] text-white/75">
              <span className="font-display text-[15px] font-light text-white">{v.title}</span> — {v.caption}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => go(-1)} aria-label="Previous room" className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-white/30 hover:bg-white hover:text-black">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => go(1)} aria-label="Next room" className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-white/30 hover:bg-white hover:text-black">
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
      <p className="absolute bottom-7 right-5 z-10 font-display text-[clamp(40px,6vw,88px)] font-extralight leading-none text-white/85 sm:right-10" aria-hidden>
        {String(i + 1).padStart(2, "0")}
        <span className="text-white/35">/{String(views.length).padStart(2, "0")}</span>
      </p>
    </section>
  );
}
