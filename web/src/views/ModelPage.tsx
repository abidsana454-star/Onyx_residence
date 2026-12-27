"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Box, ExternalLink, FileText, Layers, LayoutPanelTop, MousePointerClick, Palette, X } from "lucide-react";
import dynamic from "next/dynamic";
import type { ModelInfo, UnitTint } from "@/components/viewer/ModelViewer";
const ModelViewer = dynamic(() => import("@/components/viewer/ModelViewer").then((m) => m.ModelViewer), { ssr: false });
import { InteriorTourButton } from "@/components/unit/InteriorTour";
import { UnitPlanDetailed } from "@/components/unit/UnitPlanDetailed";
import { useAppStore } from "@/store/AppStore";
import { project as brandProject } from "@/config/brand";
import { PROJECT_MODELS } from "@/lib/projectModels";
import { fetchProjectMedia, normalizeUnitCode, plansForUnit, type PlanFile, type ProjectMedia } from "@/lib/mediaApi";
import { roomSchedule, unitPageHref } from "@/lib/unitDetail";
import { formatArea, formatPrice } from "@/lib/format";
import { Link } from "@/lib/router";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

/** Demo models shipped with the app (web/public/models) — shown only for a project that has no model of its own yet. */
const DEMO_MODELS = [
  { key: "site", label: "Villa", src: "/models/aurelia-site-setting.glb", size: "4.6 MB" },
  { key: "building", label: "Tower", src: "/models/aurelia-building.glb", size: "0.35 MB" },
  { key: "magnolia", label: "Magnolia Trace", src: "/models/magnolia-trace-setting.glb", size: "6.6 MB" },
  { key: "villa-site", label: "Onyx Villa", src: "/models/onyx-villa-site.glb", size: "30 MB" },
] as const;

/** Each project shows its own model (uploaded first, else the one shipped for it) — lib/projectModels. */

const STATUS_LABEL: Record<UnitTint, string> = { available: "Available", reserved: "Reserved", sold: "Sold" };

