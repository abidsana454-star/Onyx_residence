"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Columns3, Copy, FileText, Heart, X } from "lucide-react";
import type { Unit } from "@/data/units";
import { useAppStore } from "@/store/AppStore";
import { useCompare } from "@/store/compareStore";
import { Link } from "@/lib/router";
import { formatArea, formatPrice, formatRate } from "@/lib/format";
import { unitTypeCode } from "@/lib/unitFilters";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

type Row = { key: string; label: string; value: (u: Unit) => string; /** number to find the best unit in this row */ best?: (u: Unit) => number | null; lowIsBest?: boolean };

/**
 * Compare units (P10, 07-May-2027): up to 3 units side by side. The units come from the link (?u=id,id,id) so a
 * comparison can be sent to someone, otherwise from the units picked in this browser. Best value per row is marked.
 */
export default function ComparePage() {
  const params = useSearchParams();
  const { allUnits, projects, unitsLoading, isFavorite, toggleFavorite } = useAppStore();
  const ids = useCompare((s) => s.ids);
  const setIds = useCompare((s) => s.set);
  const remove = useCompare((s) => s.remove);
  const [copied, setCopied] = useState(false);
  const fromLink = useRef(false);

  // a shared link wins over what was picked before
  useEffect(() => {
    const raw = params?.get("u");
    if (raw && !fromLink.current) {
      fromLink.current = true;
      setIds(raw.split(",").map(decodeURIComponent).filter(Boolean));
    }
  }, [params, setIds]);

  const units = useMemo(() => ids.map((id) => allUnits.find((u) => u.id === id)).filter((u): u is Unit => !!u), [ids, allUnits]);
  const seen = useRef(false);
  useEffect(() => {
    if (units.length < 2 || seen.current) return;
    seen.current = true;
    track("compare_opened", { units: units.map((u) => u.code).join(",") });
  }, [units]);

  const projectName = (u: Unit) => projects.find((p) => p.id === (u.projectId ?? "aurelia"))?.name ?? "Onyx Residences";
  const status = { available: "Available", reserved: "Reserved", sold: "Sold" } as const;
  const rows: Row[] = [
    { key: "project", label: "Project", value: projectName },
    { key: "building", label: "Building", value: (u) => u.building },
    { key: "floor", label: "Floor", value: (u) => String(u.floor), best: (u) => u.floor },
    { key: "type", label: "Type", value: (u) => unitTypeCode(u) },
    { key: "rooms", label: "Bedrooms", value: (u) => String(u.rooms), best: (u) => u.rooms },
    { key: "area", label: "Indoor area", value: (u) => formatArea(u.area), best: (u) => u.area },
    { key: "terrace", label: "Terrace", value: (u) => (u.terrace ? formatArea(u.terrace) : "—"), best: (u) => u.terrace || null },
    { key: "total", label: "Total area", value: (u) => formatArea(u.area + (u.terrace || 0)), best: (u) => u.area + (u.terrace || 0) },
    { key: "orientation", label: "Facing", value: (u) => u.orientation || "—" },
    { key: "price", label: "Price", value: (u) => (u.price ? formatPrice(u.price, undefined, { compact: false }) : "On request"), best: (u) => u.price, lowIsBest: true },
    { key: "rate", label: "Price per area", value: (u) => (u.price ? formatRate(u.price / u.area) : "—"), best: (u) => (u.price ? u.price / u.area : null), lowIsBest: true },
    { key: "status", label: "Status", value: (u) => status[u.status] },
  ];
  const bestOf = (r: Row): Set<string> => {
    if (!r.best || units.length < 2) return new Set();
    const vals = units.map((u) => ({ id: u.id, v: r.best!(u) })).filter((x): x is { id: string; v: number } => x.v !== null && Number.isFinite(x.v));
    if (vals.length < 2) return new Set();
    const target = r.lowIsBest ? Math.min(...vals.map((x) => x.v)) : Math.max(...vals.map((x) => x.v));
    if (vals.every((x) => x.v === target)) return new Set();
    return new Set(vals.filter((x) => x.v === target).map((x) => x.id));
  };

  const share = async () => {
    const url = `${location.origin}/compare?u=${units.map((u) => encodeURIComponent(u.id)).join(",")}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8" data-compare-page>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 font-serif text-[32px] font-medium leading-tight text-ink-900 lg:text-[38px]">
            <Columns3 className="h-7 w-7 text-accent-400" /> Compare units
          </h1>
          <p className="mt-1 text-[14px] text-ink-500">
            {unitsLoading ? "Loading units…" : units.length < 2 ? "Pick 2 or 3 units with the compare button on any unit." : `${units.length} units side by side. The best value in each row is marked.`}
          </p>
        </div>
        {units.length >= 2 && (
          <button type="button" onClick={share} className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-[13px] font-medium text-ink-800 hover:bg-white/5" data-compare-share>
            {copied ? <Check className="h-4 w-4 text-available" /> : <Copy className="h-4 w-4" />} {copied ? "Link copied" : "Copy link"}
          </button>
        )}
      </div>

      {!unitsLoading && units.length < 2 ? (
        <div className="rounded-panel border border-dashed border-line p-10 text-center">
          <p className="text-[15px] text-ink-700">{units.length === 1 ? `${units[0].code} is picked. Add one or two more.` : "Nothing to compare yet."}</p>
          <Link to="/floor-plans" className="mt-4 inline-flex rounded-full bg-accent-500 px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-accent-600">
            Browse units
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-panel border border-line bg-surface">
          <table className="w-full min-w-[640px] border-collapse text-[14px]" data-compare-table>
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-[170px] bg-surface p-4 text-left text-[12px] font-medium text-ink-500" scope="col">
                  <span className="sr-only">Detail</span>
                </th>
                {units.map((u) => (
                  <th key={u.id} scope="col" className="border-l border-line p-4 text-left align-top" data-compare-col={u.code}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-serif text-[24px] font-medium leading-none text-ink-900">{u.code}</p>
                        <p className="mt-1 text-[12px] font-normal text-ink-500">{projectName(u)}</p>
                      </div>
                      <button type="button" aria-label={`Remove ${u.code}`} onClick={() => remove(u.id)} className="grid h-8 w-8 place-items-center rounded-full text-ink-400 hover:bg-white/5 hover:text-ink-900">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Link to={`/units/${encodeURIComponent(u.code)}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-medium text-ink-800 hover:bg-white/5">
                        <FileText className="h-3.5 w-3.5" /> Open
                      </Link>
                      <button
                        type="button"
                        aria-pressed={isFavorite(u.id)}
                        onClick={() => toggleFavorite(u.id)}
                        className={cn("inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-medium hover:bg-white/5", isFavorite(u.id) ? "text-accent-400" : "text-ink-800")}
                      >
                        <Heart className={cn("h-3.5 w-3.5", isFavorite(u.id) && "fill-current")} /> Save
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const best = bestOf(r);
                return (
                  <tr key={r.key} className="border-t border-line" data-compare-row={r.key}>
                    <th scope="row" className="sticky left-0 z-10 bg-surface p-4 text-left text-[13px] font-medium text-ink-500">
                      {r.label}
                    </th>
                    {units.map((u) => (
                      <td key={u.id} className={cn("border-l border-line p-4 text-ink-900", best.has(u.id) && "bg-accent-500/10")} data-best={best.has(u.id) ? "1" : undefined}>
                        <span className={cn(r.key === "status" && { available: "text-available", reserved: "text-reserved", sold: "text-sold" }[u.status])}>{r.value(u)}</span>
                        {best.has(u.id) && <span className="ml-2 rounded-full bg-accent-500/20 px-2 py-0.5 text-[10px] font-semibold text-accent-400">Best</span>}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
