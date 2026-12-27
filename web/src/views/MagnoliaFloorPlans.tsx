"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { useAppStore } from "@/store/AppStore";
import { MAGNOLIA_TYPES } from "@/data/magnolia";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn } from "@/utils/cn";

const homeNo = (code: string) => Number(code.split(".").pop());

/**
 * Floor plans for Magnolia Trace: pick a terrace (A–O) → its homes in a row (end homes Plan A, middle Plan B)
 * with the builder's real drawings; click a home for its plan full size.
 */
export default function MagnoliaFloorPlans() {
  const { units, selectedId, setSelectedId } = useAppStore();
  const terraces = useMemo(() => [...new Set(units.map((u) => u.building))].sort(), [units]);
  const sel = selectedId ? units.find((u) => u.id === selectedId) : null;
  const [terrace, setTerrace] = useState<string>(sel?.building ?? terraces[0] ?? "A");
  const [big, setBig] = useState<string | null>(null);
  const homes = units.filter((u) => u.building === terrace).sort((a, b) => homeNo(a.code) - homeNo(b.code));

  return (
    <div className="h-full overflow-y-auto px-4 pb-8 pt-6 lg:px-8" data-magnolia-floorplans>
      <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-ink-400">Magnolia Trace · floor plans</p>
      <h1 className="mt-1 font-serif text-[34px] leading-tight text-ink-900">Terrace {terrace}</h1>
      <p className="text-[13px] text-ink-500">
        {homes.length} homes · single storey · Plan A (3 bed) at the ends, Plan B (2 bed) between
      </p>

      <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Terrace">
        {terraces.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={t === terrace}
            onClick={() => setTerrace(t)}
            className={cn("h-9 w-9 rounded-lg text-[13px] font-semibold", t === terrace ? "bg-accent-600 text-white" : "bg-surface text-ink-600 ring-1 ring-line hover:text-ink-900")}
          >
            {t}
          </button>
        ))}
      </div>

      <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5" data-terrace-homes={homes.length}>
        {homes.map((u) => {
          const t = MAGNOLIA_TYPES[u.type === "A" ? "A" : "B"];
          const on = u.id === selectedId;
          return (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(u.id);
                  setBig(t.plan);
                }}
                className={cn("block w-full overflow-hidden rounded-panel bg-surface text-left ring-1 transition-colors", on ? "ring-2 ring-accent-500" : "ring-line hover:ring-accent-500/60")}
                data-home-plan={homeNo(u.code)}
              >
                <span className="flex h-72 items-center justify-center bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- plan drawing */}
                  <img src={t.plan} alt={`Home ${homeNo(u.code)} — ${t.name}`} loading="lazy" className="h-full w-auto object-contain" />
                </span>
                <span className="block p-3">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-serif text-[22px] leading-none text-ink-900">Home {homeNo(u.code)}</span>
                    <StatusBadge status={u.status} />
                  </span>
                  <span className="mt-1 block text-[12px] text-ink-500">
                    {t.name} · {t.bedrooms} bed · {t.bathrooms} bath · {t.livingSqft.toLocaleString()} sq ft
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {big && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4" onClick={() => setBig(null)} role="dialog" aria-modal="true">
          <div className="relative max-h-full overflow-auto rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element -- plan drawing */}
            <img src={big} alt="Floor plan" className="max-h-[86vh] w-auto" />
            <button onClick={() => setBig(null)} aria-label="Close" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#10181a] shadow">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
