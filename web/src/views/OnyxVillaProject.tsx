"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { BedDouble, Bath, Box, DoorOpen, ExternalLink, Info, Layers, Maximize2, MessageSquare, Ruler, X } from "lucide-react";
import { ONYX_VILLA_PROJECT, ONYX_VILLA_SAMPLE, ONYX_VILLA_TYPES, VILLA_HIGHLIGHTS } from "@/data/villa";
import type { Unit, UnitStatus } from "@/data/units";
import { VillaGallery } from "@/components/villa/VillaGallery";
import { InteriorDialog, type InteriorShot } from "@/components/villa/InteriorDialog";
import { VILLA_GALLERY, villaRenderSrc } from "@/data/villaGallery";
import { VillaPlanSvg } from "@/components/plan/VillaPlanSvg";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LeadDialog } from "@/components/leads/LeadForm";
import { useAppStore } from "@/store/AppStore";
import { formatPrice } from "@/lib/format";
import { cn } from "@/utils/cn";

const ModelViewer = dynamic(() => import("@/components/viewer/ModelViewer").then((m) => m.ModelViewer), { ssr: false });

const FILL: Record<UnitStatus, string> = { available: "#1F9D55", reserved: "#D69E2E", sold: "#C53030" };
const typeOf = (u: Unit) => ONYX_VILLA_TYPES[(u.type ?? "OV-A").slice(3) as "A" | "B"] ?? ONYX_VILLA_TYPES.A;

/** Inside the villa: foyer, living, dining & kitchen, leisure (the client's renders). */
const ONYX_VILLA_INTERIOR: InteriorShot[] = VILLA_GALLERY.filter((g) => ["foyer", "living", "dining", "leisure"].includes(g.id)).flatMap(
  (g) => g.renders.map((r) => ({ src: villaRenderSrc(r.slug), thumb: villaRenderSrc(r.slug, true), title: r.title, caption: r.caption }))
);

function SampleNote() {
  if (!ONYX_VILLA_SAMPLE) return null;
  return (
    <p
      className="flex items-start gap-2 rounded-card border border-reserved/40 bg-reserved-soft px-4 py-3 text-[12px] text-ink-800"
      data-sample-note
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-reserved" />
      <span>
        <b>Sample units.</b> The client sent the 3D model and renders only — the 8 estates, 2 types, sizes and prices are example data made
        by Onyx so the project can be shown. Replace them when the real site plan and price list arrive.
      </span>
    </p>
  );
}

