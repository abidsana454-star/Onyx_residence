"use client";
/* eslint-disable @next/next/no-img-element -- pre-sized stills */

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Download, MessageCircle, SlidersHorizontal, X } from "lucide-react";
import type { Unit } from "@/data/units";
import { formatPrice } from "@/lib/format";
import { track } from "@/lib/analytics";
import { API_URL } from "@/lib/auth";
import { UnitPlanSvg } from "@/components/home/UnitPlanSvg";
import { cn } from "@/utils/cn";

const STATUS: Record<Unit["status"], string> = { available: "Available", reserved: "Reserved", sold: "Sold" };
const DOT: Record<Unit["status"], string> = { available: "bg-emerald-400", reserved: "bg-amber-400", sold: "bg-rose-400" };
type Filters = { price: [number, number]; size: [number, number]; rooms: number[]; building: string; onlyFree: boolean };
export type ExplorerProps = { units: Unit[]; showPrices: boolean; projectSlug: string; projectName: string; noun: string; stills: string[]; whatsapp: string; whatsappText: string };

/** Ask the Contact section to prefill its message (Book now / Enquire from a home). */
export function prefillContact(message: string, mode: "call" | "visit" = "visit") {
  window.dispatchEvent(new CustomEvent("onyx:contact", { detail: { message, mode } }));
  document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
}

/**
 * Explorer — filters + list on the left, a large building view on the right (the chosen home glows on its floor),
 * and a detail panel with specs, price, plan / building / exterior views, brochure PDF and contact buttons.
 * On phones the filters live in a bottom sheet.
 */
