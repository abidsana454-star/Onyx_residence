"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useNavigate } from "@/lib/router";
import { ChevronLeft, ChevronRight, Layers, MousePointerClick, X } from "lucide-react";
import type { Unit, UnitStatus } from "@/data/units";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { useElementSize } from "@/hooks/useElementSize";
import { StatusBadge, StatusDot } from "@/components/ui/StatusBadge";
import { formatPrice } from "@/components/units/UnitCard";
import { SelectedUnitChip } from "@/components/viewer/SelectedUnitChip";
import { UnitPlanMini } from "@/components/plan/UnitPlanMini";
import dynamic from "next/dynamic";
const House3D = dynamic(() => import("@/components/viewer/House3D").then((m) => m.House3D), { ssr: false });
import { FrameViewer } from "@/components/viewer/FrameViewer";
import { DEMO_VILLA_INTERIOR, InteriorDialog } from "@/components/villa/InteriorDialog";
import { RENDERED, TOWER, VILLA, VILLA_BLOCKS } from "@/data/projects";
import { ONYX_VILLA_ID } from "@/data/villa";
import { OnyxVillaMasterplan } from "@/views/OnyxVillaProject";
import { layoutBuildings } from "@/utils/house3d/layout";
import type { Tone } from "@/utils/house3d/HouseScene";
import MagnoliaMasterplan from "@/views/MagnoliaMasterplan";
import { ProjectsStrip, STRIP_OPEN_H, STRIP_CLOSED_H } from "@/components/projects/ProjectsStrip";
import { cn } from "@/utils/cn";
import { useExplorerSync, type MpView } from "@/store/explorerSync";
import { toArea } from "@/lib/format";

/* ------------------------------------------------------------------
   Stats
   ------------------------------------------------------------------ */
type Stats = { total: number; available: number; reserved: number; sold: number; minPrice: number | null };
type BStats = { building: Stats; floors: Record<number, Stats>; floorList: number[] };

function statsFor(list: Unit[]): Stats {
  const s: Stats = { total: list.length, available: 0, reserved: 0, sold: 0, minPrice: null };
  for (const u of list) {
    s[u.status]++;
    if (u.status !== "sold" && u.price) s.minPrice = s.minPrice === null ? u.price : Math.min(s.minPrice, u.price);
  }
  return s;
}
const floorTone = (s: Stats): UnitStatus => (s.available > 0 ? "available" : s.reserved > 0 ? "reserved" : "sold");

function buildStats(list: Unit[], buildings: string[]): Record<string, BStats> {
  return Object.fromEntries(
    buildings.map((b) => {
      const bu = list.filter((u) => u.building === b);
      const floorList = Array.from(new Set(bu.map((u) => u.floor))).sort((a, c) => a - c);
      const floors: Record<number, Stats> = {};
      for (const f of floorList) floors[f] = statsFor(bu.filter((u) => u.floor === f));
      return [b, { building: statsFor(bu), floors, floorList }];
    })
  );
}

type PanelLayout = "list" | "chips" | "row";
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

const POP_W = 272;

/* ------------------------------------------------------------------
   Page
   ------------------------------------------------------------------ */
