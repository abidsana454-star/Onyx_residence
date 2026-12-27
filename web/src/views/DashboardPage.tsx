"use client";

import { useMemo, type ReactNode } from "react";
import { useCountUp } from "@/lib/useCountUp";
import { useNavigate } from "@/lib/router";
import { ArrowUpRight, Building2, CheckCircle2, Clock, Banknote, Grid3x3, Home, Ruler, TrendingUp, XCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Unit, UnitStatus } from "@/data/units";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { StatusDot } from "@/components/ui/StatusBadge";
import { AvailabilityGrid } from "@/components/dashboard/AvailabilityGrid";
import { cn } from "@/utils/cn";
import { project } from "@/config/brand";
import { RENDERED } from "@/data/projects";
import { formatArea, formatPrice, formatRate, formatPriceShort, rateValue, getFormatPrefs } from "@/lib/format";

const STATUSES: UnitStatus[] = ["available", "reserved", "sold"];
const STATUS_HEX: Record<UnitStatus, string> = { available: "#34D399", reserved: "#F5B942", sold: "#F87171" };

type Counts = Record<UnitStatus, number> & { total: number };
const countOf = (list: Unit[]): Counts => {
  const c: Counts = { total: list.length, available: 0, reserved: 0, sold: 0 };
  list.forEach((u) => c[u.status]++);
  return c;
};
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/* ---------------- UI building blocks ---------------- */
function Card({ title, hint, icon: Icon, children, className, action, i = 0 }: { title: string; hint?: string; icon?: LucideIcon; children: ReactNode; className?: string; action?: ReactNode; i?: number }) {
  return (
    <section style={{ ["--i" as string]: i }} className={cn("anim-rise flex min-w-0 flex-col rounded-panel border border-white/[0.07] bg-gradient-to-b from-white/[0.035] to-transparent p-4 @3xl:p-6", className)}>
      <header className="mb-5 flex items-start justify-between gap-3 border-b border-white/[0.07] pb-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2.5 font-serif text-[21px] font-medium leading-tight text-ink-950 @3xl:text-[23px]">
            {Icon && <Icon className="h-4 w-4 shrink-0 text-accent-400" strokeWidth={1.5} />}
            <span className="truncate">{title}</span>
          </h2>
          {hint && <p className="mt-1 text-[12px] text-ink-500">{hint}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Kpi({ icon: Icon, label, value, sub, tone, bar, i = 0 }: { icon: LucideIcon; label: string; value: string; sub?: string; tone?: UnitStatus | "accent"; bar?: number; i?: number }) {
  const shown = useCountUp(value);
  const toneCls =
    tone === "available" ? "bg-available-soft text-available" :
    tone === "reserved" ? "bg-reserved-soft text-reserved" :
    tone === "sold" ? "bg-sold-soft text-sold" :
    "bg-accent-100 text-accent-700";
  return (
    <div style={{ ["--i" as string]: i }} className="anim-rise relative flex min-w-0 flex-col overflow-hidden rounded-panel border border-white/[0.07] bg-gradient-to-br from-white/[0.05] to-transparent p-4 @3xl:p-5" data-kpi>
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow truncate !text-[10px] text-ink-500">{label}</p>
        <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full", toneCls)}>
          <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
        </span>
      </div>
      <p className={cn("mt-4 truncate font-display font-extralight leading-none tracking-tight text-ink-950", value.length > 8 ? "text-[26px] @3xl:text-[29px]" : "text-[34px] @3xl:text-[42px]")}>{shown}</p>
      {sub && <p className="mt-2 truncate text-[12px] text-ink-500">{sub}</p>}
      {bar != null && (
        <span className="absolute inset-x-0 bottom-0 h-[3px] bg-white/[0.06]">
          <span className="anim-grow block h-full bg-gradient-to-r from-accent-500 to-accent-300 transition-all duration-700" style={{ width: `${bar}%`, ["--i" as string]: i }} />
        </span>
      )}
    </div>
  );
}

/** "1.93Cr" + "14.3Cr" → "1.93 – 14.3 Cr" (one unit, fits the tile). */
function priceRange(a: string, b: string) {
  const unit = (x: string) => x.match(/[A-Za-z]+$/)?.[0] ?? "";
  if (unit(a) && unit(a) === unit(b) && !a.startsWith("$")) return `${a.slice(0, -unit(a).length)} – ${b.slice(0, -unit(b).length)} ${unit(a)}`;
  return `${a} – ${b}`;
}

function Donut({ c }: { c: Counts }) {
  const R = 42;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
      <circle cx="60" cy="60" r={R} fill="none" stroke="#16272a" strokeWidth="7" />
      {STATUSES.map((s) => {
        const len = c.total ? (c[s] / c.total) * C : 0;
        const el = (
          <circle
            key={s}
            cx="60"
            cy="60"
            r={R}
            fill="none"
            stroke={STATUS_HEX[s]}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0, len - 3)} ${C - Math.max(0, len - 3)}`}
            strokeDashoffset={-offset}
            className="anim-draw transition-all duration-700"
          />
        );
        offset += len;
        return el;
      })}
    </svg>
  );
}

/* ---------------- Page ---------------- */
function DashboardPageInner() {
  const { units } = useAppStore();
  const BUILDINGS = useMemo(() => Array.from(new Set(units.map((u) => u.building))).sort(), [units]);
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { selectedBuilding, selectBuilding, setSelectedId, setPanelCollapsed } = useAppStore();
  // The tall tower would stretch the all-buildings charts to 33 rows — it gets its own tab instead.
  const MATRIX_B = useMemo(() => (selectedBuilding ? [selectedBuilding] : BUILDINGS.filter((b) => !RENDERED.some((r) => r.code === b))), [BUILDINGS, selectedBuilding]);
  const FLOORS = useMemo(() => {
    const max = Math.max(1, ...units.filter((u) => MATRIX_B.includes(u.building)).map((u) => u.floor));
    return Array.from({ length: max }, (_, i) => i + 1);
  }, [units, MATRIX_B]);

  const scope = useMemo(() => (selectedBuilding ? units.filter((u) => u.building === selectedBuilding) : units), [selectedBuilding, units]);

  const d = useMemo(() => {
    const c = countOf(scope);
    const priced = scope.filter((u) => u.price);
    const avgSqm = priced.length ? priced.reduce((a, u) => a + u.price! / u.area, 0) / priced.length : 0;
    const prices = priced.map((u) => u.price!);
    const minP = prices.length ? Math.min(...prices) : 0;
    const maxP = prices.length ? Math.max(...prices) : 0;

    const sqmByFloor = FLOORS.map((f) => {
      const list = priced.filter((u) => u.floor === f);
      return { f, v: list.length ? list.reduce((a, u) => a + u.price! / u.area, 0) / list.length : 0 };
    });

    const roomKeys = [...new Set(scope.map((u) => u.rooms))].sort((a, b) => a - b);
    const mix = roomKeys.map((r) => {
      const list = scope.filter((u) => u.rooms === r);
      return { r, ...countOf(list) };
    });

    const best = scope
      .filter((u) => u.status === "available" && u.price)
      .sort((a, b) => a.price! / a.area - b.price! / b.area)
      .slice(0, 5);

    return { c, avgSqm, minP, maxP, sqmByFloor, mix, best };
  }, [scope, FLOORS]);

  const byBuilding = useMemo(() => BUILDINGS.map((b) => ({ b, ...countOf(units.filter((u) => u.building === b)) })), [units, BUILDINGS]);
  const matrix = useMemo(
    () =>
      FLOORS.slice()
        .reverse()
        .map((f) => ({ f, cells: MATRIX_B.map((b) => ({ b, ...countOf(units.filter((u) => u.building === b && u.floor === f)) })) })),
    [units, MATRIX_B, FLOORS]
  );

  const openFloor = (b: string, f: number) => {
    selectBuilding(b, f);
    setPanelCollapsed(false);
    navigate("/floor-plans");
  };
  const openUnit = (u: Unit) => {
    selectBuilding(u.building);
    setSelectedId(u.id);
    navigate("/floor-plans");
  };

  const maxSqm = Math.max(...d.sqmByFloor.map((x) => x.v), 1);
  const minSqm = Math.min(...d.sqmByFloor.filter((x) => x.v).map((x) => x.v), maxSqm);
  const maxMix = Math.max(...d.mix.map((m) => m.total), 1);

  return (
    <div className="@container scrollbar-thin h-full overflow-y-auto overscroll-contain bg-canvas">
      <div className="mx-auto max-w-[1600px] space-y-4 p-3 @md:p-4 @3xl:space-y-5 @3xl:p-6 @7xl:p-8">
        {/* Header */}
        <div className="anim-rise flex flex-col gap-3 @5xl:flex-row @5xl:items-end @5xl:justify-between">
          <div className="shrink-0">
            <p className="eyebrow flex items-center gap-2 text-accent-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-available" /> Live · {project.name}
            </p>
            <h1 className="mt-2 font-serif text-[34px] font-medium leading-tight text-ink-950 @3xl:text-[44px] @7xl:text-[52px]">{t("viewer.dashboard.title")}</h1>
            <p className="mt-1 text-[13px] text-ink-500 @3xl:text-[14px]">{t("dash.subtitle")}</p>
          </div>
          <div className="no-scrollbar flex min-w-0 max-w-full gap-1 overflow-x-auto rounded-full bg-surface p-1 ring-1 ring-line">
            {[null, ...BUILDINGS].map((b) => (
              <button
                key={b ?? "all"}
                onClick={() => selectBuilding(b)}
                className={cn(
                  "whitespace-nowrap rounded-full px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors",
                  selectedBuilding === b ? "bg-white text-[#061214]" : "text-ink-500 hover:text-ink-900"
                )}
              >
                {b ? t("mp.building", { b }) : t("list.all")}
              </button>
            ))}
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @5xl:grid-cols-4 @3xl:gap-4">
          <Kpi i={1} icon={Home} label={t("dash.total")} value={String(d.c.total)} sub={`${d.c.available} ${t("list.available").toLowerCase()}`} tone="accent" bar={pct(d.c.available, d.c.total)} />
          <Kpi i={2} icon={TrendingUp} label={t("dash.progress")} value={`${pct(d.c.sold + d.c.reserved, d.c.total)}%`} sub={t("dash.progressSub")} tone="available" bar={pct(d.c.sold + d.c.reserved, d.c.total)} />
          <Kpi i={3} icon={Ruler} label={t("dash.avgSqm")} value={formatRate(d.avgSqm, false)} sub={`${scope.length} ${t("mp.units")}`} tone="reserved" />
          <Kpi i={4} icon={Banknote} label={t("dash.priceRange")} value={d.maxP ? priceRange(formatPriceShort(d.minP), formatPriceShort(d.maxP)) : "—"} sub={getFormatPrefs().currency} tone="accent" />
        </div>

        {/* Status + by building */}
        <div className="grid gap-3 @3xl:gap-4 @5xl:grid-cols-3">
          <Card i={5} title={t("dash.status")} icon={CheckCircle2}>
            <div className="flex flex-1 flex-col items-center gap-5 @md:flex-row @5xl:flex-col @7xl:flex-row">
              <div className="relative h-40 w-40 shrink-0">
                <Donut c={d.c} />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-[36px] font-extralight leading-none text-ink-950">{pct(d.c.available, d.c.total)}%</span>
                  <span className="eyebrow mt-1.5 !text-[9px] text-ink-500">{t("list.available")}</span>
                </div>
              </div>
              <ul className="w-full space-y-2">
                {STATUSES.map((s) => {
                  const Icon = s === "available" ? CheckCircle2 : s === "reserved" ? Clock : XCircle;
                  return (
                    <li key={s} className="flex items-center gap-2.5 border-b border-white/[0.06] px-1 py-2.5 last:border-0">
                      <Icon className="h-4 w-4" style={{ color: STATUS_HEX[s] }} />
                      <span className="flex-1 text-[13px] text-ink-700">{t(`list.${s}`)}</span>
                      <span className="text-[13px] font-semibold tabular-nums text-ink-900">{d.c[s]}</span>
                      <span className="w-10 text-right text-[12px] tabular-nums text-ink-400">{pct(d.c[s], d.c.total)}%</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Card>

          <Card i={6} title={t("dash.byBuilding")} icon={Building2} className="@5xl:col-span-2">
            <ul className="grid flex-1 content-start gap-x-6 gap-y-2 @3xl:grid-cols-2">
              {byBuilding.map((row) => {
                const active = selectedBuilding === row.b;
                return (
                  <li key={row.b}>
                    <button
                      onClick={() => selectBuilding(active ? null : row.b)}
                      className={cn(
                        "group w-full rounded-xl p-2 text-left transition-colors",
                        active ? "bg-accent-50 ring-1 ring-accent-400" : "hover:bg-canvas",
                        selectedBuilding && !active && "opacity-50"
                      )}
                    >
                      <div className="mb-2 flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 font-serif text-[16px] text-ink-900">{row.b}</span>
                        <span className="flex-1 text-[13px] font-semibold text-ink-900">{t("mp.building", { b: row.b })}</span>
                        <span className="text-[12px] text-ink-500">{t("mp.availableOf", { a: row.available, n: row.total })}</span>
                      </div>
                      <div className="flex h-1.5 gap-[3px] overflow-hidden rounded-full">
                        {STATUSES.map((s) => (
                          <span key={s} className="anim-grow h-full rounded-full transition-all duration-700" style={{ width: `${pct(row[s], row.total)}%`, background: STATUS_HEX[s] }} />
                        ))}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3">
              {STATUSES.map((s) => (
                <span key={s} className="flex items-center gap-1.5 text-[12px] text-ink-500">
                  <StatusDot status={s} /> {t(`list.${s}`)}
                </span>
              ))}
            </div>
          </Card>
        </div>

        {/* Week 18: per-unit availability grid */}
        <Card i={7} title={t("dash.grid")} hint={t("dash.gridHint")} icon={Grid3x3}>
          <AvailabilityGrid units={units} sections={MATRIX_B} onFallbackOpen={openUnit} />
        </Card>

        {/* Matrix + €/m² */}
        <div className="grid gap-3 @3xl:gap-4 @5xl:grid-cols-2">
          <Card i={8} title={t("dash.matrix")} hint={t("dash.matrixHint")} icon={Grid3x3}>
            {/* columns = the buildings the rows have (the tower / villa get their own tab, see MATRIX_B) */}
            <div className="grid gap-1" style={{ gridTemplateColumns: `auto repeat(${MATRIX_B.length}, minmax(0, 1fr))` }}>
              <span />
              {MATRIX_B.map((b) => (
                <span key={b} className="pb-1 text-center text-[12px] font-semibold text-ink-500">{b}</span>
              ))}
              {matrix.map((row, ri) => (
                <div key={row.f} className="contents">
                  <span className="flex items-center pr-2 text-[12px] font-medium tabular-nums text-ink-400">{t("mp.floorShort", { n: row.f })}</span>
                  {row.cells.map((cell, ci) => {
                    const tone: UnitStatus = cell.available ? "available" : cell.reserved ? "reserved" : "sold";
                    // no such floor in this building → an empty slot, not a red "sold" cell
                    if (!cell.total) return <span key={cell.b} aria-hidden className="h-9 rounded-md border border-dashed border-white/[0.06]" />;
                    return (
                      <button
                        key={cell.b}
                        style={{ ["--i" as string]: ri * row.cells.length + ci }}
                        onClick={() => openFloor(cell.b, row.f)}
                        aria-label={`${t("mp.building", { b: cell.b })} · ${t("list.floor", { n: row.f })}`}
                        className={cn(
                          "anim-pop flex h-9 min-w-0 items-center justify-center gap-1 rounded-md text-[11px] font-semibold tabular-nums transition-all hover:scale-[1.04] hover:shadow-soft active:scale-95",
                          tone === "available" && "bg-available-soft text-available",
                          tone === "reserved" && "bg-reserved-soft text-reserved",
                          tone === "sold" && "bg-sold-soft text-sold",
                          selectedBuilding && selectedBuilding !== cell.b && "opacity-40"
                        )}
                      >
                        {cell.available}/{cell.total}
                        <ArrowUpRight className="hidden h-3 w-3 opacity-60 @7xl:block" />
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </Card>

          <Card i={9} title={t("dash.sqmByFloor")} icon={Ruler}>
            <div className="flex h-48 flex-1 items-end gap-2 @3xl:gap-3">
              {d.sqmByFloor.map(({ f, v }, k) => {
                const h = v ? 25 + ((v - minSqm) / Math.max(maxSqm - minSqm, 1)) * 75 : 0;
                return (
                  <div key={f} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <span className="text-[11px] font-semibold tabular-nums text-ink-700">{v ? formatPriceShort(rateValue(v)) : "—"}</span>
                    <div className="anim-grow-y relative w-full max-w-12 overflow-hidden rounded-t-full bg-gradient-to-t from-accent-700/30 to-accent-400/80 transition-all duration-700" style={{ height: `${h}%`, ["--i" as string]: k }}>
                      <span className="absolute inset-x-0 top-0 h-[3px] rounded-full bg-accent-200" />
                    </div>
                    <span className="text-[11px] font-medium text-ink-400">{t("mp.floorShort", { n: f })}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Mix + best value */}
        <div className="grid gap-3 @3xl:gap-4 @5xl:grid-cols-2">
          <Card i={10} title={t("dash.mix")} icon={Home}>
            <ul className="space-y-3">
              {d.mix.map((m, k) => (
                <li key={m.r}>
                  <div className="mb-1.5 flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-ink-900">{t("list.rooms", { n: m.r })}</span>
                    <span className="tabular-nums text-ink-500">
                      <span className="font-semibold text-available">{m.available}</span> / {m.total}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                    <div className="anim-grow flex h-full overflow-hidden rounded-full transition-all duration-700" style={{ width: `${(m.total / maxMix) * 100}%`, ["--i" as string]: k }}>
                      {STATUSES.map((s) => (
                        <span key={s} style={{ width: `${pct(m[s], m.total)}%`, background: STATUS_HEX[s] }} />
                      ))}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card i={11} title={t("dash.best")} hint={t("dash.bestHint")} icon={TrendingUp}>
            {d.best.length ? (
              <ul className="divide-y divide-line">
                {d.best.map((u, i) => (
                  <li key={u.id} className="anim-rise" style={{ ["--i" as string]: 12 + i }}>
                    <button onClick={() => openUnit(u)} className="group flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-canvas">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-100 text-[12px] font-bold text-accent-700">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold text-ink-900">{u.code}</p>
                        <p className="truncate text-[12px] text-ink-500">
                          {t("list.rooms", { n: u.rooms })} · {formatArea(u.area)} · {formatRate(u.price! / u.area)}
                        </p>
                      </div>
                      <span className="hidden shrink-0 text-[14px] font-semibold tabular-nums text-ink-900 @md:block">{formatPrice(u.price!, lang)}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-300 transition-colors group-hover:text-accent-600" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-[13px] text-ink-400">{t("dash.none")}</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { units, unitsLoading } = useAppStore();
  if (unitsLoading) return null;
  return <DashboardPageInner key={units.length} />;
}
