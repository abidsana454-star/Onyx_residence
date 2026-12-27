"use client";

import { useEffect, useMemo, useState } from "react";
import { BedDouble, Bath, Car, ExternalLink, X } from "lucide-react";
import { useAppStore } from "@/store/AppStore";
import { magnoliaType } from "@/data/magnolia";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatArea } from "@/lib/format";
import { cn } from "@/utils/cn";

type Geo = { sitePlan: { src: string; small: string; w: number; h: number }; units: { number: number; poly: [number, number][]; label: [number, number] }[] };

const FILL = { available: "var(--color-available)", reserved: "var(--color-reserved)", sold: "var(--color-sold)" } as const;

/**
 * Masterplan for Magnolia Trace: the real site plan with all 65 homes drawn on it (coloured by status).
 * Hover → home number + plan; click → the home's card with the builder's floor plan. Selecting a home in the
 * Units list highlights it here too.
 */
export default function MagnoliaMasterplan() {
  const { units, selectedId, setSelectedId } = useAppStore();
  const [geo, setGeo] = useState<Geo | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [big, setBig] = useState(false);

  useEffect(() => {
    fetch("/projects/magnolia/project.json")
      .then((r) => r.json())
      .then(setGeo)
      .catch(() => setGeo(null));
  }, []);

  const byNumber = useMemo(() => new Map(units.map((u) => [Number(u.code.split(".").pop()), u])), [units]);
  const sel = selectedId ? units.find((u) => u.id === selectedId) ?? null : null;
  const selNo = sel ? Number(sel.code.split(".").pop()) : null;
  const t = sel ? magnoliaType(sel) : null;
  const hu = hover ? byNumber.get(hover) : null;

  if (!geo) return <div className="flex h-full items-center justify-center text-[12px] uppercase tracking-[0.25em] text-ink-400">Loading site plan…</div>;
  const { w, h } = geo.sitePlan;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-auto bg-[#eef1f2] p-4 pt-16 lg:pl-[420px]" data-magnolia-masterplan>
      <div className="relative w-full max-w-[1500px] min-w-[760px] overflow-hidden rounded-2xl bg-white shadow-lift">
        {/* eslint-disable-next-line @next/next/no-img-element -- site plan drawing */}
        <img src={geo.sitePlan.src} alt="Magnolia Trace site plan" className="block w-full select-none" draggable={false} />
        <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full" onMouseLeave={() => setHover(null)}>
          {geo.units.map((g) => {
            const u = byNumber.get(g.number);
            if (!u) return null;
            const on = selNo === g.number;
            return (
              <g
                key={g.number}
                role="button"
                tabIndex={0}
                aria-label={`Home ${g.number}, ${u.type === "A" ? "Plan A" : "Plan B"}, ${u.status}`}
                onMouseEnter={() => setHover(g.number)}
                onClick={() => setSelectedId(on ? null : u.id)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSelectedId(u.id))}
                className="cursor-pointer outline-none"
                data-home={g.number}
              >
                <polygon
                  points={g.poly.join(" ")}
                  fill={on ? "#114046" : FILL[u.status]}
                  fillOpacity={on ? 0.92 : hover === g.number ? 0.75 : 0.42}
                  stroke={on || hover === g.number ? "#114046" : "transparent"}
                  strokeWidth={3}
                />
                {(on || hover === g.number) && (
                  <text x={g.label[0]} y={g.label[1]} textAnchor="middle" dominantBaseline="central" fontSize={22} fontWeight={700} fill="#fff">
                    {g.number}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hu && hover !== selNo && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+14px)] whitespace-nowrap rounded-lg bg-[#10181a] px-3 py-2 text-[12px] text-white shadow-lg"
            style={{ left: `${(geo.units[hover! - 1].label[0] / w) * 100}%`, top: `${(geo.units[hover! - 1].label[1] / h) * 100}%` }}
          >
            <b>Home {hover}</b> · {hu.type === "A" ? "Plan A · 3 bed" : "Plan B · 2 bed"} · {formatArea(hu.area)}
          </div>
        )}
      </div>

      {/* legend */}
      <div className="glass absolute bottom-4 right-4 z-20 flex items-center gap-4 rounded-full px-4 py-2 text-[12px] text-ink-700 shadow-soft">
        {(["available", "reserved", "sold"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5 capitalize">
            <i className="h-2.5 w-2.5 rounded-full" style={{ background: FILL[s] }} /> {s}
          </span>
        ))}
      </div>

      {/* selected home */}
      {sel && t && (
        <aside className="absolute right-4 top-16 z-30 w-[340px] max-w-[calc(100%-2rem)] rounded-panel bg-surface/97 p-4 shadow-lift ring-1 ring-line backdrop-blur" data-home-card={selNo}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-ink-400">Magnolia Trace · Terrace {sel.building}</p>
              <h2 className="font-serif text-[32px] leading-none text-ink-900">Home {selNo}</h2>
            </div>
            <button onClick={() => setSelectedId(null)} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-ink-50">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-full bg-accent-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">{t.name}</span>
            <StatusBadge status={sel.status} />
            <span className="ml-auto text-[13px] font-semibold text-ink-900">{sel.price ? sel.price.toLocaleString() : "Price on request"}</span>
          </div>
          <button type="button" onClick={() => setBig(true)} className="mt-3 block w-full overflow-hidden rounded-xl border border-line bg-white p-2" aria-label="Enlarge floor plan">
            {/* eslint-disable-next-line @next/next/no-img-element -- plan drawing */}
            <img src={t.plan} alt={`${t.name} floor plan`} className="mx-auto h-56 w-auto object-contain" />
          </button>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              [<BedDouble key="b" className="mx-auto h-4 w-4" />, t.bedrooms, "Bed"],
              [<Bath key="t" className="mx-auto h-4 w-4" />, t.bathrooms, "Bath"],
              [<Car key="c" className="mx-auto h-4 w-4" />, 1, "Garage"],
            ].map(([icon, v, l], i) => (
              <div key={i} className="rounded-xl bg-ink-50 py-2 text-ink-900">
                <span className="text-accent-300">{icon}</span>
                <p className="mt-1 text-[18px] font-semibold leading-none">{v as number}</p>
                <p className="text-[10px] uppercase tracking-[0.12em] text-ink-500">{l as string}</p>
              </div>
            ))}
          </div>
          <dl className="mt-3 space-y-1 text-[13px]">
            <div className="flex justify-between"><dt className="text-ink-500">Living area</dt><dd className="text-ink-900">{t.livingSqft.toLocaleString()} sq ft</dd></div>
            <div className="flex justify-between"><dt className="text-ink-500">Porches</dt><dd className="text-ink-900">{t.porchSqft} sq ft</dd></div>
            <div className="flex justify-between"><dt className="text-ink-500">Garage</dt><dd className="text-ink-900">{t.garageSqft} sq ft</dd></div>
            <div className="flex justify-between font-semibold"><dt className="text-ink-700">Total under roof</dt><dd className="text-ink-900">{t.totalSqft.toLocaleString()} sq ft</dd></div>
          </dl>
          <a href={`/magnolia-trace?home=${selNo}`} target="_blank" rel="noreferrer" className="mt-4 flex items-center justify-center gap-1.5 rounded-full bg-accent-600 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-accent-700">
            Client page <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </aside>
      )}

      {big && t && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4" onClick={() => setBig(false)} role="dialog" aria-modal="true">
          <div className="relative max-h-full overflow-auto rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element -- plan drawing */}
            <img src={t.plan} alt={`${t.name} floor plan`} className="max-h-[86vh] w-auto" />
            <button onClick={() => setBig(false)} aria-label="Close" className={cn("absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#10181a] shadow")}>
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

