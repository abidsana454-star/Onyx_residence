"use client";
/* eslint-disable @next/next/no-img-element -- pre-sized webp renders with srcSet */

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Box, Check } from "lucide-react";
import type { Unit } from "@/data/units";
import { formatPrice } from "@/lib/format";
import { UnitPlanSvg } from "./UnitPlanSvg";
import { cn } from "@/utils/cn";

const ROOMS = [1, 2, 3, 4] as const;
const STATUS: Record<Unit["status"], string> = { available: "Available", reserved: "Reserved", sold: "Sold" };

/**
 * "Filter apartments" — a glass panel over a full-screen render: rooms, area, floor and availability filters,
 * a live list (the chosen row turns white), and the chosen apartment's plan card with links to the 3D map.
 */
export function ApartmentFinder({ units, image, showPrices }: { units: Unit[]; image: { src: string; srcSet?: string; pos?: string }; showPrices: boolean }) {
  const areas = units.map((u) => u.area);
  const minA = Math.floor(Math.min(...areas, 0)), maxA = Math.ceil(Math.max(...areas, 1));
  const floors = units.map((u) => u.floor);
  const maxF = Math.max(...floors, 1);
  const [rooms, setRooms] = useState<number[]>([]);
  const [area, setArea] = useState<[number, number]>([minA, maxA]);
  const [floor, setFloor] = useState<[number, number]>([0, maxF]);
  const [onlyFree, setOnlyFree] = useState(true);
  const list = useMemo(
    () =>
      units
        .filter((u) => (!rooms.length || rooms.some((r) => (r === 4 ? u.rooms >= 4 : u.rooms === r))) && u.area >= area[0] && u.area <= area[1] && u.floor >= floor[0] && u.floor <= floor[1] && (!onlyFree || u.status === "available"))
        .sort((a, b) => (a.price ?? 9e15) - (b.price ?? 9e15) || a.area - b.area),
    [units, rooms, area, floor, onlyFree]
  );
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = list.find((u) => u.id === pickedId) ?? list[0] ?? null;
  const chip = (on: boolean) => cn("h-9 min-w-9 rounded-full px-3 text-[12px] font-medium ring-1 transition", on ? "bg-white text-[#070a0b] ring-white" : "text-white/80 ring-white/25 hover:ring-white/60");

  return (
    <section id="apartments" className="relative min-h-[100svh] overflow-hidden bg-[#070a0b] text-white" data-apartment-finder>
      <img src={image.src} srcSet={image.srcSet} sizes="100vw" alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-90" style={{ objectPosition: image.pos ?? "50% 50%" }} />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(7,10,11,0.92)_0%,rgba(7,10,11,0.6)_42%,rgba(7,10,11,0.15)_75%)]" />
      <div className="relative mx-auto grid min-h-[100svh] max-w-[1680px] gap-6 px-5 pb-10 pt-24 sm:px-10 lg:grid-cols-[minmax(360px,440px)_1fr] lg:pt-28">
        {/* filters + list */}
        <div className="flex max-h-[calc(100svh-8rem)] flex-col rounded-2xl bg-black/35 p-6 ring-1 ring-white/10 backdrop-blur-xl">
          <h2 className="font-display text-[26px] font-extralight uppercase tracking-[0.08em]">Filter apartments</h2>
          <div className="mt-5 space-y-4 text-[11px] uppercase tracking-[0.2em] text-white/55">
            <div>
              <p>Rooms</p>
              <div className="mt-2 flex gap-2">
                {ROOMS.map((r) => (
                  <button key={r} type="button" className={chip(rooms.includes(r))} onClick={() => setRooms((v) => (v.includes(r) ? v.filter((x) => x !== r) : [...v, r]))} aria-pressed={rooms.includes(r)}>
                    {r === 4 ? "4+" : r}
                  </button>
                ))}
              </div>
            </div>
            <Range label="Area" unit="m²" min={minA} max={maxA} value={area} onChange={setArea} />
            <Range label="Floor" min={0} max={maxF} value={floor} onChange={setFloor} />
            <label className="flex cursor-pointer items-center gap-2 normal-case tracking-normal text-white/80">
              <span className={cn("grid h-5 w-5 place-items-center rounded ring-1", onlyFree ? "bg-white text-[#070a0b] ring-white" : "ring-white/40")}>{onlyFree && <Check className="h-3.5 w-3.5" />}</span>
              <input type="checkbox" className="sr-only" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
              <span className="text-[13px]">Only available homes</span>
            </label>
          </div>
          <p className="mt-5 border-t border-white/10 pt-4 text-[11px] uppercase tracking-[0.24em] text-white/55" data-finder-count>
            {list.length} apartments found
          </p>
          <ul className="mt-2 min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-width:thin]" data-finder-list>
            {list.slice(0, 80).map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => setPickedId(u.id)} className={cn("grid w-full grid-cols-[64px_1fr_auto] items-center gap-3 rounded-lg px-3 py-2.5 text-left transition", picked?.id === u.id ? "bg-white text-[#070a0b]" : "text-white/85 hover:bg-white/10")}>
                  <span className="font-display text-[17px] font-light">
                    {Math.round(u.area)} m²
                  </span>
                  <span className={cn("text-[12px]", picked?.id === u.id ? "text-[#070a0b]/70" : "text-white/55")}>
                    {u.rooms} room{u.rooms === 1 ? "" : "s"} · Floor {u.floor} · {u.building}
                  </span>
                  <span className="text-[13px] font-medium">{showPrices && u.price ? formatPrice(u.price) : STATUS[u.status]}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="px-3 py-6 text-[13px] text-white/60">No apartment matches — widen the area or floor.</li>}
          </ul>
        </div>

        {/* the chosen apartment */}
        {picked && (
          <div className="flex items-end justify-end lg:items-center">
            <div className="w-full max-w-[520px] rounded-2xl bg-[#f6f4ef] p-5 text-[#141412] shadow-[0_30px_80px_rgba(0,0,0,0.45)]" data-finder-card>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[#141412]/50">Apartment plan</p>
                  <p className="mt-1 font-display text-[24px] font-light uppercase tracking-[0.06em]">Apartment {picked.code}</p>
                </div>
                <span className={cn("rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em]", picked.status === "available" ? "bg-[#2e7d4f] text-white" : picked.status === "reserved" ? "bg-[#c08a2c] text-white" : "bg-[#9b3b3b] text-white")}>{STATUS[picked.status]}</span>
              </div>
              <UnitPlanSvg rooms={picked.rooms} area={picked.area} terrace={picked.terrace} className="mt-4 w-full rounded-lg" />
              <dl className="mt-4 grid grid-cols-4 gap-3 border-t border-[#141412]/10 pt-4">
                {[
                  [`${Math.round(picked.area)} m²`, "Area"],
                  [String(picked.rooms), "Rooms"],
                  [String(picked.floor), "Floor"],
                  [picked.terrace ? `${picked.terrace} m²` : picked.orientation, picked.terrace ? "Terrace" : "Facing"],
                ].map(([v, k]) => (
                  <div key={k}>
                    <dd className="font-display text-[19px] font-light">{v}</dd>
                    <dt className="text-[10px] uppercase tracking-[0.2em] text-[#141412]/50">{k}</dt>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <p className="font-display text-[22px] font-light">{showPrices && picked.price ? formatPrice(picked.price) : "Price on request"}</p>
                <div className="flex gap-2">
                  <Link prefetch={false} href="/login?next=/masterplan" className="inline-flex items-center gap-2 rounded-full border border-[#141412]/25 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] hover:border-[#141412]">
                    <Box className="h-3.5 w-3.5" /> 3D view · login
                  </Link>
                  <a href={`#contact`} data-unit={picked.code} className="inline-flex items-center gap-2 rounded-full bg-[#141412] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white hover:bg-black">
                    Enquire <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
              <p className="mt-3 text-[11px] text-[#141412]/45">Plan drawn from the apartment&apos;s size and rooms — the architect&apos;s plan is shared on request.</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Range({ label, unit, min, max, value, onChange }: { label: string; unit?: string; min: number; max: number; value: [number, number]; onChange: (v: [number, number]) => void }) {
  return (
    <div>
      <p className="flex justify-between">
        <span>{label}</span>
        <span className="normal-case tracking-normal text-white/80">
          {value[0]}–{value[1]}
          {unit ? ` ${unit}` : ""}
        </span>
      </p>
      <div className="relative mt-2 h-5">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/25" />
        <div className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-white" style={{ left: `${((value[0] - min) / (max - min || 1)) * 100}%`, right: `${100 - ((value[1] - min) / (max - min || 1)) * 100}%` }} />
        {[0, 1].map((k) => (
          <input
            key={k}
            type="range"
            min={min}
            max={max}
            value={value[k]}
            aria-label={`${label} ${k ? "max" : "min"}`}
            onChange={(e) => {
              const v = Number(e.target.value);
              onChange(k ? [value[0], Math.max(v, value[0])] : [Math.min(v, value[1]), value[1]]);
            }}
            className="pointer-events-none absolute inset-0 w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
          />
        ))}
      </div>
    </div>
  );
}
