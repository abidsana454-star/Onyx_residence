"use client";

import { useMemo, useState } from "react";
import { BedDouble, Bath, Heart, Maximize2, Ruler, X, FileText } from "lucide-react";
import { VILLA_PLANS, VILLA_SIZES, type VillaPlan } from "@/data/villaPlans";
import { VillaPlanSvg } from "@/components/plan/VillaPlanSvg";
import { VillaGallery } from "@/components/villa/VillaGallery";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LeadDialog } from "@/components/leads/LeadForm";
import { Link } from "@/lib/router";
import { rememberListForBack } from "@/components/unit/BackToUnits";
import { unitPageHref } from "@/lib/unitDetail";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { formatArea, formatPrice, SQFT_PER_M2 } from "@/lib/format";
import { cn } from "@/utils/cn";

const unitId = (p: VillaPlan) => `aurelia:${p.code}`;

/** 15 villa plans: filter by plot size, open a plan for Ground + First floor drawings, specs and enquiry. */
export default function VillaPlansPage() {
  const { lang } = useI18n();
  const { isFavorite, toggleFavorite } = useAppStore();
  const [size, setSize] = useState<string | null>(null);
  const [open, setOpen] = useState<VillaPlan | null>(null);
  const [floor, setFloor] = useState<"ground" | "first">("ground");
  const [enquire, setEnquire] = useState(false);
  const list = useMemo(() => VILLA_PLANS.filter((p) => !size || p.size === size), [size]);

  return (
    <div className="@container scrollbar-thin h-full overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-[1600px] space-y-5 p-4 @3xl:p-6 @7xl:p-8">
        <div className="flex flex-col gap-3 @5xl:flex-row @5xl:items-end @5xl:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-300">Onyx Villa</p>
            <h1 className="mt-1 font-serif text-[32px] font-medium leading-tight text-ink-950 @3xl:text-[40px]">15 villa plans</h1>
            <p className="mt-1 text-[13px] text-ink-600">From 5 Marla to 2 Kanal — every plan with ground and first floor layouts.</p>
          </div>
          <div className="no-scrollbar flex min-w-0 max-w-full gap-1 overflow-x-auto rounded-full bg-surface p-1 ring-1 ring-line">
            {[null, ...VILLA_SIZES].map((s) => (
              <button
                key={s ?? "all"}
                onClick={() => setSize(s)}
                className={cn("whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors", size === s ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900")}
              >
                {s ?? "All sizes"}
              </button>
            ))}
          </div>
        </div>

        <VillaGallery />

        <ul className="grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3 @[1400px]:grid-cols-4">
          {list.map((p) => (
            <li key={p.id}>
              <button
                onClick={() => {
                  setOpen(p);
                  setFloor("ground");
                }}
                className="group flex h-full w-full flex-col overflow-hidden rounded-card border border-white/[0.07] bg-gradient-to-br from-white/[0.05] to-white/[0.01] text-left transition-all hover:-translate-y-0.5 hover:border-white/15"
              >
                <div className="relative flex items-center justify-center bg-white/[0.02] p-4">
                  <VillaPlanSvg plan={p} floor="ground" compact className="max-h-44 w-auto" />
                  <span className="absolute left-3 top-3 rounded-full bg-black/40 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">{p.size}</span>
                  <span className="absolute right-3 top-3">
                    <StatusBadge status={p.status} />
                  </span>
                </div>
                <div className="flex flex-1 flex-col border-t border-white/[0.06] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-[18px] font-semibold text-ink-950">{p.name}</p>
                      <p className="text-[12px] text-ink-500">
                        {p.code} · {p.style}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ink-700">
                    <span className="inline-flex items-center gap-1.5"><BedDouble className="h-3.5 w-3.5 text-ink-500" />{p.beds} beds</span>
                    <span className="inline-flex items-center gap-1.5"><Bath className="h-3.5 w-3.5 text-ink-500" />{p.baths} baths</span>
                    <span className="inline-flex items-center gap-1.5"><Maximize2 className="h-3.5 w-3.5 text-ink-500" />{formatArea(p.coveredSqft / SQFT_PER_M2)}</span>
                  </div>
                  <p className={cn("mt-auto pt-3 text-[16px] font-semibold tabular-nums", p.status === "sold" ? "text-ink-500 line-through" : "text-ink-950")}>{formatPrice(p.price, lang)}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={open.name}>
          <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-sm" onClick={() => setOpen(null)} />
          <div className="relative flex max-h-[94dvh] w-full max-w-6xl animate-rise flex-col overflow-hidden rounded-t-[24px] border border-white/10 bg-[#0d1526] shadow-lift sm:rounded-panel">
            <div className="flex items-start justify-between gap-3 border-b border-white/5 p-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-300">
                  {open.code} · {open.size} · {open.style}
                </p>
                <p className="mt-1 font-display text-[26px] font-semibold text-ink-950">{open.name}</p>
              </div>
              <button onClick={() => setOpen(null)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full text-ink-500 hover:bg-white/5 hover:text-ink-900">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1.4fr_1fr]">
              <div className="border-b border-white/5 p-5 lg:border-b-0 lg:border-r">
                <div className="mb-3 inline-flex gap-1 rounded-full bg-surface p-1 ring-1 ring-line">
                  {(["ground", "first"] as const).map((f) => (
                    <button key={f} onClick={() => setFloor(f)} className={cn("rounded-full px-4 py-1.5 text-[12px] font-semibold", floor === f ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900")}>
                      {f === "ground" ? "Ground floor" : "First floor"}
                    </button>
                  ))}
                </div>
                <VillaPlanSvg plan={open} floor={floor} className="mx-auto max-h-[62dvh] w-auto" />
                <p className="mt-2 text-center text-[11px] text-ink-500">Indicative layout. Final drawings by the architect.</p>
              </div>
              <div className="space-y-4 p-5">
                <div className="rounded-card bg-gradient-to-br from-[#2f6f78] to-[#16353a] p-4 text-white">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">Price</p>
                  <p className="mt-1 font-display text-[26px] font-semibold">{open.status === "sold" ? "Sold" : formatPrice(open.price, lang)}</p>
                  <StatusBadge status={open.status} className="mt-2" />
                </div>
                <dl className="grid grid-cols-2 gap-2">
                  {[
                    ["Plot", `${open.size} · ${open.plot.w}' × ${open.plot.d}'`],
                    ["Covered area", formatArea(open.coveredSqft / SQFT_PER_M2)],
                    ["Bedrooms", String(open.beds)],
                    ["Bathrooms", String(open.baths)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl border border-line p-3">
                      <dt className="flex items-center gap-1.5 text-[11px] font-medium text-ink-500"><Ruler className="h-3.5 w-3.5 text-accent-400" />{k}</dt>
                      <dd className="mt-1 text-[14px] font-semibold text-ink-950">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500">{floor === "ground" ? "Ground floor" : "First floor"} rooms</p>
                  <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
                    {(floor === "ground" ? open.ground : open.first).map((r, i) => (
                      <li key={i} className="flex justify-between gap-2 border-b border-white/5 py-1">
                        <span className="text-ink-700">{r.name}</span>
                        <span className="tabular-nums text-ink-500">{r.sqft} sq ft</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {open.highlights.map((h) => (
                    <li key={h} className="rounded-full border border-accent-500/40 bg-accent-500/10 px-3 py-1 text-[12px] font-medium text-accent-300">{h}</li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <button
                    onClick={() => toggleFavorite(unitId(open))}
                    className={cn("inline-flex flex-1 items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-[13px] font-semibold", isFavorite(unitId(open)) ? "border-accent-500 bg-accent-100 text-accent-300" : "border-line text-ink-800 hover:border-ink-300")}
                  >
                    <Heart className={cn("h-4 w-4", isFavorite(unitId(open)) && "fill-current")} /> Save
                  </button>
                  <button
                    disabled={open.status === "sold"}
                    onClick={() => setEnquire(true)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-accent-600 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-accent-700 disabled:opacity-40"
                  >
                    Enquire
                  </button>
                </div>
                <Link
                  to={unitPageHref({ code: open.code })!}
                  data-unit-page-link
            onClick={rememberListForBack}
                  className="flex items-center justify-center gap-2 rounded-full border border-accent-500/50 px-4 py-2.5 text-[13px] font-semibold text-accent-300 transition-colors hover:bg-accent-500/10"
                >
                  <FileText className="h-4 w-4" /> Full villa page · both floors, share
                </Link>
              </div>
            </div>
          </div>
          <LeadDialog open={enquire} onClose={() => setEnquire(false)} unitId={unitId(open)} unitCode={`${open.code} ${open.name}`} />
        </div>
      )}
    </div>
  );
}
