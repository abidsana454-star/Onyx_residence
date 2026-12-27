"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Box, ExternalLink, FileText, Layers, MessageSquare, X } from "lucide-react";
import { ONYX_VILLA_PROJECT, VILLA_HIGHLIGHTS } from "@/data/villa";
import { villaRenderSrc } from "@/data/villaGallery";
import { VillaGallery } from "@/components/villa/VillaGallery";
import { LeadDialog } from "@/components/leads/LeadForm";
import { cn } from "@/utils/cn";

const ModelViewer = dynamic(() => import("@/components/viewer/ModelViewer").then((m) => m.ModelViewer), { ssr: false });

/**
 * Onyx Villa (bundled project): hero render, highlights, the 34 renders and the revised 3D model.
 * inApp = shown inside the explorer (Masterplan / Floor plans tab of this project); otherwise the stand-alone client page /onyx-villa.
 */
export function VillaShowcase({ inApp = false, plansMissing = false, panelOpen = false }: { inApp?: boolean; plansMissing?: boolean; panelOpen?: boolean }) {
  // inside the app the Units panel floats over the left side (desktop) → keep the content right of it
  const pad = inApp && panelOpen ? "lg:pl-[calc(var(--panel-w)+2.5rem)]" : "";
  const [show3d, setShow3d] = useState(false);
  const [enquire, setEnquire] = useState(false);
  const [plan, setPlan] = useState(0);
  const [planOpen, setPlanOpen] = useState(false);
  const [inline3d, setInline3d] = useState(false);
  const p = ONYX_VILLA_PROJECT;
  const plans = p.plans ?? [];

  return (
    <div className={cn("@container", inApp ? "scrollbar-thin h-full overflow-y-auto overscroll-contain" : "min-h-dvh bg-canvas")} data-villa-showcase={inApp ? "app" : "page"}>
      <section className="relative isolate overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element -- Onyx Renders still */}
        <img src={villaRenderSrc("arrival-approach")} alt="Onyx Villa — arrival" className="absolute inset-0 -z-10 h-full w-full animate-[heroZoom_18s_ease-out_both] object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#071012] via-[#071012]/40 to-transparent" />
        <div className={cn("mx-auto flex max-w-[1600px] flex-col justify-end px-5 pb-8 @3xl:px-8", inApp ? "min-h-[380px]" : "min-h-[78dvh]", pad)}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-white/75">Onyx Renders · revised 03-08</p>
          <h1 className="mt-2 font-serif text-[44px] font-medium leading-[1.02] text-white @3xl:text-[68px]">{p.name}</h1>
          <p className="mt-2 max-w-xl text-[15px] text-white/85">A two-storey family villa wrapped around a courtyard pool — grand foyer, open living, games room and terraced gardens.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => setShow3d(true)} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13px] font-semibold text-[#0b1416] hover:bg-white/90" data-villa-3d>
              <Box className="h-4 w-4" /> Explore in 3D
            </button>
            <button type="button" onClick={() => setEnquire(true)} className="inline-flex items-center gap-2 rounded-full bg-accent-600 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-accent-700" data-villa-enquire>
              <MessageSquare className="h-4 w-4" /> Enquire
            </button>
            {inApp && p.clientPage && (
              <a href={p.clientPage} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-[13px] font-semibold text-white ring-1 ring-white/25 hover:bg-white/20">
                <ExternalLink className="h-4 w-4" /> Client page
              </a>
            )}
          </div>
        </div>
      </section>

      <div className={cn("mx-auto max-w-[1600px] space-y-8 p-5 @3xl:p-8", pad)}>
        <section className="grid gap-4 @5xl:grid-cols-2" data-villa-plans>
          <div className="overflow-hidden rounded-card border border-line bg-surface">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="flex items-center gap-2 font-serif text-[20px] text-ink-950"><Layers className="h-4 w-4 text-accent-300" /> Floor plans</h2>
              <div className="flex gap-1 rounded-full bg-canvas p-1 ring-1 ring-line">
                {plans.map((pl, i) => (
                  <button key={pl.id} type="button" onClick={() => setPlan(i)} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold", plan === i ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900")} data-villa-plan-tab={pl.id}>
                    {pl.title.split(" — ")[0]}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => setPlanOpen(true)} className="block w-full bg-[#faf9f6]" aria-label="Open plan full screen" data-villa-plan-image>
              {/* eslint-disable-next-line @next/next/no-img-element -- plan cut from the model */}
              <img src={plans[plan]?.url} alt={plans[plan]?.title} className="aspect-[2570/1840] w-full object-contain" />
            </button>
            <p className="flex items-start gap-2 px-4 py-3 text-[12px] text-ink-500"><FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Cut from the 3D model at 1.3 m above each floor (walls dark). The architect&apos;s dimensioned drawings haven&apos;t been received yet.</p>
          </div>
          <div className="flex flex-col overflow-hidden rounded-card border border-line bg-surface" data-villa-3d-inline>
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="flex items-center gap-2 font-serif text-[20px] text-ink-950"><Box className="h-4 w-4 text-accent-300" /> 3D model</h2>
              <span className="text-[12px] text-ink-500">With surroundings · 6 angles · 30 MB</span>
            </div>
            <div className="relative min-h-[320px] flex-1 bg-[#0b1416]">
              {inline3d ? (
                <ModelViewer src={p.model!} className="absolute inset-0 h-full w-full" zoom={1.1} />
              ) : (
                <button type="button" onClick={() => setInline3d(true)} className="group absolute inset-0 grid place-items-center" data-villa-3d-load>
                  {/* eslint-disable-next-line @next/next/no-img-element -- Onyx Renders still */}
                  <img src={villaRenderSrc("terraced-lawns", true)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50 transition-opacity group-hover:opacity-60" />
                  <span className="relative inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13px] font-semibold text-[#0b1416] shadow-lift"><Box className="h-4 w-4" /> Load the 3D model</span>
                </button>
              )}
            </div>
          </div>
        </section>
        {plansMissing && <span hidden data-villa-plans-missing />}
        <ul className="grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-5">
          {VILLA_HIGHLIGHTS.map((h) => (
            <li key={h.title} className="rounded-card border border-line bg-surface p-4">
              <p className="font-serif text-[19px] text-ink-950">{h.title}</p>
              <p className="mt-1 text-[13px] text-ink-600">{h.text}</p>
            </li>
          ))}
        </ul>
        <VillaGallery />
        <p className="pb-6 text-center text-[12px] text-ink-500">Images are 3D renders by Onyx Renders. Price and availability on request.</p>
      </div>

      {show3d && (
        <div className="fixed inset-0 z-[200] flex flex-col bg-[#0b1416]" role="dialog" aria-modal="true" aria-label="Onyx Villa in 3D" data-villa-3d-dialog>
          <div className="flex items-center justify-between px-5 py-3 text-white">
            <p className="text-[14px] font-semibold">Onyx Villa · 3D model <span className="font-normal text-white/55">drag to turn · scroll to zoom</span></p>
            <button type="button" onClick={() => setShow3d(false)} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-5 w-5" /></button>
          </div>
          <div className="relative min-h-0 flex-1">
            <ModelViewer src={p.model!} className="h-full w-full" zoom={1.1} />
          </div>
        </div>
      )}
      {planOpen && plans[plan] && (
        <div className="fixed inset-0 z-[200] flex flex-col bg-[#faf9f6]" role="dialog" aria-modal="true" aria-label={plans[plan].title} data-villa-plan-lightbox>
          <div className="flex items-center justify-between px-5 py-3">
            <p className="text-[14px] font-semibold text-[#10181a]">{plans[plan].title}</p>
            <div className="flex items-center gap-2">
              {plans.map((pl, i) => (
                <button key={pl.id} type="button" onClick={() => setPlan(i)} className={cn("rounded-full px-3 py-1.5 text-[12px] font-semibold", plan === i ? "bg-[#114046] text-white" : "text-[#10181a] ring-1 ring-black/15")}>{pl.title.split(" — ")[0]}</button>
              ))}
              <button type="button" onClick={() => setPlanOpen(false)} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-black/5 text-[#10181a] hover:bg-black/10"><X className="h-5 w-5" /></button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- plan cut from the model */}
            <img src={plans[plan].url} alt={plans[plan].title} className="mx-auto max-h-full max-w-full object-contain" />
          </div>
        </div>
      )}
      <LeadDialog open={enquire} onClose={() => setEnquire(false)} source="onyx-villa" title="Enquire about Onyx Villa" />
    </div>
  );
}
