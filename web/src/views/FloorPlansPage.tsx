"use client";

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@/lib/router";
import { ChevronDown, ChevronUp, Compass, Heart, Layers, Mail, Map as MapIcon, MousePointerClick, FileText, Minus, Plus, RotateCcw } from "lucide-react";
import type { Unit, UnitStatus } from "@/data/units";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { useElementSize } from "@/hooks/useElementSize";
import { usePanZoom } from "@/hooks/usePanZoom";
import { SvgFloorPlan, loadCadPlan } from "@/components/plan/SvgFloorPlan";
import { StatusBadge, StatusDot } from "@/components/ui/StatusBadge";
import { formatPrice } from "@/components/units/UnitCard";
import { cn } from "@/utils/cn";
import { LeadDialog } from "@/components/leads/LeadForm";
import { Link } from "@/lib/router";
import { rememberListForBack } from "@/components/unit/BackToUnits";
import { unitPageHref } from "@/lib/unitDetail";
import { layoutRooms, UW, UH, type Room } from "@/utils/planLayout";
import { formatArea, formatRate } from "@/lib/format";
import MagnoliaFloorPlans from "@/views/MagnoliaFloorPlans";
import { ONYX_VILLA_ID } from "@/data/villa";
import { OnyxVillaFloorPlans } from "@/views/OnyxVillaProject";


/* ---------------- Plan geometry ---------------- */
const VB = { w: 800, h: 440 };
const PY = 50; // plate top
const SLOTS = [
  { x: 40, mirror: false },
  { x: 440, mirror: true },
];
const CORE = { x: 360, y: PY, w: 80, h: UH };
const TERR_H = 56;

const STATUS_FILL: Record<UnitStatus, string> = { available: "#123a2f", reserved: "#3b2d12", sold: "#3d1d21" };
const STATUS_STROKE: Record<UnitStatus, string> = { available: "#34D399", reserved: "#F5B942", sold: "#F87171" };