/** Masterplan tab of the Onyx Villa project: live 3D model with the floor plan laid over the building, the chosen estate, highlights, renders. */
export function OnyxVillaMasterplan() {
  const { units, selectedId, panelCollapsed } = useAppStore();
  const [enquire, setEnquire] = useState(false);
  const [big3d, setBig3d] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [planFloor, setPlanFloor] = useState<"ground" | "first">("ground");
  const [planType, setPlanType] = useState<"A" | "B">("A");
  const [interior, setInterior] = useState(false);
  const sel = units.find((u) => u.id === selectedId) ?? null;
  const pad = !panelCollapsed ? "lg:pl-[calc(var(--panel-w)+2.5rem)]" : "";
  const counts = {
    available: units.filter((u) => u.status === "available").length,
    reserved: units.filter((u) => u.status === "reserved").length,
    sold: units.filter((u) => u.status === "sold").length,
  };

  return (
    <div className="@container scrollbar-thin h-full overflow-y-auto overscroll-contain" data-onyx-villa="masterplan">
      <div className={pad}>
        <div className="mx-auto max-w-[1700px] space-y-6 p-4 @3xl:p-6">
          <div className="flex flex-col gap-2 @4xl:flex-row @4xl:items-end @4xl:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-300">Onyx Renders · revised 03-08</p>
              <h1 className="mt-1 font-serif text-[34px] font-medium leading-tight text-ink-950 @3xl:text-[42px]">
                {ONYX_VILLA_PROJECT.name}
              </h1>
              <p className="text-[13px] text-ink-600">
                8 estates of one signature design · {counts.available} available · {counts.reserved} reserved · {counts.sold} sold · pick
                one in the list to see its plan
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setEnquire(true)}
                className="inline-flex items-center gap-2 rounded-full bg-accent-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-accent-700"
              >
                <MessageSquare className="h-4 w-4" /> Enquire
              </button>
              <a
                href={ONYX_VILLA_PROJECT.clientPage}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-ink-700 ring-1 ring-line hover:bg-white/5"
              >
                <ExternalLink className="h-4 w-4" /> Client page
              </a>
            </div>
          </div>

          {/* live 3D model of the villa; "Floor plan" lays the plan over the building */}
          <section className="relative overflow-hidden rounded-panel border border-line bg-[#0b1416]" data-onyx-villa-3d>
            <div className="aspect-[4/3] w-full @4xl:aspect-[16/9] @6xl:aspect-auto @6xl:h-[640px]">
              <ModelViewer src={ONYX_VILLA_PROJECT.model!} className="h-full w-full" zoom={1.1} />
            </div>
            <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1.5 text-[12px] font-semibold text-white">
              <Box className="mr-1.5 inline h-3.5 w-3.5" />
              3D model · drag to turn
            </div>
            <div className="absolute bottom-3 left-3 z-10 flex gap-2">
              <button
                type="button"
                onClick={() => setShowPlan((v) => !v)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold shadow",
                  showPlan ? "bg-accent-600 text-white" : "bg-white text-[#0b1416] hover:bg-white/90"
                )}
                aria-pressed={showPlan}
                data-onyx-villa-plan-toggle
              >
                <Layers className="h-4 w-4" /> {showPlan ? "Hide floor plan" : "Floor plan"}
              </button>
              <button
                type="button"
                onClick={() => setInterior(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-semibold text-[#0b1416] shadow hover:bg-white/90"
                data-onyx-villa-interior
              >
                <DoorOpen className="h-4 w-4" /> Interior
              </button>
              <button
                type="button"
                onClick={() => setBig3d(true)}
                className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white hover:bg-black/75"
                aria-label="Full screen 3D"
                data-onyx-villa-3d-full
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>

            {showPlan && (
              <div className="absolute inset-0 flex flex-col bg-[#0b1416]/80 backdrop-blur-[2px]" data-onyx-villa-plan-overlay>
                <div className="flex flex-wrap items-center gap-2 px-4 pb-2 pt-3">
                  <div className="flex gap-1 rounded-full bg-black/40 p-1">
                    {(["ground", "first"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setPlanFloor(f)}
                        className={cn(
                          "rounded-full px-3.5 py-1.5 text-[12px] font-semibold",
                          planFloor === f ? "bg-accent-600 text-white" : "text-white/75 hover:text-white"
                        )}
                        data-plan-floor={f}
                      >
                        {f === "ground" ? "Ground floor" : "First floor"}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1 rounded-full bg-black/40 p-1">
                    {(["A", "B"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setPlanType(k)}
                        className={cn(
                          "rounded-full px-3.5 py-1.5 text-[12px] font-semibold",
                          planType === k ? "bg-white text-[#0b1416]" : "text-white/75 hover:text-white"
                        )}
                        data-plan-type={k}
                      >
                        {ONYX_VILLA_TYPES[k].name}
                      </button>
                    ))}
                  </div>
                  <p className="text-[12px] text-white/70">
                    {ONYX_VILLA_TYPES[planType].beds} bed · {ONYX_VILLA_TYPES[planType].baths} bath ·{" "}
                    {ONYX_VILLA_TYPES[planType].coveredSqft.toLocaleString("en-US")} sq ft
                  </p>
                </div>
                <div className="min-h-0 flex-1 px-4 pb-16">
                  <VillaPlanSvg plan={ONYX_VILLA_TYPES[planType]} floor={planFloor} className="h-full w-full" />
                </div>
              </div>
            )}
          </section>

          {sel && (
            <div className="rounded-panel border border-line bg-surface p-4" data-estate-card={sel.code}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[16px] font-semibold text-ink-950">
                    Estate {Number(sel.code.slice(-2))} · {typeOf(sel).name}
                  </p>
                  <p className="text-[12px] text-ink-600">
                    {typeOf(sel).size} · {typeOf(sel).beds} bed · {typeOf(sel).baths} bath ·{" "}
                    {typeOf(sel).coveredSqft.toLocaleString("en-US")} sq ft covered · faces {sel.orientation}
                  </p>
                </div>
                <StatusBadge status={sel.status} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-[17px] font-semibold text-ink-950">
                  {sel.price ? formatPrice(sel.price) : sel.status === "sold" ? "Sold" : "Price on request"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPlanType((sel.type ?? "OV-A").slice(3) === "B" ? "B" : "A");
                    setShowPlan(true);
                    document.querySelector("[data-onyx-villa-3d]")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className="ml-auto rounded-full px-3 py-1.5 text-[12px] font-semibold text-accent-300 ring-1 ring-line hover:bg-white/5"
                  data-estate-plan
                >
                  Show its floor plan
                </button>
                {sel.status !== "sold" && (
                  <button
                    type="button"
                    onClick={() => setEnquire(true)}
                    className="rounded-full bg-accent-600 px-3 py-1.5 text-[12px] font-semibold text-white"
                  >
                    Enquire
                  </button>
                )}
              </div>
            </div>
          )}

          <SampleNote />
          <ul className="grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-5">
            {VILLA_HIGHLIGHTS.map((h) => (
              <li key={h.title} className="rounded-card border border-line bg-surface p-4">
                <p className="font-serif text-[19px] text-ink-950">{h.title}</p>
                <p className="mt-1 text-[13px] text-ink-600">{h.text}</p>
              </li>
            ))}
          </ul>
          <VillaGallery />
        </div>
      </div>

      {interior && <InteriorDialog title="Onyx Villa" shots={ONYX_VILLA_INTERIOR} onClose={() => setInterior(false)} />}
      {big3d && (
        <div className="fixed inset-0 z-[200] flex flex-col bg-[#0b1416]" role="dialog" aria-modal="true" aria-label="Onyx Villa in 3D">
          <div className="flex items-center justify-between px-5 py-3 text-white">
            <p className="text-[14px] font-semibold">Onyx Villa · 3D model</p>
            <button
              type="button"
              onClick={() => setBig3d(false)}
              aria-label="Close"
              className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <ModelViewer src={ONYX_VILLA_PROJECT.model!} className="h-full w-full" zoom={1.1} />
          </div>
        </div>
      )}
      <LeadDialog
        open={enquire}
        onClose={() => setEnquire(false)}
        unitId={sel?.id ?? null}
        unitCode={sel?.code ?? null}
        source="onyx-villa"
        title={sel ? `Enquire about Estate ${Number(sel.code.slice(-2))}` : "Enquire about Onyx Villa"}
      />
    </div>
  );
}

/** Floor plans tab of the Onyx Villa project: the 2 types, ground + first floor, and which estates have each. */
export function OnyxVillaFloorPlans() {
  const { units } = useAppStore();
  const [type, setType] = useState<"A" | "B">("A");
  const [floor, setFloor] = useState<"ground" | "first">("ground");
  const t = ONYX_VILLA_TYPES[type];
  const estates = units.filter((u) => u.type === `OV-${type}`);
  // the Floor plans route already keeps its content right of the Units panel → no extra padding here
  const pad = "";

  return (
    <div className="@container scrollbar-thin h-full overflow-y-auto overscroll-contain" data-onyx-villa="plans">
      <div className={pad}>
        <div className="mx-auto max-w-[1600px] space-y-5 p-4 @3xl:p-6">
          <div className="flex flex-col gap-3 @4xl:flex-row @4xl:items-end @4xl:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-300">Onyx Villa</p>
              <h1 className="mt-1 font-serif text-[32px] font-medium leading-tight text-ink-950">Floor plans · 2 types</h1>
            </div>
            <div className="flex gap-1 rounded-full bg-surface p-1 ring-1 ring-line">
              {(["A", "B"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setType(k)}
                  className={cn(
                    "rounded-full px-4 py-1.5 text-[12px] font-semibold",
                    type === k ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900"
                  )}
                  data-villa-type={k}
                >
                  {ONYX_VILLA_TYPES[k].name}
                </button>
              ))}
            </div>
          </div>
          <SampleNote />
          <div className="grid gap-5 @5xl:grid-cols-[minmax(0,1fr)_360px]">
            <section className="rounded-panel border border-line bg-surface p-4">
              <div className="mb-3 flex gap-1">
                {(["ground", "first"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFloor(f)}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-[12px] font-semibold",
                      floor === f ? "bg-accent-600 text-white" : "bg-surface-2 text-ink-600"
                    )}
                    data-villa-floor={f}
                  >
                    {f === "ground" ? "Ground floor" : "First floor"}
                  </button>
                ))}
              </div>
              <VillaPlanSvg plan={t} floor={floor} className="w-full" />
              <p className="mt-2 text-[11px] text-ink-500">
                Concept layout drawn from the renders (room sizes approximate) — not the architect&apos;s drawing. Lower level (games room,
                bar, sitting room, garage) not drawn.
              </p>
            </section>
            <aside className="space-y-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- Onyx Renders still */}
              <img
                src={villaRenderSrc(type === "A" ? "living-room" : "glass-dining", true)}
                alt=""
                className="aspect-[16/9] w-full rounded-panel object-cover"
              />
              <div className="rounded-panel border border-line bg-surface p-4">
                <p className="font-serif text-[22px] text-ink-950">{t.name}</p>
                <p className="text-[12px] text-ink-500">{t.style}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                  <div className="rounded-lg bg-surface-2 p-2">
                    <dt className="text-ink-500">
                      <Ruler className="mr-1 inline h-3.5 w-3.5" />
                      Plot
                    </dt>
                    <dd className="font-semibold text-ink-900">{t.size}</dd>
                  </div>
                  <div className="rounded-lg bg-surface-2 p-2">
                    <dt className="text-ink-500">Covered</dt>
                    <dd className="font-semibold text-ink-900">{t.coveredSqft.toLocaleString("en-US")} sq ft</dd>
                  </div>
                  <div className="rounded-lg bg-surface-2 p-2">
                    <dt className="text-ink-500">
                      <BedDouble className="mr-1 inline h-3.5 w-3.5" />
                      Bedrooms
                    </dt>
                    <dd className="font-semibold text-ink-900">{t.beds}</dd>
                  </div>
                  <div className="rounded-lg bg-surface-2 p-2">
                    <dt className="text-ink-500">
                      <Bath className="mr-1 inline h-3.5 w-3.5" />
                      Baths
                    </dt>
                    <dd className="font-semibold text-ink-900">{t.baths}</dd>
                  </div>
                </dl>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-ink-700">
                  {t.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
                <p className="mt-3 text-[12px] font-semibold text-ink-600">Estates with this type</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {estates.map((u) => (
                    <span
                      key={u.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-[12px] text-ink-800"
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: FILL[u.status] }} />
                      Estate {Number(u.code.slice(-2))}
                    </span>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