export default function ModelPage() {
  const { activeProject, units, panelCollapsed, selectedId } = useAppStore();
  const slug = activeProject.builtin ? brandProject.slug : activeProject.remote ? activeProject.slug : undefined;
  const bundled = activeProject.bundled && activeProject.model ? (activeProject as typeof activeProject & { model: string }) : null;
  const [media, setMedia] = useState<ProjectMedia | null | undefined>(undefined);
  const [demo, setDemo] = useState<(typeof DEMO_MODELS)[number]["key"]>("building");
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [floor, setFloor] = useState<number | null>(null);
  const [showStatus, setShowStatus] = useState(true);
  const [plansOpen, setPlansOpen] = useState(false);
  const [planView, setPlanView] = useState<PlanFile | null>(null);

  // the project's own uploaded model (signed link that expires → loaded when the page opens)
  useEffect(() => {
    setMedia(undefined);
    setPicked(null);
    setFloor(null);
    // bundled project (e.g. Magnolia Trace): model + plans ship with the app
    if (bundled) return setMedia({ model: { id: bundled.id, name: bundled.model.split("/").pop() ?? "model.glb", size: 0, units: [], url: bundled.model }, tours: [], plans: bundled.plans ?? [], expiresInSeconds: 0 });
    if (!slug) return setMedia(null);
    let alive = true;
    fetchProjectMedia(slug).then((m) => alive && setMedia(m));
    return () => {
      alive = false;
    };
  }, [slug, bundled]);

  const shipped = PROJECT_MODELS[(activeProject.builtin ? brandProject.slug : activeProject.slug) ?? ""] ?? null;
  const own = media?.model ?? (shipped ? { id: activeProject.id, name: shipped.split("/").pop() ?? "model.glb", size: 0, units: [], url: shipped } : null);
  const src = own ? own.url : DEMO_MODELS.find((m) => m.key === demo)!.src;
  const onInfo = useCallback((i: ModelInfo) => setInfo(i), []);

  // model names ↔ units of this project
  const byCode = useMemo(() => new Map(units.map((u) => [normalizeUnitCode(u.code) ?? u.code, u])), [units]);
  const tint = useMemo(() => {
    if (!showStatus || !info) return null;
    const t: Record<string, UnitTint> = {};
    for (const c of info.units) {
      const u = byCode.get(c);
      if (u) t[c] = u.status;
    }
    return t;
  }, [showStatus, info, byCode]);
  const unit = picked ? byCode.get(picked) ?? null : null;
  const plans = media?.plans ?? [];
  const unitPlans = unit ? plansForUnit(plans, unit.code, unit.type) : picked ? plansForUnit(plans, picked) : [];
  const linked = info ? info.units.filter((c) => byCode.has(c)).length : 0;

  // a unit chosen in the Units list is highlighted in the model too
  useEffect(() => {
    const u = selectedId ? units.find((x) => x.id === selectedId) : null;
    const c = u ? normalizeUnitCode(u.code) : null;
    if (c && info?.units.includes(c)) setPicked(c);
  }, [selectedId, units, info]);

  const onPick = useCallback(
    (code: string | null) => {
      setPicked(code);
      if (code) track("model_unit_clicked", { unit_code: code, project: activeProject.id });
    },
    [activeProject.id]
  );

  if (media === undefined) return <div className="h-full w-full bg-canvas" />;

  return (
    <div className="relative h-full w-full bg-canvas" data-model-page={own ? "project" : "demo"}>
      <ModelViewer key={src} src={src} onInfo={onInfo} onPick={info?.units.length ? onPick : undefined} selected={picked} tint={tint} floor={floor} />

      {/* controls sit right of the Units panel (desktop) so the list never covers them */}
      <div className={cn("absolute left-4 top-4 z-[5] flex max-w-[calc(100%-2rem)] flex-col gap-2", !panelCollapsed && "lg:left-[calc(var(--panel-w)+2rem)]")}>
        {own ? (
          <div className="w-fit rounded-full bg-surface/95 px-3.5 py-1.5 text-[12px] font-semibold text-ink-800 shadow-soft ring-1 ring-line backdrop-blur">
            <Box className="mr-1.5 inline h-3.5 w-3.5" />
            {activeProject.name}
          </div>
        ) : (
          <div className="flex gap-1 rounded-full bg-surface/95 p-1 shadow-soft ring-1 ring-line backdrop-blur">
            {DEMO_MODELS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setInfo(null);
                  setDemo(m.key);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors",
                  m.key === demo ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900"
                )}
              >
                <Box className="h-3.5 w-3.5" />
                {m.label}
                <span className={cn("font-medium", m.key === demo ? "text-white/70" : "text-ink-400")}>{m.size}</span>
              </button>
            ))}
          </div>
        )}
        {info && (
          <p className="w-fit rounded-full bg-surface/95 px-3 py-1.5 text-[11px] font-medium text-ink-500 shadow-soft ring-1 ring-line" data-linked={linked}>
            {info.meshes.toLocaleString()} objects ·{" "}
            {linked ? <span className="text-available">{linked} units clickable</span> : <span className="text-reserved">no unit names in this model yet</span>}
          </p>
        )}

        {plans.length > 0 && (
          <button
            type="button"
            onClick={() => setPlansOpen((v) => !v)}
            className={cn("inline-flex w-fit items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold shadow-soft ring-1 ring-line backdrop-blur", plansOpen ? "bg-accent-600 text-white" : "bg-surface/95 text-ink-800 hover:text-ink-900")}
            data-plans-button
          >
            <LayoutPanelTop className="h-3.5 w-3.5" /> Floor plans · {plans.length}
          </button>
        )}

        {/* floor cut + availability colours (only when the model has unit names) */}
        {info && info.floors.length > 0 && (
          <div className="flex w-fit flex-wrap items-center gap-1 rounded-2xl bg-surface/95 p-1 shadow-soft ring-1 ring-line backdrop-blur" data-floor-picker>
            <Layers className="ml-2 h-3.5 w-3.5 text-ink-400" />
            <button onClick={() => setFloor(null)} className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", floor === null ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900")}>All</button>
            {info.floors.map((f) => (
              <button key={f} onClick={() => setFloor(f)} className={cn("min-w-7 rounded-full px-2 py-1 text-[11px] font-semibold", floor === f ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900")} data-floor={f}>
                {f === 0 ? "G" : f}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-line" />
            <button onClick={() => setShowStatus((v) => !v)} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold", showStatus ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900")}>
              <Palette className="h-3.5 w-3.5" /> Availability
            </button>
          </div>
        )}
      </div>

      {/* clicked unit: facts + floor plan + interior */}
      {picked && (
        <aside className="absolute inset-x-3 bottom-3 z-20 max-h-[70%] overflow-y-auto rounded-panel bg-surface/97 p-4 shadow-lift ring-1 ring-line backdrop-blur sm:inset-x-auto sm:right-4 sm:top-16 sm:bottom-auto sm:w-[360px] sm:max-h-[calc(100%-6rem)]" data-model-unit={picked}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-ink-400">Unit</p>
              <h2 className="font-serif text-[28px] leading-tight text-ink-900">{unit?.code ?? picked}</h2>
            </div>
            <button onClick={() => setPicked(null)} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-ink-50"><X className="h-4 w-4" /></button>
          </div>
          {unit ? (
            <>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-700">
                <span>{unit.rooms} rooms</span>
                <span>{formatArea(unit.area)}</span>
                <span>Floor {unit.floor}</span>
                <span className={cn("font-semibold", unit.status === "available" ? "text-available" : unit.status === "reserved" ? "text-reserved" : "text-sold")}>{STATUS_LABEL[unit.status]}</span>
              </div>
              {brandProject.showPrices && unit.price !== null && <p className="mt-1 text-[18px] font-semibold text-ink-900">{formatPrice(unit.price)}</p>}
              {unitPlans.length > 0 ? (
                <PlanThumbs plans={unitPlans} onOpen={setPlanView} />
              ) : (
                <div className="mt-3 overflow-hidden rounded-xl border border-line bg-white p-2" data-model-plan>
                  <UnitPlanDetailed unit={unit} schedule={roomSchedule(unit)} />
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {slug && <InteriorTourButton slug={slug} unit={unit} variant="solid" />}
                {unitPageHref(unit) ? (
                  <Link to={unitPageHref(unit)!} className="rounded-full border border-line px-4 py-2.5 text-[13px] font-semibold text-ink-800 hover:border-ink-300">Full unit page</Link>
                ) : (
                  <Link to={`/floor-plans?b=${unit.building}&f=${unit.floor}`} className="rounded-full border border-line px-4 py-2.5 text-[13px] font-semibold text-ink-800 hover:border-ink-300">Floor plans</Link>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-[13px] text-ink-500">This object is named {picked}, but the project has no unit with that number. Check the unit list or the name in the model.</p>
              {unitPlans.length > 0 && <PlanThumbs plans={unitPlans} onOpen={setPlanView} />}
            </>
          )}
        </aside>
      )}

      {/* all floor plans of the project */}
      {plansOpen && !picked && (
        <aside className="absolute inset-x-3 bottom-3 z-20 max-h-[70%] overflow-y-auto rounded-panel bg-surface/97 p-4 shadow-lift ring-1 ring-line backdrop-blur sm:inset-x-auto sm:right-4 sm:top-16 sm:bottom-auto sm:w-[360px] sm:max-h-[calc(100%-6rem)]" data-plans-drawer>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-ink-400">{activeProject.name}</p>
              <h2 className="font-serif text-[28px] leading-tight text-ink-900">Floor plans</h2>
            </div>
            <button onClick={() => setPlansOpen(false)} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-ink-50"><X className="h-4 w-4" /></button>
          </div>
          <PlanThumbs plans={plans} onOpen={setPlanView} showFor />
        </aside>
      )}

      {planView && <PlanViewer plan={planView} onClose={() => setPlanView(null)} />}

      <p className={cn("pointer-events-none absolute bottom-4 left-4 hidden items-center gap-1.5 rounded-full bg-surface/95 px-3 py-2 text-[12px] font-medium text-ink-500 shadow-soft ring-1 ring-line sm:flex", !panelCollapsed && "lg:left-[calc(var(--panel-w)+2rem)]")}>
        <MousePointerClick className="h-4 w-4 text-accent-600" /> {linked ? "Click a unit to see its plan · " : ""}Drag to rotate · scroll to zoom
      </p>
    </div>
  );
}

/** Uploaded floor plans as cards (image preview or PDF icon). */
function PlanThumbs({ plans, onOpen, showFor }: { plans: PlanFile[]; onOpen: (p: PlanFile) => void; showFor?: boolean }) {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-2" data-plan-thumbs={plans.length}>
      {plans.map((p) => {
        const pdf = p.contentType === "application/pdf";
        return (
          <li key={p.id}>
            <button type="button" onClick={() => onOpen(p)} className="group block w-full overflow-hidden rounded-xl border border-black/10 bg-white text-left hover:border-accent-500" data-plan-open={p.title}>
              <span className="flex h-32 items-center justify-center bg-white p-2">
                {pdf ? (
                  <span className="flex flex-col items-center gap-1 text-[#7d7d7d]"><FileText className="h-8 w-8" /><span className="text-[10px] font-bold">PDF</span></span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- signed storage link
                  <img src={p.url} alt={p.title} className="h-full w-full object-contain" />
                )}
              </span>
              <span className="block border-t border-black/10 px-2.5 py-2">
                <span className="block truncate text-[12px] font-semibold text-[#10181a]">{p.title}</span>
                {showFor && <span className="block truncate text-[11px] text-[#6b7280]">{p.for.length ? `For ${p.for.join(", ")}` : "Whole project"}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Full-screen plan: images zoom to fit, PDFs open in the browser's own viewer. */
function PlanViewer({ plan, onClose }: { plan: PlanFile; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const pdf = plan.contentType === "application/pdf";
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label={plan.title} onClick={onClose} data-plan-viewer>
      <div className="flex h-full max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-panel bg-white shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="truncate text-[14px] font-semibold text-[#10181a]">{plan.title}</p>
          <div className="flex items-center gap-1">
            <a href={plan.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-semibold text-[#114046] hover:bg-black/5"><ExternalLink className="h-3.5 w-3.5" /> Open</a>
            <button onClick={onClose} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full text-[#10181a] hover:bg-black/5"><X className="h-4 w-4" /></button>
          </div>
        </div>
        {pdf ? (
          <iframe src={plan.url} title={plan.title} className="min-h-0 w-full flex-1" />
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed storage link */}
            <img src={plan.url} alt={plan.title} className="max-h-full max-w-full object-contain" />
          </div>
        )}
      </div>
    </div>
  );
}