export function Explorer({ units, showPrices, projectSlug, projectName, noun, stills, whatsapp, whatsappText }: ExplorerProps) {
  const bounds = useMemo(() => {
    const prices = units.map((u) => u.price ?? 0).filter(Boolean);
    const sizes = units.map((u) => u.area);
    return { p: [Math.floor(Math.min(...prices) / 1e4) * 1e4, Math.ceil(Math.max(...prices) / 1e4) * 1e4] as [number, number], s: [Math.floor(Math.min(...sizes)), Math.ceil(Math.max(...sizes))] as [number, number] };
  }, [units]);
  const buildings = useMemo(() => [...new Set(units.map((u) => u.building))].sort(), [units]);
  const [f, setF] = useState<Filters>({ price: bounds.p, size: bounds.s, rooms: [], building: "", onlyFree: true });
  const [sheet, setSheet] = useState(false);
  const list = useMemo(
    () =>
      units
        .filter((u) => (!showPrices || !u.price || (u.price >= f.price[0] && u.price <= f.price[1])) && u.area >= f.size[0] && u.area <= f.size[1] && (!f.rooms.length || f.rooms.some((r) => (r === 4 ? u.rooms >= 4 : u.rooms === r))) && (!f.building || u.building === f.building) && (!f.onlyFree || u.status === "available"))
        .sort((a, b) => a.building.localeCompare(b.building) || a.floor - b.floor || a.code.localeCompare(b.code)),
    [units, f, showPrices]
  );
  const [selId, setSelId] = useState<string | null>(null);
  const sel = units.find((u) => u.id === selId) ?? list[0] ?? null;
  const [open, setOpen] = useState(false);

  // analytics: one event per settled filter change
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => track("filter_used", { rooms: f.rooms.join(","), building: f.building || "all", only_available: f.onlyFree, results: list.length }), 700);
    return () => clearTimeout(t);
  }, [f, list.length]);

  const pick = (u: Unit, openIt = false) => {
    setSelId(u.id);
    if (openIt) {
      setOpen(true);
      track("item_opened", { code: u.code, building: u.building, floor: u.floor });
    }
  };
  const filters = <FilterPanel f={f} setF={setF} bounds={bounds} buildings={buildings} showPrices={showPrices} />;

  return (
    <section id="explore" className="relative bg-[#060708] text-white" aria-label="Explore homes" data-explorer>
      <div className="mx-auto max-w-[1600px] px-5 pt-10 sm:px-10">
        <h2 className="text-[clamp(30px,4vw,56px)] font-semibold tracking-[-0.03em]">Explore a sample project</h2>
        <p className="mt-2 max-w-[640px] text-[15px] text-white/60">
          {projectName} — our demo project. Filter, pick a {noun}, open its plan and brochure.
        </p>
      </div>
      <div className="mx-auto grid max-w-[1600px] gap-5 px-5 py-8 sm:px-10 lg:h-[calc(100svh-5rem)] lg:min-h-[640px] lg:grid-cols-[400px_1fr]">
        {/* left: filters + list */}
        <div className="order-2 flex min-h-0 flex-col rounded-2xl bg-white/[0.04] ring-1 ring-white/10 backdrop-blur-xl lg:order-1">
          <div className="hidden border-b border-white/10 p-5 lg:block">{filters}</div>
          <div className="flex items-center justify-between px-5 py-3 text-[12px] text-white/55">
            <span data-explorer-count>
              {list.length} {noun}s
            </span>
            <button type="button" className="inline-flex items-center gap-2 rounded-full border border-white/25 px-3 py-1.5 text-white lg:hidden" onClick={() => setSheet(true)}>
              <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
            </button>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2 [scrollbar-width:thin] max-lg:max-h-[420px]" role="listbox" aria-label={`${noun}s`} data-explorer-list>
            {list.slice(0, 120).map((u) => (
              <li key={u.id} role="option" aria-selected={sel?.id === u.id}>
                <button
                  type="button"
                  onClick={() => pick(u)}
                  onDoubleClick={() => pick(u, true)}
                  onKeyDown={(e) => e.key === "Enter" && pick(u, true)}
                  className={cn("grid w-full grid-cols-[1fr_auto] items-center gap-3 rounded-xl px-3 py-3 text-left transition", sel?.id === u.id ? "bg-white text-black" : "hover:bg-white/[0.06]")}
                >
                  <span>
                    <span className="flex items-center gap-2 text-[14px] font-medium">
                      <span className={cn("h-1.5 w-1.5 rounded-full", DOT[u.status])} aria-hidden />
                      {u.code}
                    </span>
                    <span className={cn("mt-0.5 block text-[12px]", sel?.id === u.id ? "text-black/55" : "text-white/50")}>
                      {Math.round(u.area)} m² · {u.rooms} room{u.rooms === 1 ? "" : "s"} · Floor {u.floor}
                    </span>
                  </span>
                  <span className="text-right text-[13px] font-medium">{showPrices && u.price ? formatPrice(u.price) : STATUS[u.status]}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="px-3 py-8 text-center text-[13px] text-white/55">Nothing matches — widen the filters.</li>}
          </ul>
        </div>

        {/* right: the building, the chosen home glowing */}
        <div className="relative order-1 min-h-[420px] overflow-hidden rounded-2xl ring-1 ring-white/10 lg:order-2">
          <img src={stills[0]} alt="" className="absolute inset-0 h-full w-full scale-105 object-cover opacity-40 blur-[2px]" loading="lazy" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060708] via-[#060708]/60 to-[#060708]/30" />
          {sel && <BuildingView units={units} visible={new Set(list.map((u) => u.id))} sel={sel} onPick={(u) => pick(u)} />}
          {sel && (
            <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-end justify-between gap-3 rounded-2xl bg-black/45 p-4 ring-1 ring-white/10 backdrop-blur-xl sm:inset-x-6 sm:bottom-6 sm:p-5">
              <div>
                <p className="text-[12px] text-white/55">
                  Building {sel.building} · Floor {sel.floor} · {STATUS[sel.status]}
                </p>
                <p className="mt-1 text-[26px] font-semibold tracking-[-0.02em]">{sel.code}</p>
                <p className="text-[13px] text-white/65">
                  {Math.round(sel.area)} m² · {sel.rooms} room{sel.rooms === 1 ? "" : "s"}
                  {sel.terrace ? ` · terrace ${sel.terrace} m²` : ""} {showPrices && sel.price ? ` · ${formatPrice(sel.price)}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => pick(sel, true)} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[13px] font-medium text-black hover:bg-white/85" data-explorer-open>
                Open details <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* phones: filters as a bottom sheet */}
      {sheet && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <button type="button" className="absolute inset-0 bg-black/60" aria-label="Close filters" onClick={() => setSheet(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80svh] overflow-y-auto rounded-t-3xl bg-[#101214] p-6 ring-1 ring-white/10">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/25" />
            {filters}
            <button type="button" className="mt-6 w-full rounded-full bg-white py-3 text-[14px] font-medium text-black" onClick={() => setSheet(false)}>
              Show {list.length} {noun}s
            </button>
          </div>
        </div>
      )}

      {open && sel && <DetailPanel u={sel} onClose={() => setOpen(false)} units={units} showPrices={showPrices} projectSlug={projectSlug} noun={noun} stills={stills} whatsapp={whatsapp} whatsappText={whatsappText} />}
    </section>
  );
}

function FilterPanel({ f, setF, bounds, buildings, showPrices }: { f: Filters; setF: (f: Filters) => void; bounds: { p: [number, number]; s: [number, number] }; buildings: string[]; showPrices: boolean }) {
  const chip = (on: boolean) => cn("h-9 min-w-9 rounded-full px-3 text-[13px] ring-1 transition", on ? "bg-white text-black ring-white" : "text-white/80 ring-white/20 hover:ring-white/50");
  return (
    <div className="space-y-5 text-[12px] text-white/55">
      {showPrices && <Range label="Price" min={bounds.p[0]} max={bounds.p[1]} step={10000} value={f.price} fmt={(v) => formatPrice(v)} onChange={(price) => setF({ ...f, price })} />}
      <Range label="Size" min={bounds.s[0]} max={bounds.s[1]} step={1} value={f.size} fmt={(v) => `${v} m²`} onChange={(size) => setF({ ...f, size })} />
      <div>
        <p>Rooms</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {[1, 2, 3, 4].map((r) => (
            <button key={r} type="button" aria-pressed={f.rooms.includes(r)} className={chip(f.rooms.includes(r))} onClick={() => setF({ ...f, rooms: f.rooms.includes(r) ? f.rooms.filter((x) => x !== r) : [...f.rooms, r] })}>
              {r === 4 ? "4+" : r}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p>Building</p>
        {buildings.length <= 6 ? (
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" aria-pressed={!f.building} className={chip(!f.building)} onClick={() => setF({ ...f, building: "" })}>
              All
            </button>
            {buildings.map((b) => (
              <button key={b} type="button" aria-pressed={f.building === b} className={chip(f.building === b)} onClick={() => setF({ ...f, building: b })}>
                {b}
              </button>
            ))}
          </div>
        ) : (
          <select value={f.building} onChange={(e) => setF({ ...f, building: e.target.value })} aria-label="Building" className="mt-2 h-10 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 text-[13px] text-white [color-scheme:dark]">
            <option value="">All buildings</option>
            {buildings.map((b) => (
              <option key={b} value={b}>
                Building {b}
              </option>
            ))}
          </select>
        )}
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-3 text-[13px] text-white/80">
        Only available
        <span className={cn("relative h-6 w-11 rounded-full transition", f.onlyFree ? "bg-white" : "bg-white/20")}>
          <span className={cn("absolute top-1 h-4 w-4 rounded-full transition-all", f.onlyFree ? "left-6 bg-black" : "left-1 bg-white")} />
        </span>
        <input type="checkbox" className="sr-only" checked={f.onlyFree} onChange={(e) => setF({ ...f, onlyFree: e.target.checked })} />
      </label>
    </div>
  );
}

function Range({ label, min, max, step, value, fmt, onChange }: { label: string; min: number; max: number; step: number; value: [number, number]; fmt: (v: number) => string; onChange: (v: [number, number]) => void }) {
  const pct = (v: number) => ((v - min) / (max - min || 1)) * 100;
  return (
    <div>
      <p className="flex justify-between">
        <span>{label}</span>
        <span className="text-white/80">
          {fmt(value[0])} – {fmt(value[1])}
        </span>
      </p>
      <div className="relative mt-3 h-5">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/20" />
        <div className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-white" style={{ left: `${pct(value[0])}%`, right: `${100 - pct(value[1])}%` }} />
        {[0, 1].map((k) => (
          <input
            key={k}
            type="range"
            min={min}
            max={max}
            step={step}
            value={value[k]}
            aria-label={`${label} ${k ? "maximum" : "minimum"}`}
            onChange={(e) => {
              const v = Number(e.target.value);
              onChange(k ? [value[0], Math.max(v, value[0])] : [Math.min(v, value[1]), value[1]]);
            }}
            className="pointer-events-none absolute inset-0 w-full appearance-none bg-transparent focus-visible:outline-none [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&:focus-visible::-webkit-slider-thumb]:ring-2 [&:focus-visible::-webkit-slider-thumb]:ring-white/60"
          />
        ))}
      </div>
    </div>
  );
}

/** The chosen building as an elevation: every home a cell; the chosen one glows; filtered-out homes fade. */
function BuildingView({ units, visible, sel, onPick, compact = false }: { units: Unit[]; visible: Set<string>; sel: Unit; onPick?: (u: Unit) => void; compact?: boolean }) {
  const inB = useMemo(() => units.filter((u) => u.building === sel.building), [units, sel.building]);
  const floors = Math.max(...inB.map((u) => u.floor));
  const byFloor = useMemo(() => {
    const m = new Map<number, Unit[]>();
    for (const u of inB) m.set(u.floor, [...(m.get(u.floor) ?? []), u]);
    for (const l of m.values()) l.sort((a, b) => a.code.localeCompare(b.code));
    return m;
  }, [inB]);
  const cols = Math.max(...[...byFloor.values()].map((l) => l.length));
  const W = 560, cw = (W - 40) / cols, ch = compact ? 18 : 26, H = floors * ch + 70;
  return (
    <div className={cn("absolute inset-0 flex items-center justify-center", compact ? "relative" : "px-6 pb-36 pt-10")}>
      <svg viewBox={`0 0 ${W} ${H}`} className={cn("max-h-full w-full", compact ? "max-w-[420px]" : "max-w-[640px]")} role="img" aria-label={`Building ${sel.building}, ${sel.code} on floor ${sel.floor}`}>
        {/* roof + ground */}
        <path d={`M14 44 L${W - 14} 44 L${W - 30} 30 L30 30 Z`} fill="rgba(255,255,255,0.12)" />
        <line x1="0" y1={H - 14} x2={W} y2={H - 14} stroke="rgba(255,255,255,0.35)" />
        <text x={W / 2} y={22} textAnchor="middle" fill="rgba(255,255,255,0.6)" fontSize="11" fontFamily="Inter, sans-serif" letterSpacing="3">
          BUILDING {sel.building}
        </text>
        {[...Array(floors)].map((_, i) => {
          const fl = floors - i;
          const y = 44 + i * ch;
          return (
            <g key={fl}>
              <text x={8} y={y + ch / 2 + 4} fill={fl === sel.floor ? "#fff" : "rgba(255,255,255,0.35)"} fontSize="9" fontFamily="Inter, sans-serif">
                {fl}
              </text>
              {(byFloor.get(fl) ?? []).map((u, c) => {
                const on = u.id === sel.id;
                const vis = visible.has(u.id);
                return (
                  <rect
                    key={u.id}
                    x={24 + c * cw + 2}
                    y={y + 2}
                    width={cw - 4}
                    height={ch - 4}
                    rx="2"
                    className={cn("transition-all duration-500", onPick && "cursor-pointer")}
                    fill={on ? "#ffffff" : u.status === "available" ? (vis ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.07)") : "rgba(255,255,255,0.04)"}
                    stroke={on ? "#fff" : "rgba(255,255,255,0.18)"}
                    strokeWidth={on ? 2 : 0.6}
                    style={on ? { filter: "drop-shadow(0 0 10px rgba(255,255,255,0.9))" } : undefined}
                    onClick={() => onPick?.(u)}
                  >
                    <title>{`${u.code} · ${STATUS[u.status]}`}</title>
                  </rect>
                );
              })}
              {fl === sel.floor && <rect x={20} y={y} width={W - 40} height={ch} fill="none" stroke="rgba(255,255,255,0.5)" strokeDasharray="3 4" className="transition-all duration-500" />}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DetailPanel({ u, onClose, units, showPrices, projectSlug, noun, stills, whatsapp, whatsappText }: { u: Unit; onClose: () => void; units: Unit[]; showPrices: boolean; projectSlug: string; noun: string; stills: string[]; whatsapp: string; whatsappText: string }) {
  const [view, setView] = useState<"plan" | "building" | "exterior">("plan");
  const [img, setImg] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);
  const msg = `I'm interested in ${noun} ${u.code} (building ${u.building}, floor ${u.floor}).`;
  const wa = whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`${whatsappText} ${msg}`)}` : null;
  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={`${noun} ${u.code}`} data-detail-panel>
      <button type="button" className="absolute inset-0 bg-black/60 backdrop-blur-sm" aria-label="Close" onClick={onClose} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-[560px] flex-col overflow-y-auto bg-[#0d0f11] text-white ring-1 ring-white/10 animate-[slideIn_.35s_ease-out]">
        <div className="flex items-start justify-between gap-4 p-6">
          <div>
            <p className="text-[12px] text-white/55">
              Building {u.building} · Floor {u.floor}
            </p>
            <h3 className="mt-1 text-[34px] font-semibold tracking-[-0.03em]">
              {noun[0].toUpperCase() + noun.slice(1)} {u.code}
            </h3>
            <span className="mt-2 inline-flex items-center gap-2 text-[13px] text-white/75">
              <span className={cn("h-2 w-2 rounded-full", DOT[u.status])} />
              {STATUS[u.status]}
            </span>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close details" className="grid h-10 w-10 place-items-center rounded-full ring-1 ring-white/20 hover:bg-white hover:text-black">
            <X className="h-4 w-4" />
          </button>
        </div>
        <dl className="mx-6 grid grid-cols-4 gap-3 border-y border-white/10 py-4">
          {[
            [`${Math.round(u.area)} m²`, "Size"],
            [String(u.rooms), "Rooms"],
            [u.terrace ? `${u.terrace} m²` : "—", "Terrace"],
            [u.orientation, "Facing"],
          ].map(([v, k]) => (
            <div key={k}>
              <dd className="text-[18px] font-medium">{v}</dd>
              <dt className="text-[11px] text-white/45">{k}</dt>
            </div>
          ))}
        </dl>
        <div className="mx-6 mt-5 flex gap-1 rounded-full bg-white/[0.06] p-1 text-[13px]" role="tablist" aria-label="Choose view">
          {(["plan", "building", "exterior"] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn("flex-1 rounded-full py-2 capitalize transition", view === v ? "bg-white text-black" : "text-white/70 hover:text-white")}>
              {v}
            </button>
          ))}
        </div>
        <div className="mx-6 mt-4 overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-white/10">
          {view === "plan" && (
            <div className="bg-[#f6f4ef] p-3">
              <UnitPlanSvg rooms={u.rooms} area={u.area} terrace={u.terrace} className="w-full" />
              <p className="px-1 pt-2 text-[11px] text-black/45">Indicative plan drawn from the home&apos;s size and rooms.</p>
            </div>
          )}
          {view === "building" && (
            <div className="flex justify-center p-4">
              <BuildingView units={units} visible={new Set(units.map((x) => x.id))} sel={u} compact />
            </div>
          )}
          {view === "exterior" && (
            <div>
              <img src={stills[img]} alt={`Exterior view ${img + 1}`} className="aspect-video w-full object-cover" />
              <div className="flex gap-2 p-2">
                {stills.map((s, k) => (
                  <button key={s} type="button" onClick={() => setImg(k)} aria-label={`Exterior view ${k + 1}`} className={cn("overflow-hidden rounded-lg ring-2 transition", k === img ? "ring-white" : "ring-transparent opacity-60 hover:opacity-100")}>
                    <img src={s} alt="" className="h-14 w-24 object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="mt-auto space-y-3 p-6">
          <p className="text-[28px] font-semibold tracking-[-0.02em]">{showPrices && u.price ? formatPrice(u.price) : "Price on request"}</p>
          <a
            href={`${API_URL}/api/projects/${projectSlug}/brochure/${encodeURIComponent(u.code)}.pdf`}
            target="_blank"
            rel="noopener"
            onClick={() => track("cta_clicked", { cta: "brochure", code: u.code })}
            className="flex items-center justify-center gap-2 rounded-full border border-white/30 py-3.5 text-[14px] font-medium hover:border-white"
          >
            <Download className="h-4 w-4" /> Download brochure (PDF)
          </a>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                track("cta_clicked", { cta: "book", code: u.code });
                onClose();
                prefillContact(`${msg} I'd like to book a visit.`, "visit");
              }}
              className="rounded-full bg-white py-3.5 text-[14px] font-medium text-black hover:bg-white/85"
            >
              Book now
            </button>
            {wa ? (
              <a href={wa} target="_blank" rel="noopener" onClick={() => track("cta_clicked", { cta: "whatsapp", code: u.code })} className="flex items-center justify-center gap-2 rounded-full border border-white/30 py-3.5 text-[14px] font-medium hover:border-white">
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  track("cta_clicked", { cta: "contact", code: u.code });
                  onClose();
                  prefillContact(msg, "call");
                }}
                className="rounded-full border border-white/30 py-3.5 text-[14px] font-medium hover:border-white"
              >
                Contact
              </button>
            )}
          </div>
        </div>
      </aside>
      <style>{`@keyframes slideIn{from{transform:translateX(40px);opacity:0}to{transform:none;opacity:1}}`}</style>
    </div>
  );
}
