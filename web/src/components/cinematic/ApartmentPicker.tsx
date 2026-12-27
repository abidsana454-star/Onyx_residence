"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, Box, ChevronLeft, ChevronRight, X } from "lucide-react";
import type { Unit } from "@/data/units";
import { formatPrice } from "@/lib/format";
import { cn } from "@/utils/cn";

const slug = (code: string) => code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const STATUS: Record<Unit["status"], { label: string; dot: string }> = {
  available: { label: "Available", dot: "#5fd38a" },
  reserved: { label: "Reserved", dot: "#f2c14e" },
  sold: { label: "Sold", dot: "#e5675d" },
};

/**
 * "Filter apartments" over a full-screen render (client request, like interactive archviz sites):
 * rooms, area and status on a glass panel, the matching homes as a list, the picked one in a card with its numbers.
 * The picture behind turns with arrows (frames of the demo masterplan render).
 */
export function ApartmentPicker({ id = "apartments", units, frames, showPrices = true }: { id?: string; units: Unit[]; frames: string[]; showPrices?: boolean }) {
  const areas = useMemo(() => (units.length ? [Math.floor(Math.min(...units.map((u) => u.area))), Math.ceil(Math.max(...units.map((u) => u.area)))] : [0, 0]), [units]);
  const [rooms, setRooms] = useState<number[]>([]);
  const [minA, setMinA] = useState(areas[0]);
  const [maxA, setMaxA] = useState(areas[1]);
  const [onlyFree, setOnlyFree] = useState(true);
  const [pick, setPick] = useState<Unit | null>(null);
  const [frame, setFrame] = useState(0);
  const list = useMemo(
    () => units.filter((u) => (!rooms.length || rooms.includes(Math.min(u.rooms, 4))) && u.area >= minA && u.area <= maxA && (!onlyFree || u.status === "available")).sort((a, b) => a.area - b.area),
    [units, rooms, minA, maxA, onlyFree]
  );
  const toggle = (r: number) => setRooms((s) => (s.includes(r) ? s.filter((x) => x !== r) : [...s, r]));
  const turn = (d: number) => setFrame((f) => (f + d + frames.length) % frames.length);

  return (
    <section id={id} className="relative isolate min-h-[760px] overflow-hidden bg-[#05090a] text-white lg:h-[100svh]" data-apartment-picker>
      <div className="absolute inset-0 -z-10" aria-hidden>
        {frames.map((f, k) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={f} src={f} alt="" loading="lazy" className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-700", k === frame ? "opacity-100" : "opacity-0")} />
        ))}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,7,8,.85)_0%,rgba(3,7,8,.55)_30%,rgba(3,7,8,.05)_58%)]" />
      </div>

      <div className="mx-auto flex h-full max-w-[1500px] flex-col gap-6 px-6 py-24 sm:px-12 lg:flex-row lg:items-stretch lg:py-24">
        {/* filter + list */}
        <div className="flex w-full max-w-[400px] flex-col rounded-2xl border border-white/15 bg-black/35 p-5 backdrop-blur-md lg:max-h-full">
          <h2 className="font-display text-[26px] font-light uppercase tracking-[0.02em]">Filter apartments</h2>
          <div className="mt-4 grid gap-4 text-[11px] uppercase tracking-[0.18em] text-white/60">
            <div>
              <p>Rooms</p>
              <div className="mt-2 flex gap-2">
                {[1, 2, 3, 4].map((r) => (
                  <button key={r} type="button" onClick={() => toggle(r)} className={cn("grid h-8 w-8 place-items-center rounded-full border text-[12px] font-semibold", rooms.includes(r) ? "border-white bg-white text-[#05090a]" : "border-white/35 text-white hover:border-white")} aria-pressed={rooms.includes(r)} data-rooms={r}>
                    {r === 4 ? "4+" : r}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p>
                Area <span className="normal-case tracking-normal text-white/85">{minA}–{maxA} m²</span>
              </p>
              <div className="mt-2 flex items-center gap-3">
                <input type="range" min={areas[0]} max={areas[1]} value={minA} onChange={(e) => setMinA(Math.min(Number(e.target.value), maxA))} className="w-full accent-white" aria-label="Smallest area" />
                <input type="range" min={areas[0]} max={areas[1]} value={maxA} onChange={(e) => setMaxA(Math.max(Number(e.target.value), minA))} className="w-full accent-white" aria-label="Largest area" />
              </div>
            </div>
            <label className="flex items-center gap-2 normal-case tracking-normal text-[13px] text-white/85">
              <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} className="accent-white" />
              Only available homes
            </label>
          </div>
          <p className="mt-4 text-[11px] uppercase tracking-[0.18em] text-white/55" data-picker-count>
            {list.length} apartment{list.length === 1 ? "" : "s"} found
          </p>
          <ul className="mt-2 max-h-[340px] flex-1 space-y-1 overflow-y-auto pr-1 lg:max-h-none">
            {list.slice(0, 80).map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => setPick(u)}
                  className={cn("grid w-full grid-cols-[64px_1fr_auto] items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[12px] transition", pick?.id === u.id ? "bg-white text-[#05090a]" : "hover:bg-white/10")}
                  data-picker-unit={u.code}
                >
                  <span className="font-display text-[17px] font-light">{u.area} m²</span>
                  <span className={cn("leading-tight", pick?.id === u.id ? "text-[#05090a]/70" : "text-white/65")}>
                    Floor {u.floor} · Block {u.building}
                    <br />
                    {u.rooms} room{u.rooms === 1 ? "" : "s"}
                    {u.terrace ? ` · terrace ${u.terrace} m²` : ""}
                  </span>
                  <span className="text-right font-semibold">{showPrices && u.price ? formatPrice(u.price) : STATUS[u.status].label}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="px-3 py-6 text-[13px] text-white/60">No homes match — try fewer filters.</li>}
          </ul>
        </div>

        {/* the picked home */}
        <div className="relative flex flex-1 items-end justify-end">
          {frames.length > 1 && (
            <div className="absolute right-0 top-0 flex gap-2">
              <button type="button" onClick={() => turn(-1)} className="grid h-10 w-10 place-items-center rounded-full border border-white/40 bg-black/30 backdrop-blur hover:border-white" aria-label="Turn left"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => turn(1)} className="grid h-10 w-10 place-items-center rounded-full border border-white/40 bg-black/30 backdrop-blur hover:border-white" aria-label="Turn right"><ChevronRight className="h-4 w-4" /></button>
            </div>
          )}
          {pick ? (
            <div key={pick.id} className="w-full max-w-[380px] rounded-2xl border border-white/15 bg-black/50 p-5 backdrop-blur-md [animation:heroUp_.5s_ease-out_both]" data-picker-card>
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-white/60">Apartment</p>
                  <p className="font-display text-[30px] font-light leading-none">{pick.code}</p>
                </div>
                <button type="button" onClick={() => setPick(null)} className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Close"><X className="h-4 w-4" /></button>
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-[12px]">
                {[
                  ["Rooms", String(pick.rooms)],
                  ["Area", `${pick.area} m²`],
                  ["Terrace", pick.terrace ? `${pick.terrace} m²` : "—"],
                  ["Floor", String(pick.floor)],
                  ["Facing", pick.orientation],
                  ["Price", showPrices && pick.price ? formatPrice(pick.price) : "On request"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-white/55">{k}</dt>
                    <dd className="mt-0.5 text-[15px] font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 flex items-center gap-2 text-[12px] text-white/75">
                <span className="h-2 w-2 rounded-full" style={{ background: STATUS[pick.status].dot }} />
                {STATUS[pick.status].label}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <a href={`/units/${slug(pick.code)}`} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#05090a]">
                  Plan & details <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
                <a href="/masterplan" className="inline-flex items-center gap-1.5 rounded-full border border-white/40 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.18em] hover:border-white">
                  <Box className="h-3.5 w-3.5" /> See in 3D
                </a>
              </div>
            </div>
          ) : (
            <p className="max-w-[300px] rounded-2xl bg-black/40 p-4 text-right text-[13px] text-white/75 backdrop-blur">Pick a home in the list to see its numbers, plan and where it is.</p>
          )}
        </div>
      </div>
    </section>
  );
}