/* ---------------- Page ---------------- */
function FloorPlansPageInner() {
  const { units } = useAppStore();
  // villas have their own plans page (/villa-plans)
  const BUILDINGS = useMemo(() => Array.from(new Set(units.filter((u) => u.building !== "V").map((u) => u.building))).sort(), [units]);
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { selectedId, setSelectedId, selectedBuilding, selectedFloor, selectBuilding, isFavorite, toggleFavorite } = useAppStore();
  const selUnit = units.find((u) => u.id === selectedId) ?? null;

  const [view, setView] = useState<{ b: string; f: number }>(() =>
    selUnit && selUnit.building !== "V" ? { b: selUnit.building, f: selUnit.floor } : { b: selectedBuilding && selectedBuilding !== "V" ? selectedBuilding : BUILDINGS[0] ?? "A", f: selectedFloor ?? 1 }
  );
  const [hoverId, setHoverId] = useState<string | null>(null);
  // floors of the building being viewed (buildings have different heights, e.g. the 33-floor tower)
  const FLOORS = useMemo(() => {
    const max = Math.max(1, ...units.filter((u) => u.building === view.b).map((u) => u.floor));
    return Array.from({ length: max }, (_, i) => i + 1);
  }, [units, view.b]);

  // Follow unit selection from the list / dashboard
  useEffect(() => {
    if (selUnit && selUnit.building !== "V") setView({ b: selUnit.building, f: selUnit.floor });
  }, [selUnit]);
  // Follow building/floor picked on the masterplan or dashboard
  useEffect(() => {
    if (selectedBuilding && selectedBuilding !== "V") setView((v) => ({ b: selectedBuilding, f: selectedFloor ?? v.f }));
  }, [selectedBuilding, selectedFloor]);

  const go = (b: string, f: number) => {
    setView({ b, f });
    selectBuilding(b, f);
    if (selUnit && (selUnit.building !== b || selUnit.floor !== f)) setSelectedId(null);
  };

  const floorUnits = useMemo(
    () => units.filter((u) => u.building === view.b && u.floor === view.f).sort((a, b) => a.code.localeCompare(b.code)),
    [view]
  );
  const active = selUnit && selUnit.building === view.b && selUnit.floor === view.f ? selUnit : null;

  const [planRef, planSize] = useElementSize<HTMLDivElement>();
  const scale = Math.min(planSize.w / VB.w, planSize.h / VB.h) || 0.5;
  // a CAD-exported SVG for this floor (web/public/floor-plans/<BUILDING>-<FLOOR>.svg, see docs/cad-svg-standard.md) replaces the generated plan
  const [cad, setCad] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setCad(null);
    loadCadPlan(`/floor-plans/${view.b}-${view.f}.svg`).then((m) => live && setCad(m));
    return () => { live = false; };
  }, [view.b, view.f]);
  // 1st click selects a unit, a click on the selected unit opens its page
  const pickUnit = (u: Unit) => {
    if (active?.id !== u.id) return setSelectedId(u.id);
    const href = unitPageHref(u);
    if (href) { rememberListForBack(); navigate(href); }
  };
  const pz = usePanZoom(planSize);
  // a new floor / building always starts un-zoomed
  useEffect(() => pz.reset(), [view.b, view.f]); // eslint-disable-line react-hooks/exhaustive-deps
  const floorIdx = FLOORS.indexOf(view.f);
  const goFloor = (step: 1 | -1) => {
    const n = FLOORS[floorIdx + step];
    if (n !== undefined) go(view.b, n);
  };
  // ↑ / ↓ = next / previous floor (not while typing in a field)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "ArrowUp") { e.preventDefault(); goFloor(1); }
      else if (e.key === "ArrowDown") { e.preventDefault(); goFloor(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }); // re-bound every render on purpose: goFloor closes over the current floor
  const showRoomLabels = scale >= 0.62;
  const labelSize = Math.min(11 / scale, 15);
  const codeSize = Math.min(Math.max(14 / scale, 22), 44);

  return (
    <div className="@container scrollbar-thin h-full overflow-y-auto overscroll-contain bg-canvas">
      <div className="flex min-h-full flex-col gap-3 p-3 @md:p-4 @5xl:grid @5xl:h-full @5xl:min-h-0 @5xl:grid-cols-[200px_minmax(0,1fr)_300px] @5xl:gap-4 @5xl:p-5 @7xl:grid-cols-[230px_minmax(0,1fr)_340px] @7xl:gap-5 @7xl:p-6">
        {/* ---------- Navigator ---------- */}
        <nav aria-label={t("fp.floor")} className="flex min-w-0 flex-col gap-3 @5xl:min-h-0">
          <div>
            <p className="mb-2 hidden text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400 @5xl:block">{t("fp.building")}</p>
            <div className="flex gap-1 rounded-full bg-surface p-1 ring-1 ring-line">
              {BUILDINGS.map((b) => (
                <button
                  key={b}
                  onClick={() => go(b, view.f)}
                  aria-pressed={view.b === b}
                  className={cn(
                    "flex-1 rounded-full py-1.5 text-[13px] font-semibold transition-colors",
                    view.b === b ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900"
                  )}
                >
                  <span className="@5xl:hidden">{t("mp.building", { b })}</span>
                  <span className="hidden @5xl:inline">{b}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="min-w-0 @5xl:flex @5xl:min-h-0 @5xl:flex-1 @5xl:flex-col">
            <p className="mb-2 hidden items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400 @5xl:flex">
              <Layers className="h-3.5 w-3.5" /> {t("mp.floors")}
            </p>
            <ul className="no-scrollbar -mx-3 flex touch-pan-x gap-1.5 overflow-x-auto px-3 @md:-mx-4 @md:px-4 @5xl:mx-0 @5xl:min-h-0 @5xl:flex-col @5xl:overflow-y-auto @5xl:px-0">
              {[...FLOORS].reverse().map((f) => {
                const list = units.filter((u) => u.building === view.b && u.floor === f);
                const avail = list.filter((u) => u.status === "available").length;
                const on = view.f === f;
                return (
                  <li key={f} className="shrink-0 @5xl:shrink">
                    <button
                      onClick={() => go(view.b, f)}
                      aria-pressed={on}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-full border px-3 py-1.5 text-left transition-colors @5xl:rounded-xl @5xl:py-2.5",
                        on ? "border-accent-500 bg-accent-100" : "border-line bg-surface hover:border-ink-300"
                      )}
                    >
                      <span className={cn("text-[13px] font-semibold tabular-nums", on ? "text-accent-700" : "text-ink-900")}>
                        <span className="@5xl:hidden">{t("mp.floorShort", { n: f })}</span>
                        <span className="hidden @5xl:inline">{t("list.floor", { n: f })}</span>
                      </span>
                      <span className="flex gap-0.5">
                        {list.map((u) => (
                          <StatusDot key={u.id} status={u.status} className="h-1.5 w-1.5 @5xl:h-2 @5xl:w-2" />
                        ))}
                      </span>
                      <span className="ml-auto hidden text-[11px] text-ink-400 @5xl:inline">{avail}/{list.length}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        {/* ---------- Plan ---------- */}
        <section className="relative flex min-w-0 flex-col overflow-hidden rounded-panel border border-line bg-surface shadow-soft @5xl:min-h-0">
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="min-w-0">
              <h1 className="truncate font-serif text-[22px] font-medium leading-tight text-ink-900 @3xl:text-[24px]">
                {t("mp.building", { b: view.b })} · {t("list.floor", { n: view.f })}
              </h1>
              <p className="text-[12px] text-ink-500">
                {floorUnits.length} {t("mp.units")} · {t("mp.availableOf", { a: floorUnits.filter((u) => u.status === "available").length, n: floorUnits.length })}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1" role="group" aria-label={t("fp.floor")}>
              <button
                onClick={() => goFloor(-1)}
                disabled={floorIdx <= 0}
                aria-label={t("fp.prevFloor")}
                title={`${t("fp.prevFloor")} (↓)`}
                data-floor-step="prev"
                className="grid h-8 w-8 place-items-center rounded-full border border-line text-ink-700 transition-colors hover:border-ink-300 hover:text-ink-900 disabled:opacity-35"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
              <button
                onClick={() => goFloor(1)}
                disabled={floorIdx >= FLOORS.length - 1}
                aria-label={t("fp.nextFloor")}
                title={`${t("fp.nextFloor")} (↑)`}
                data-floor-step="next"
                className="grid h-8 w-8 place-items-center rounded-full border border-line text-ink-700 transition-colors hover:border-ink-300 hover:text-ink-900 disabled:opacity-35"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
            </div>
            <button
              onClick={() => {
                selectBuilding(view.b, view.f);
                navigate("/masterplan");
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-ink-300 hover:text-ink-900"
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span className="hidden @md:inline">{t("fp.masterplan")}</span>
            </button>
          </header>

          <div ref={planRef} className="bg-blueprint relative aspect-[800/440] w-full overflow-hidden @5xl:aspect-auto @5xl:min-h-0 @5xl:flex-1">
           <div
              ref={pz.ref}
              {...pz.handlers}
              data-plan-viewport
              data-zoom={pz.t.k.toFixed(2)}
              className={cn("absolute inset-0 select-none", pz.zoomed ? "cursor-grab touch-none active:cursor-grabbing" : "touch-pan-y")}
            >
             <div className="absolute inset-0" style={pz.style}>
            {cad ? (
              <SvgFloorPlan markup={cad} units={floorUnits} selectedId={active?.id ?? null} onSelect={pickUnit} className="animate-fade-in" />
            ) : (
            <svg
              key={`${view.b}-${view.f}`}
              viewBox={`0 0 ${VB.w} ${VB.h}`}
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 h-full w-full animate-fade-in touch-manipulation select-none p-2 @3xl:p-4 @7xl:p-8"
              role="img"
              aria-label={`${t("mp.building", { b: view.b })} · ${t("list.floor", { n: view.f })}`}
              onClick={() => setSelectedId(null)}
            >
              <defs>
                <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="8" stroke="#C9473F" strokeOpacity="0.18" strokeWidth="3" />
                </pattern>
              </defs>

              {/* Entrance */}
              <g pointerEvents="none">
                <path d={`M${CORE.x + CORE.w / 2} 14 v22`} stroke="#1E6BE6" strokeWidth="2" />
                <path d={`M${CORE.x + CORE.w / 2 - 6} 30 l6 8 l6 -8`} fill="none" stroke="#1E6BE6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <text x={CORE.x + CORE.w / 2 + 10} y={26} fontSize={11} fontWeight={600} fill="#9dd0d6" fontFamily="var(--font-inter), Inter, sans-serif" letterSpacing="0.06em">
                  {t("fp.entrance").toUpperCase()}
                </text>
              </g>

              {/* Plate shadow */}
              <rect x={44} y={PY + 6} width={720} height={UH} rx={4} fill="#eef2f8" opacity={0.06} />

              {/* Core */}
              <g pointerEvents="none">
                <rect x={CORE.x} y={CORE.y} width={CORE.w} height={CORE.h} fill="#1f273b" stroke="#5f6b82" strokeWidth={2} />
                {Array.from({ length: 9 }, (_, i) => (
                  <line key={i} x1={CORE.x + 10} x2={CORE.x + 70} y1={CORE.y + 20 + i * 12} y2={CORE.y + 20 + i * 12} stroke="#465069" strokeWidth={1.2} />
                ))}
                <rect x={CORE.x + 16} y={CORE.y + 150} width={48} height={48} fill="#151c2e" stroke="#5f6b82" />
                <path d={`M${CORE.x + 16} ${CORE.y + 150} l48 48 M${CORE.x + 64} ${CORE.y + 150} l-48 48`} stroke="#465069" />
                {showRoomLabels && (
                  <text x={CORE.x + CORE.w / 2} y={CORE.y + 228} textAnchor="middle" fontSize={Math.min(labelSize, 11)} fill="#97a3b8" fontFamily="var(--font-inter), Inter, sans-serif" fontWeight={600}>
                    {t("fp.core").split(" ")[0]}
                  </text>
                )}
              </g>

              {/* Units */}
              {SLOTS.map((slot, idx) => {
                const u = floorUnits[idx];
                if (!u) return null;
                return (
                  <UnitShape
                    key={u.id}
                    u={u}
                    x={slot.x}
                    mirror={slot.mirror}
                    selected={active?.id === u.id}
                    hovered={hoverId === u.id}
                    dimmed={!!active && active.id !== u.id}
                    showLabels={showRoomLabels}
                    labelSize={labelSize}
                    codeSize={codeSize}
                    onHover={setHoverId}
                    onSelect={() => pickUnit(u)}
                  />
                );
              })}

              {/* Compass */}
              <g transform={`translate(${VB.w - 30} 26)`} pointerEvents="none">
                <circle r={14} fill="#0d1526" stroke="#2f3850" />
                <path d="M0 -9 L3.5 2 L0 0 L-3.5 2 Z" fill="#eef2f8" />
                <text y={11} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#7A8CA3" fontFamily="var(--font-inter), Inter, sans-serif">N</text>
              </g>
            </svg>
            )}
             </div>
           </div>

            {/* zoom controls (pinch, wheel and drag work too) */}
            <div className="absolute bottom-2 right-2 z-10 flex flex-col overflow-hidden rounded-xl border border-white/15 bg-black/70 text-white shadow-lg backdrop-blur">
              <button onClick={() => pz.zoomBy(1.4)} aria-label={t("fp.zoomIn")} className="grid h-9 w-9 place-items-center hover:bg-white/10"><Plus className="h-4 w-4" /></button>
              <button onClick={() => pz.zoomBy(1 / 1.4)} aria-label={t("fp.zoomOut")} className="grid h-9 w-9 place-items-center border-t border-white/10 hover:bg-white/10"><Minus className="h-4 w-4" /></button>
              <button onClick={pz.reset} disabled={!pz.zoomed} aria-label={t("fp.zoomReset")} className="grid h-9 w-9 place-items-center border-t border-white/10 hover:bg-white/10 disabled:opacity-35"><RotateCcw className="h-3.5 w-3.5" /></button>
            </div>

            {!active && (
              <div className="pointer-events-none absolute bottom-2 left-1/2 hidden -translate-x-1/2 items-center gap-2 rounded-full bg-black/90 px-3 py-1.5 text-[11px] font-medium text-white shadow-lift @md:flex">
                <MousePointerClick className="h-3.5 w-3.5 text-accent-400" />
                {t("fp.select")}
              </div>
            )}
          </div>
        </section>

        {/* ---------- Details ---------- */}
        <aside className="flex min-w-0 flex-col gap-3 @5xl:min-h-0 @5xl:overflow-y-auto">
          {active ? (
            <UnitDetails
              u={active}
              fav={isFavorite(active.id)}
              onFav={() => toggleFavorite(active.id)}
              t={t}
              lang={lang}
            />
          ) : (
            <div className="flex flex-col items-center rounded-panel border border-dashed border-ink-200 bg-surface/60 px-5 py-8 text-center">
              <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-accent-100 text-accent-700">
                <MousePointerClick className="h-5 w-5" />
              </span>
              <p className="text-[13px] text-ink-500">{t("fp.select")}</p>
            </div>
          )}

          <div className="rounded-panel border border-line bg-surface p-3 shadow-soft">
            <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">{t("fp.onFloor")}</p>
            <ul className="space-y-1.5">
              {floorUnits.map((u) => (
                <li key={u.id}>
                  <button
                    onClick={() => setSelectedId(active?.id === u.id ? null : u.id)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setHoverId(u.id)}
                    onPointerLeave={() => setHoverId(null)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                      active?.id === u.id ? "border-accent-500 ring-1 ring-accent-500" : "border-line hover:border-ink-300"
                    )}
                  >
                    <StatusDot status={u.status} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-ink-900">{u.code}</p>
                      <p className="truncate text-[12px] text-ink-500">{t("list.rooms", { n: u.rooms })} · {formatArea(u.area)}</p>
                    </div>
                    <span className={cn("shrink-0 text-[13px] font-semibold tabular-nums", u.price ? "text-ink-900" : "text-ink-400")}>
                      {u.price ? formatPrice(u.price, lang) : t("list.sold")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ---------------- Unit shape (SVG) ---------------- */
function UnitShape({
  u, x, mirror, selected, hovered, dimmed, showLabels, labelSize, codeSize, onHover, onSelect,
}: {
  u: Unit; x: number; mirror: boolean; selected: boolean; hovered: boolean; dimmed: boolean;
  showLabels: boolean; labelSize: number; codeSize: number;
  onHover: (id: string | null) => void; onSelect: () => void;
}) {
  const { t } = useI18n();
  const rooms = layoutRooms(u.rooms);
  const X = (lx: number, lw = 0) => (mirror ? x + (UW - lx - lw) : x + lx);
  const living = rooms.find((r) => r.key === "living")!;
  const lcx = X(living.x, living.w) + living.w / 2;
  const lcy = PY + living.y + living.h / 2;
  const sold = u.status === "sold";
  const stroke = selected ? "#1E6BE6" : hovered ? "#d6dde8" : "#97a3b8";

  const roomName = (r: Room) =>
    r.key === "bedroom" ? `${t("fp.bedroom")}${u.rooms > 2 ? ` ${r.n}` : ""}` : t(`fp.${r.key}` as const);

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${u.code} · ${t(`list.${u.status}`)}`}
      aria-pressed={selected}
      className="cursor-pointer outline-none transition-opacity duration-300 [&:focus-visible>.unit-outline]:stroke-[#3B8BF0]"
      opacity={dimmed ? 0.55 : 1}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(u.id)}
      onPointerLeave={() => onHover(null)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      {/* Terrace */}
      <rect x={x + 16} y={PY + UH} width={UW - 32} height={TERR_H} fill="#142a50" stroke="#3B8BF0" strokeWidth={1.2} strokeDasharray="4 3" />
      {showLabels && (
        <text x={x + UW / 2} y={PY + UH + TERR_H / 2 + 4} textAnchor="middle" fontSize={labelSize} fill="#9dd0d6" fontFamily="var(--font-inter), Inter, sans-serif" fontWeight={500}>
          {t("fp.terrace")} · {formatArea(u.terrace)}
        </text>
      )}

      {/* Unit base */}
      <rect x={x} y={PY} width={UW} height={UH} fill={selected ? "#16336a" : hovered ? "#1f2a40" : STATUS_FILL[u.status]} className="transition-colors duration-300" />
      {sold && <rect x={x} y={PY} width={UW} height={UH} fill="url(#hatch)" />}

      {/* Rooms */}
      {rooms.map((r, i) => {
        const rx = X(r.x, r.w);
        const ry = PY + r.y;
        const m2 = Math.round((u.area * r.w * r.h) / (UW * UH));
        const touchesTop = r.y === 0;
        const touchesBottom = Math.round(r.y + r.h) === UH;
        return (
          <g key={i}>
            <rect x={rx} y={ry} width={r.w} height={r.h} fill={r.key === "bath" ? "#9dd0d6" : "transparent"} fillOpacity={0.08} stroke="#5f6b82" strokeWidth={1.4} />
            {touchesTop && <line x1={rx + r.w * 0.25} x2={rx + r.w * 0.75} y1={ry} y2={ry} stroke="#3B8BF0" strokeWidth={4} />}
            {touchesBottom && <line x1={rx + r.w * 0.2} x2={rx + r.w * 0.8} y1={ry + r.h} y2={ry + r.h} stroke="#3B8BF0" strokeWidth={4} />}
            {r.key === "bath" && (
              <rect x={rx + 10} y={ry + 10} width={Math.min(r.w - 20, 34)} height={Math.min(r.h - 20, 60)} rx={10} fill="none" stroke="#465069" />
            )}
            {showLabels && r.key !== "living" && (
              <text x={rx + r.w / 2} y={ry + r.h / 2 + (r.key === "bath" ? 18 : 0)} textAnchor="middle" fontFamily="var(--font-inter), Inter, sans-serif" pointerEvents="none">
                <tspan fontSize={labelSize} fontWeight={600} fill="#d6dde8">{roomName(r)}</tspan>
                <tspan x={rx + r.w / 2} dy={labelSize * 1.25} fontSize={labelSize * 0.9} fill="#7d899f">{formatArea(m2)}</tspan>
              </text>
            )}
          </g>
        );
      })}

      {/* Outline */}
      <rect className="unit-outline transition-colors" x={x} y={PY} width={UW} height={UH} fill="none" stroke={stroke} strokeWidth={selected ? 5 : 3.5} />

      {/* Code + status label in living room */}
      <g pointerEvents="none">
        <text x={lcx} y={lcy - (showLabels ? codeSize * 0.15 : -codeSize * 0.3)} textAnchor="middle" fontSize={codeSize} fontWeight={700} fill="#eef2f8" fontFamily="var(--font-inter), Inter, sans-serif" letterSpacing="-0.02em">
          {u.code}
        </text>
        {showLabels && (
          <text x={lcx} y={lcy + codeSize * 0.75} textAnchor="middle" fontSize={labelSize} fill="#97a3b8" fontFamily="var(--font-inter), Inter, sans-serif">
            {t("fp.living")} · {formatArea(Math.round((u.area * living.w * living.h) / (UW * UH)))}
          </text>
        )}
        <circle cx={X(UW - 24)} cy={PY + UH - 22} r={8} fill={STATUS_STROKE[u.status]} stroke="#fff" strokeWidth={2} />
      </g>
    </g>
  );
}

/* ---------------- Details card ---------------- */
function UnitDetails({ u, fav, onFav, t, lang }: { u: Unit; fav: boolean; onFav: () => void; t: ReturnType<typeof useI18n>["t"]; lang: ReturnType<typeof useI18n>["lang"] }) {
  const [enquire, setEnquire] = useState(false);
  const rooms = layoutRooms(u.rooms);
  const stats: [string, string][] = [
    [t("fp.rooms"), String(u.rooms)],
    [t("fp.area"), `${formatArea(u.area)}`],
    [t("fp.terrace"), `${formatArea(u.terrace)}`],
    [t("fp.orientation"), u.orientation],
    [t("fp.pricePerSqm"), u.price ? formatRate(u.price / u.area) : "—"],
    [t("list.floor", { n: "" }).trim(), String(u.floor)],
  ];

  return (
    <div key={u.id} className="animate-rise overflow-hidden rounded-panel border border-line bg-surface shadow-lift">
      <div className="bg-gradient-to-br from-[#173238] to-[#0d1526] px-4 pb-4 pt-4 text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-300">{t("mp.building", { b: u.building })}</p>
            <p className="mt-1 font-display text-[28px] font-medium leading-none tracking-tight">{u.code}</p>
          </div>
          <StatusBadge status={u.status} className="shrink-0 bg-black/30" />
        </div>
        <p className={cn("mt-3 text-[22px] font-semibold tabular-nums", !u.price && "text-ink-300")}>
          {u.price ? formatPrice(u.price, lang) : t("list.onRequest")}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-px bg-line">
        {stats.map(([k, v]) => (
          <div key={k} className="bg-surface px-4 py-2.5">
            <dt className="text-[11px] text-ink-400">{k}</dt>
            <dd className="mt-0.5 flex items-center gap-1 text-[14px] font-semibold text-ink-900">
              {k === t("fp.orientation") && <Compass className="h-3.5 w-3.5 text-accent-600" />}
              {v}
            </dd>
          </div>
        ))}
      </dl>

      <div className="border-t border-line px-4 py-3">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">{t("fp.schedule")}</p>
        <ul className="space-y-1">
          {rooms.map((r, i) => (
            <li key={i} className="flex items-center justify-between text-[13px]">
              <span className="text-ink-600">
                {r.key === "bedroom" ? `${t("fp.bedroom")}${u.rooms > 2 ? ` ${r.n}` : ""}` : t(`fp.${r.key}` as const)}
              </span>
              <span className="font-medium tabular-nums text-ink-900">{formatArea(Math.round((u.area * r.w * r.h) / (UW * UH)))}</span>
            </li>
          ))}
          <li className="flex items-center justify-between text-[13px]">
            <span className="text-accent-700">{t("fp.terrace")}</span>
            <span className="font-medium tabular-nums text-accent-700">{formatArea(u.terrace)}</span>
          </li>
        </ul>
      </div>

      <div className="flex gap-2 border-t border-line p-3">
        <button
          onClick={onFav}
          aria-pressed={fav}
          className={cn(
            "inline-flex flex-1 items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-[13px] font-semibold transition-colors",
            fav ? "border-accent-500 bg-accent-100 text-accent-700" : "border-line text-ink-800 hover:border-ink-300"
          )}
        >
          <Heart className={cn("h-4 w-4", fav && "fill-current")} />
          {fav ? t("fp.saved") : t("fp.save")}
        </button>
        <button
          disabled={u.status === "sold"}
          onClick={() => setEnquire(true)}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-accent-600 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-accent-700 disabled:opacity-40"
        >
          <Mail className="h-4 w-4" />
          {t("fp.enquire")}
        </button>
      </div>
      {unitPageHref(u) && (
        <div className="border-t border-line px-3 pb-3 pt-2">
          <Link
            to={unitPageHref(u)!}
            data-unit-page-link
            onClick={rememberListForBack}
            className="flex items-center justify-center gap-2 rounded-full border border-accent-500/50 px-4 py-2.5 text-[13px] font-semibold text-accent-300 transition-colors hover:bg-accent-500/10"
          >
            <FileText className="h-4 w-4" /> Full unit page · plan, key plans, share
          </Link>
        </div>
      )}
      <LeadDialog open={enquire} onClose={() => setEnquire(false)} unitId={u.id} unitCode={u.code} />
    </div>
  );
}

export default function FloorPlansPage() {
  const { units, unitsLoading, activeProject } = useAppStore();
  if (unitsLoading) return null;
  if (activeProject.id === ONYX_VILLA_ID) return <OnyxVillaFloorPlans />;
  if (activeProject.bundled) return <MagnoliaFloorPlans />;
  return <FloorPlansPageInner key={units.length} />;
}