function MasterplanPageInner() {
  const { units, activeProject, setPanelCollapsed, selectedBuilding, selectedFloor, selectBuilding, selectedId, setSelectedId } =
    useAppStore();
  const { t } = useI18n();
  const hotspots = activeProject.hotspots;
  const STATS = useMemo(() => buildStats(units, Array.from(new Set(hotspots.map((h) => h.building)))), [units, hotspots]);
  const specs = useMemo(() => layoutBuildings(hotspots, units, activeProject.floors), [hotspots, units, activeProject.floors]);
  const tones = useMemo(() => {
    const out: Record<string, Tone> = {};
    for (const [b, s] of Object.entries(STATS)) for (const f of s.floorList) out[`${b}:${f}`] = floorTone(s.floors[f]);
    return out;
  }, [STATS]);
  const available = useMemo(() => Object.fromEntries(Object.entries(STATS).map(([b, s]) => [b, s.building.available])), [STATS]);

  const [stripOpen, setStripOpen] = useState(true);
  const [wrapRef, size] = useElementSize<HTMLDivElement>();
  const [overlayRef, overlay] = useElementSize<HTMLDivElement>();

  const selUnit = units.find((u) => u.id === selectedId) ?? null;

  // Give the 3D view room: fold the projects bar while a building is open
  useEffect(() => {
    setStripOpen(!selectedBuilding);
  }, [selectedBuilding]);

  // Picking a unit in the list opens its building (+ floor) in 3D
  useEffect(() => {
    if (selUnit) selectBuilding(selUnit.building, selUnit.floor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && selectBuilding(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectBuilding]);

  /* ---------- Responsive layout decisions ---------- */
  const placement: "side" | "top" = size.w >= 760 ? "side" : "top";
  const panelW = Math.round(clamp(size.w * 0.3, 280, 380));
  const panelLayout: PanelLayout = placement === "side" ? (size.h >= 500 ? "list" : "chips") : size.h >= 400 ? "chips" : "row";
  // Buyer-facing page: the projects strip is an admin tool (see /projects), keep it off here.
  const showStrip = false;
  const stripH = showStrip ? (stripOpen ? STRIP_OPEN_H : STRIP_CLOSED_H) : 0;
  const legendH = placement === "side" ? 64 : 46;

  const handleFloor = (b: string, f: number) => {
    if (selectedBuilding === b && selectedFloor === f) selectBuilding(b, null);
    else selectBuilding(b, f);
    setPanelCollapsed(false);
  };
  const handleBuilding = (b: string | null) => {
    selectBuilding(b);
    if (b) setPanelCollapsed(false);
  };

  const canvasStyle: React.CSSProperties =
    placement === "side"
      ? { left: 0, top: 0, bottom: stripH, right: selectedBuilding ? panelW + 24 : 0 }
      : { left: 0, right: 0, bottom: 0, top: overlay.h > 0 ? overlay.h + 12 : 0 };

  const showHintTop = placement === "top" && !selectedBuilding && panelLayout !== "row";
  const selPopup = !!selectedBuilding;

  return (
    <div ref={wrapRef} className="bg-blueprint relative h-full w-full overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,var(--color-canvas)_100%)]" />

      <House3D
        className="absolute transition-[right,top,bottom] duration-500 ease-[var(--ease-out-expo)]"
        style={canvasStyle}
        projectKey={activeProject.id}
        buildings={specs}
        selectedBuilding={selectedBuilding}
        selectedFloor={selectedFloor}
        selectedUnitId={selectedId}
        tones={tones}
        available={available}
        controlsBottom={placement === "side" ? legendH + 14 : legendH + 8}
        onSelectBuilding={handleBuilding}
        onSelectFloor={handleFloor}
        onSelectUnit={(id) => setSelectedId(selectedId === id ? null : id)}
      />

      {/* Floor-plan popup ("Option A") docked top-left */}
      {selPopup && selectedBuilding && (
        <div
          className={cn("absolute z-30", placement === "side" ? "left-8 top-4" : "left-1/2 -translate-x-1/2")}
          style={placement === "side" ? { width: POP_W } : { bottom: legendH + 56, width: Math.min(POP_W + 24, size.w - 16) }}
          onClick={(e) => e.stopPropagation()}
        >
          <PlanPopup
            key={selectedBuilding}
            b={selectedBuilding}
            stats={STATS[selectedBuilding]}
            onFloor={(f) => selectBuilding(selectedBuilding, f)}
            onClose={() => selectBuilding(null)}
          />
        </div>
      )}

      {/* Overlay column: selected unit + building panel */}
      <div
        ref={overlayRef}
        className={cn(
          "absolute z-10 flex flex-col gap-2",
          placement === "side" ? "right-4 top-4 lg:right-6 lg:top-5" : "inset-x-2 top-2 sm:inset-x-3 sm:top-3"
        )}
        style={placement === "side" ? { width: panelW, maxHeight: `calc(100% - ${legendH + stripH + 24}px)` } : undefined}
      >
        <SelectedUnitChip className="shrink-0" />
        {selectedBuilding && STATS[selectedBuilding] ? (
          <BuildingPanel
            key={selectedBuilding}
            b={selectedBuilding}
            stats={STATS[selectedBuilding]}
            layout={panelLayout}
            selectedFloor={selectedFloor}
            onFloor={(f) => handleFloor(selectedBuilding, f)}
            onAllFloors={() => selectBuilding(selectedBuilding, null)}
            onClose={() => selectBuilding(null)}
          />
        ) : (
          showHintTop && <Hint className="self-center" />
        )}
      </div>

      {/* Legend */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 z-10 flex px-2 sm:px-3",
          placement === "side" ? "justify-center" : "bottom-2 justify-start sm:bottom-3"
        )}
        style={placement === "side" ? { bottom: stripH + 18 } : undefined}
      >
        <div className="pointer-events-auto flex max-w-full items-center gap-2.5 overflow-hidden rounded-full border border-line bg-surface/90 px-3 py-1.5 shadow-soft backdrop-blur sm:gap-3 lg:gap-4 lg:px-4 lg:py-2">
          {placement === "side" && !selectedBuilding && (
            <>
              <span className="flex items-center gap-2 whitespace-nowrap text-[12px] font-medium text-ink-600">
                <MousePointerClick className="h-4 w-4 text-accent-600" />
                {t("v3.hint")}
              </span>
              <span className="h-4 w-px shrink-0 bg-line" />
            </>
          )}
          {(["available", "reserved", "sold"] as UnitStatus[]).map((s) => (
            <span key={s} className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium text-ink-500 lg:text-[12px]">
              <StatusDot status={s} />
              {t(`list.${s}`)}
            </span>
          ))}
        </div>
      </div>

      {/* My Projects bar */}
      {showStrip && <ProjectsStrip open={stripOpen} onToggle={() => setStripOpen((v) => !v)} />}
    </div>
  );
}

/* ------------------------------------------------------------------
   Floor-plan popup (the "Option A" card from the design)
   ------------------------------------------------------------------ */
function PlanPopup({
  b,
  stats,
  onFloor,
  onClose,
}: {
  b: string;
  stats: BStats | undefined;
  onFloor: (f: number) => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { units, selectedId, setSelectedId, selectedFloor, selectBuilding } = useAppStore();
  const floors = stats?.floorList ?? [];

  const selUnit = units.find((u) => u.id === selectedId) ?? null;
  const floorNow = selectedFloor ?? (selUnit?.building === b ? selUnit.floor : floors[0]);
  const floorUnits = units.filter((u) => u.building === b && u.floor === floorNow).sort((x, y) => x.code.localeCompare(y.code));
  const shown =
    selUnit && selUnit.building === b && selUnit.floor === floorNow
      ? selUnit
      : (floorUnits.find((u) => u.status === "available") ?? floorUnits[0] ?? null);

  const idx = floors.indexOf(floorNow);
  const openPlan = () => {
    if (!shown) return;
    selectBuilding(b, shown.floor);
    setSelectedId(shown.id);
    navigate("/floor-plans");
  };

  return (
    <div className="animate-rise overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
        <h2 className="font-serif text-[24px] font-medium leading-tight text-ink-900">{t("pop.option", { b })}</h2>
        <button
          onClick={onClose}
          aria-label={t("pop.close")}
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-full text-ink-400 hover:bg-ink-50 hover:text-ink-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {shown ? (
        <>
          <div className="px-3">
            <button
              onClick={openPlan}
              aria-label={t("pop.openPlan")}
              className="bg-blueprint group relative flex h-[128px] w-full items-center justify-center overflow-hidden rounded-xl ring-1 ring-line transition-shadow hover:ring-accent-500"
            >
              <UnitPlanMini key={shown.id} unit={shown} className="animate-fade-in h-[114px] w-auto" />
              <span className="absolute bottom-1.5 left-1.5 rounded bg-surface/90 px-1.5 py-0.5 text-[10px] font-bold text-ink-500">
                {shown.orientation}
              </span>
              <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/85 px-2 py-0.5 text-[10px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                {t("pop.openPlan")}
              </span>
            </button>
          </div>

          <div className="px-4 pb-3 pt-2.5">
            {floorUnits.length > 1 && (
              <div className="mb-2 flex gap-1.5">
                {floorUnits.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => setSelectedId(shown.id === u.id && selectedId === u.id ? null : u.id)}
                    aria-pressed={shown.id === u.id}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                      shown.id === u.id ? "border-accent-500 bg-accent-600 text-white" : "border-line text-ink-600 hover:border-ink-300"
                    )}
                  >
                    <StatusDot status={u.status} className="h-1.5 w-1.5" />
                    {u.code}
                  </button>
                ))}
              </div>
            )}
            <p className="text-[13px] text-ink-500">
              {t("list.floor", { n: shown.floor })} · {t("list.rooms", { n: shown.rooms })}
            </p>
            <StatusBadge status={shown.status} className="mt-1.5" />
            <div className="mt-2 flex items-end justify-between gap-2">
              <p className="text-[12px] leading-snug text-ink-600">
                {t("pop.indoor", { a: toArea(shown.area) })}
                <br />
                {t("pop.terraceOf", { a: toArea(shown.terrace) })}
              </p>
              <p className="text-[18px] font-semibold tabular-nums text-ink-900">
                {shown.price ? formatPrice(shown.price, lang) : t("list.onRequest")}
              </p>
            </div>
          </div>
        </>
      ) : (
        <p className="px-4 pb-4 pt-1 text-[13px] text-ink-500">{t("pop.noUnits")}</p>
      )}

      {floors.length > 1 && (
        <div className="flex items-center justify-between gap-2 border-t border-line px-2 py-1.5">
          <button
            onClick={() => idx > 0 && onFloor(floors[idx - 1])}
            disabled={idx <= 0}
            aria-label={t("pop.prevFloor")}
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-600 hover:bg-ink-50 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-[12px] font-semibold tabular-nums text-ink-700">{t("list.floor", { n: floorNow })}</span>
          <button
            onClick={() => idx < floors.length - 1 && onFloor(floors[idx + 1])}
            disabled={idx >= floors.length - 1}
            aria-label={t("pop.nextFloor")}
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-600 hover:bg-ink-50 disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------
   Sub-components
   ------------------------------------------------------------------ */
function Hint({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <div
      className={cn(
        "flex animate-rise items-center gap-2 rounded-full bg-accent-600 px-4 py-2 text-center text-[12px] font-medium text-white shadow-lift",
        className
      )}
    >
      <MousePointerClick className="h-4 w-4 shrink-0 text-accent-400" />
      {t("mp.hint")}
    </div>
  );
}

type PanelProps = {
  b: string;
  stats: BStats;
  layout: PanelLayout;
  selectedFloor: number | null;
  onFloor: (f: number) => void;
  onAllFloors: () => void;
  onClose: () => void;
};

function FloorChip({ b, f, active, onClick, long }: { b: string; f: number; active: boolean; onClick: () => void; long?: boolean }) {
  const { t } = useI18n();
  const { units } = useAppStore();
  const fUnits = units.filter((u) => u.building === b && u.floor === f);
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${t("mp.building", { b })} · ${t("list.floor", { n: f })}`}
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 transition-colors",
        active ? "border-accent-500 bg-accent-100" : "border-line bg-surface hover:border-ink-300"
      )}
    >
      <span className={cn("text-[12px] font-semibold tabular-nums", active ? "text-accent-700" : "text-ink-900")}>
        {long ? t("list.floor", { n: f }) : t("mp.floorShort", { n: f })}
      </span>
      <span className="flex gap-0.5">
        {fUnits.map((u) => (
          <StatusDot key={u.id} status={u.status} className="h-1.5 w-1.5" />
        ))}
      </span>
    </button>
  );
}

function AllChip({ active, onClick }: { active: boolean; onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button
      onClick={onClick}
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[12px] font-semibold transition-colors",
        active ? "border-accent-500 bg-accent-600 text-white" : "border-line bg-surface text-ink-600 hover:border-ink-300"
      )}
    >
      {t("mp.allFloors")}
    </button>
  );
}

function CloseBtn({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button
      onClick={onClick}
      aria-label={t("mp.clear")}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-ink-50 hover:text-ink-800"
    >
      <X className="h-4 w-4" />
    </button>
  );
}

function AvailabilityBar({ s }: { s: Stats }) {
  return (
    <div className="flex h-1.5 overflow-hidden rounded-full bg-ink-100">
      <span className="bg-available" style={{ width: `${(s.available / (s.total || 1)) * 100}%` }} />
      <span className="bg-reserved" style={{ width: `${(s.reserved / (s.total || 1)) * 100}%` }} />
      <span className="bg-sold" style={{ width: `${(s.sold / (s.total || 1)) * 100}%` }} />
    </div>
  );
}

function BuildingPanel({ b, stats, layout, selectedFloor, onFloor, onAllFloors, onClose }: PanelProps) {
  const { t, lang } = useI18n();
  const { units } = useAppStore();
  const s = stats.building;
  const ascending = stats.floorList;
  const descending = [...ascending].reverse();

  /* ---- Single row: very short viewers (landscape phones) ---- */
  if (layout === "row") {
    return (
      <div className="flex animate-rise items-center gap-2 rounded-2xl border border-line bg-surface/95 py-1.5 pl-1.5 pr-1 shadow-lift backdrop-blur">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-500/15 font-display text-[15px] font-medium text-accent-300">
          {b}
        </span>
        <div className="no-scrollbar flex min-w-0 flex-1 touch-pan-x gap-1 overflow-x-auto">
          <AllChip active={selectedFloor === null} onClick={onAllFloors} />
          {ascending.map((f) => (
            <FloorChip key={f} b={b} f={f} active={selectedFloor === f} onClick={() => onFloor(f)} />
          ))}
        </div>
        <CloseBtn onClick={onClose} />
      </div>
    );
  }

  const header = (
    <div className="flex items-center gap-3 px-3 pb-2.5 pt-3 sm:px-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-500/15 font-display text-lg font-medium text-accent-300 lg:h-10 lg:w-10">
        {b}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-[17px] font-medium leading-tight tracking-tight text-ink-900 lg:text-[18px]">
          {t("mp.building", { b })}
        </p>
        <p className="truncate text-[12px] text-ink-500">
          {s.total} {t("mp.units")} · {ascending.length} {t("mp.floors").toLowerCase()}
          {s.minPrice !== null && (
            <>
              {" · "}
              {t("mp.from")} <span className="font-semibold text-ink-800">{formatPrice(s.minPrice, lang)}</span>
            </>
          )}
        </p>
      </div>
      <CloseBtn onClick={onClose} />
    </div>
  );

  /* ---- Chips: compact card with horizontal floor chips ---- */
  if (layout === "chips") {
    return (
      <div className="flex min-h-0 animate-rise flex-col overflow-hidden rounded-2xl border border-line bg-surface/95 shadow-lift backdrop-blur">
        {header}
        <div className="flex items-center gap-3 px-3 pb-2.5 sm:px-4">
          <div className="flex-1">
            <AvailabilityBar s={s} />
          </div>
          <span className="shrink-0 text-[11px] font-semibold text-available">{t("mp.availableOf", { a: s.available, n: s.total })}</span>
        </div>
        <div className="no-scrollbar flex touch-pan-x gap-1.5 overflow-x-auto border-t border-line px-3 py-2.5 sm:px-4">
          <AllChip active={selectedFloor === null} onClick={onAllFloors} />
          {ascending.map((f) => (
            <FloorChip key={f} b={b} f={f} active={selectedFloor === f} onClick={() => onFloor(f)} />
          ))}
        </div>
      </div>
    );
  }

  /* ---- List: full side panel (desktop / tablet landscape) ---- */
  return (
    <div className="flex min-h-0 animate-rise flex-col overflow-hidden rounded-2xl border border-line bg-surface/95 shadow-lift backdrop-blur">
      {header}
      <div className="px-4 pb-3">
        <AvailabilityBar s={s} />
        <p className="mt-1.5 text-[12px] font-medium text-available">{t("mp.availableOf", { a: s.available, n: s.total })}</p>
      </div>

      <div className="flex min-h-0 flex-col border-t border-line px-3 py-3">
        <div className="mb-2 flex shrink-0 items-center justify-between px-1">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">
            <Layers className="h-3.5 w-3.5" />
            {t("mp.floors")}
          </span>
          <AllChip active={selectedFloor === null} onClick={onAllFloors} />
        </div>

        <ul className="scrollbar-thin min-h-0 space-y-1 overflow-y-auto">
          {descending.map((f) => {
            const fs = stats.floors[f];
            const active = selectedFloor === f;
            const fUnits = units.filter((u) => u.building === b && u.floor === f);
            return (
              <li key={f}>
                <button
                  onClick={() => onFloor(f)}
                  aria-pressed={active}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-all",
                    active ? "border-accent-500 bg-accent-100" : "border-line bg-surface hover:border-ink-300"
                  )}
                >
                  <span className={cn("text-[13px] font-semibold tabular-nums", active ? "text-accent-700" : "text-ink-900")}>
                    {t("list.floor", { n: f })}
                  </span>
                  <span className="flex gap-1">
                    {fUnits.map((u) => (
                      <StatusDot key={u.id} status={u.status} />
                    ))}
                  </span>
                  <span className="ml-auto truncate text-[12px] text-ink-500">
                    {fs.available ? t("mp.availableOf", { a: fs.available, n: fs.total }) : t("mp.soldOut")}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Rendered building (from the client's GLB) — VELMY-style turntable with clickable floors. */
function RenderView({ cfg }: { cfg: (typeof RENDERED)[number] }) {
  const { units, selectedBuilding, selectedFloor, selectBuilding, selectedId, setSelectedId, setPanelCollapsed } = useAppStore();
  const locate = useExplorerSync((s) => s.locate);
  const navigate = useNavigate();
  const villa = cfg.code === VILLA.code;
  // a villa is one home over both floors: clicking any villa floor shows all villa plans (list = whole building)
  const [villaFloor, setVillaFloor] = useState<number | null>(null);
  const count = units.filter((u) => u.building === cfg.code).length;
  const inRender = selectedBuilding === cfg.code || (villa && VILLA_BLOCKS.some((b) => b.code === selectedBuilding));
  const [interior, setInterior] = useState(false);
  return (
    <>
      {interior && <InteriorDialog title="Onyx Villa" shots={DEMO_VILLA_INTERIOR} onClose={() => setInterior(false)} />}
      <FrameViewer
        onInterior={villa ? () => setInterior(true) : undefined}
        key={cfg.code}
        base={cfg.renders}
        building={cfg.code}
        units={units}
        selectedBuilding={inRender ? selectedBuilding : null}
        selectedFloor={!inRender ? null : selectedBuilding === VILLA.code ? villaFloor : selectedFloor}
        onSelectFloor={(f) => selectBuilding(f == null ? null : cfg.code, f)}
        onSelect={(b, f) => {
          if (b === VILLA.code) {
            setVillaFloor(f);
            selectBuilding(VILLA.code, null);
          } else selectBuilding(b, f);
        }}
        onSelectUnit={(id) => {
          setSelectedId(id);
          setPanelCollapsed(false);
        }}
        onOpenFloorPlan={(f, b) => {
          if (b === VILLA.code) return navigate("/villa-plans");
          selectBuilding(b, f);
          navigate("/floor-plans");
        }}
        locate={locate}
        selectedUnitId={selectedId}
        unitFloor={villa ? () => 1 : undefined}
        floorLabel={villa ? () => `${count} villa plans` : undefined}
        openLabel={villa ? "View all plans" : undefined}
      />
    </>
  );
}

const VIEWS: [MpView, string][] = [
  ["villa", "Villa"],
  ["tower", "Tower"],
  ["site", "3D Site"],
];

export default function MasterplanPage() {
  const { units, unitsLoading, activeProject } = useAppStore();
  // view lives in the list ↔ viewer sync store, so the 👁 on a card can switch it (day 86)
  const view = useExplorerSync((s) => s.mpView);
  const choose = useExplorerSync((s) => s.setMpView);
  const locate = useExplorerSync((s) => s.locate);
  const { selectBuilding, setSelectedId } = useAppStore();
  // 👁 locate: select the unit's building / floor / unit here. A layout effect runs before the viewers' own effects,
  // so the facade / 3D site see the selection when they turn the camera.
  useLayoutEffect(() => {
    if (!locate) return;
    selectBuilding(locate.building, locate.floor);
    setSelectedId(locate.unitId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locate?.nonce]);
  if (unitsLoading) return null;
  // Magnolia Trace (bundled): the real site plan with every home on it
  if (activeProject.id === ONYX_VILLA_ID) return <OnyxVillaMasterplan />;
  if (activeProject.bundled) return <MagnoliaMasterplan />;
  // Only the built-in project has rendered buildings; custom projects use the 3D site view.
  const current: MpView = activeProject.builtin ? view : "site";
  const rendered = current === "tower" ? TOWER : current === "villa" ? VILLA : null;
  return (
    <div className="relative h-full w-full">
      {rendered ? <RenderView cfg={rendered} /> : <MasterplanPageInner key={`${activeProject.id}-${units.length}`} />}
      {activeProject.builtin && (
        <div
          className="glass absolute right-4 top-4 z-40 flex gap-1 rounded-full p-1 shadow-soft"
          role="tablist"
          aria-label="Masterplan view"
        >
          {VIEWS.map(([v, label]) => (
            <button
              key={v}
              role="tab"
              aria-selected={current === v}
              onClick={() => choose(v)}
              className={cn(
                "rounded-full px-4 py-1.5 text-[12px] font-semibold transition-colors",
                current === v ? "bg-accent-600 text-white" : "text-ink-600 hover:text-ink-950"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
