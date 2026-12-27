import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Heart, HeartOff, RotateCcw, Search, SearchX, SlidersHorizontal, X } from "lucide-react";

import type { Unit, UnitStatus } from "@/data/units";
import { useAppStore } from "@/store/AppStore";
import { useLocation } from "@/lib/router";
import { useI18n } from "@/i18n/I18nProvider";
import { StatusDot } from "@/components/ui/StatusBadge";
import { formatArea, formatPriceShort, SQFT_PER_M2 } from "@/lib/format";
import { activeFilterCount, applyFilters, matchesFilters, UNIT_TYPES, unitTypeCode, type UnitFilters } from "@/lib/unitFilters";
import { floorKey, useExplorerSync } from "@/store/explorerSync";
import { track, trackDebounced } from "@/lib/analytics";
import { UnitCardSkeleton, UnitCardView } from "./UnitCard";
import { useUnitFilters } from "./useUnitFilters";
import { useLocateUnit } from "./useLocateUnit";
import { cn } from "@/utils/cn";

const PAGE = 40;
const STATUSES: UnitStatus[] = ["available", "reserved", "sold"];
const ROOMS = [1, 2, 3, 4, 5];
const ROOMS_5_PLUS = [5, 6, 7, 8, 9, 10];
const PRICE_STEPS = [1e7, 1.5e7, 2e7, 3e7, 4e7, 5e7, 8e7, 1.2e8]; // PKR
const AREA_SQFT = [500, 750, 1000, 1250, 1500, 2000, 2500, 3000];
const AREA_M2 = [40, 60, 80, 100, 120, 150, 200, 280];
const SORTS: [string, string, UnitFilters["sort"]][] = [
  ["rec", "Recommended", null],
  ["pa", "Price ↑", { field: "price", dir: "asc" }],
  ["pd", "Price ↓", { field: "price", dir: "desc" }],
  ["ad", "Largest", { field: "area", dir: "desc" }],
  ["fa", "Floor", { field: "floor", dir: "asc" }],
];
const sameSort = (a: UnitFilters["sort"], b: UnitFilters["sort"]) =>
  (a?.field ?? null) === (b?.field ?? null) && (a?.dir ?? null) === (b?.dir ?? null);
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

interface UnitListProps {
  className?: string;
  headerSlot?: ReactNode;
  headerClassName?: string;
}

/**
 * Unit list with filter bar (area range, rooms, floor) + "more filters" drawer (section, type, price, status, sort).
 * Filters use the backend API's parameter names and rules (lib/unitFilters).
 */
export function UnitList({ className, headerSlot, headerClassName }: UnitListProps) {
  const { t, areaUnit } = useI18n();
  const {
    units,
    unitsLoading,
    unitsError,
    favorites,
    toggleFavorite,
    selectedId,
    setSelectedId,
    showFavoritesOnly,
    setShowFavoritesOnly,
    selectedBuilding,
    selectedFloor,
    selectBuilding,
  } = useAppStore();
  const { filters, update, reset: resetFilters, resync } = useUnitFilters();
  const locate = useLocateUnit();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const sentinel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // URL → store (building / floor / favourites live in the app store, shared with the masterplan):
  // on first load and on Back / Forward.
  useEffect(() => {
    const fromUrl = (always: boolean) => {
      const p = new URLSearchParams(window.location.search);
      if (always || p.has("fav")) setShowFavoritesOnly(p.get("fav") === "1");
      if (always || p.has("b")) selectBuilding(p.get("b"), p.get("f") ? Number(p.get("f")) : null);
    };
    fromUrl(false);
    const onPop = () => fromUrl(true);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Route changed (tab switch, 👁): the list survives, so re-read the filters from the new URL.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    resync();
  }, [pathname, resync]);

  // store → URL (same history entry)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const set = (k: string, v: string | number | null) => (v == null || v === "" ? p.delete(k) : p.set(k, String(v)));
    set("fav", showFavoritesOnly ? 1 : null);
    set("b", selectedBuilding);
    set("f", selectedBuilding ? selectedFloor : null);
    const qs = p.toString();
    const url = window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash;
    if (url !== window.location.pathname + window.location.search + window.location.hash) window.history.replaceState(null, "", url);
  }, [showFavoritesOnly, selectedBuilding, selectedFloor, pathname]);

  /* ---------- options from the project's own units ---------- */
  const sections = useMemo(
    () => [...new Set(units.map((u) => u.building.toUpperCase()))].sort((a, b) => a.localeCompare(b, "en", { numeric: true })),
    [units]
  );
  const maxFloor = useMemo(() => units.reduce((m, u) => Math.max(m, u.floor), 0), [units]);
  const types = useMemo(() => UNIT_TYPES.filter((ty) => units.some((u) => unitTypeCode(u) === ty.code)), [units]);
  const areaSteps =
    areaUnit === "sqft"
      ? AREA_SQFT.map((v) => [Math.round((v / SQFT_PER_M2) * 10) / 10, `${v.toLocaleString()} sq ft`] as const)
      : AREA_M2.map((v) => [v, `${v} m²`] as const);

  /* ---------- filtering ---------- */
  const scoped = useMemo(
    () =>
      units.filter(
        (u) =>
          (!showFavoritesOnly || favorites.includes(u.id)) &&
          (!selectedBuilding || u.building === selectedBuilding) &&
          (!selectedFloor || !selectedBuilding || u.floor === selectedFloor)
      ),
    // favourites only matter while "favourites only" is on (otherwise a ❤️ click would rebuild the list)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [units, showFavoritesOnly, showFavoritesOnly ? favorites : null, selectedBuilding, selectedFloor]
  );
  const filtered: Unit[] = useMemo(() => applyFilters(scoped, filters), [scoped, filters]);

  // Day 87: tell the facade / 3D site which units the filters match (building selection is a viewer action, not a
  // filter, so it never dims the other buildings). No filter on → null → nothing dimmed.
  const setMatch = useExplorerSync((s) => s.setMatch);
  const filtering = activeFilterCount(filters) > 0 || showFavoritesOnly;
  useEffect(() => {
    if (!filtering) return setMatch(null);
    const ids = new Set<string>(), floors = new Set<string>();
    for (const u of units) {
      if (showFavoritesOnly && !favorites.includes(u.id)) continue;
      if (!matchesFilters(u, filters)) continue;
      ids.add(u.id);
      floors.add(floorKey(u.building, u.floor));
    }
    setMatch({ ids, floors });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtering, units, filters, showFavoritesOnly, showFavoritesOnly ? favorites : null, setMatch]);
  useEffect(() => () => setMatch(null), [setMatch]);

  // Day 89: one analytics event per filter that changed (debounced), with the result count after the change
  const prevFilters = useRef(filters);
  useEffect(() => {
    const prev = prevFilters.current;
    prevFilters.current = filters;
    if (prev === filters) return;
    const active = activeFilterCount(filters);
    if (active === 0 && activeFilterCount(prev) > 0) return track("unit_filters_reset", { active_filters: activeFilterCount(prev) });
    for (const k of Object.keys(filters) as (keyof UnitFilters)[]) {
      if (JSON.stringify(prev[k]) === JSON.stringify(filters[k])) continue;
      const v = filters[k];
      const value = v == null ? null : Array.isArray(v) ? v.join(",") : typeof v === "object" ? `${v.field}:${v.dir}` : v;
      trackDebounced(`filter:${k}`, "unit_filter_changed", { filter: k, value: value === "" ? null : value, results: filtered.length, active_filters: active });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);
  const drawerCount =
    (filters.section.length ? 1 : 0) +
    (filters.type.length ? 1 : 0) +
    (filters.priceMin != null || filters.priceMax != null ? 1 : 0) +
    (filters.status.length ? 1 : 0) +
    (filters.sort ? 1 : 0);

  const counts = useMemo(() => {
    const c: Record<"all" | UnitStatus, number> = { all: units.length, available: 0, reserved: 0, sold: 0 };
    units.forEach((u) => (c[u.status] += 1));
    return c;
  }, [units]);

  // infinite scroll: render in pages of 40; the next page is added when the skeletons near the bottom come into view
  // back to the first page only when the filters / scope really change (not when a ❤️ is clicked)
  const listKey = JSON.stringify([filters, showFavoritesOnly, selectedBuilding, selectedFloor, units.length, units[0]?.id]);
  useEffect(() => {
    setLimit(PAGE);
    scroller.current?.scrollTo({ top: 0 });
  }, [listKey]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setLimit((l) => l + PAGE), {
      root: scroller.current,
      rootMargin: "600px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [filtered, limit]);
  const visible = useMemo(() => filtered.slice(0, limit), [filtered, limit]);

  // Day 88: a floor hovered in the facade / 3D view for a moment → bring its first card into view
  const viewerHover = useExplorerSync((s) => (s.hover?.source === "viewer" ? `${s.hover.building}|${s.hover.floor}|${s.hover.unitId ?? ""}` : null));
  useEffect(() => {
    if (!viewerHover) return;
    const [b, f, id] = viewerHover.split("|");
    const idx = filtered.findIndex((u) => (id ? u.id === id : u.building === b && u.floor === Number(f)));
    if (idx < 0) return;
    const t = setTimeout(() => {
      if (idx >= limit) setLimit(Math.ceil((idx + 1) / PAGE) * PAGE);
      requestAnimationFrame(() => {
        const sc = scroller.current;
        const el = sc?.querySelector<HTMLElement>(`[data-unit-card="${CSS.escape(filtered[idx].code)}"]`);
        if (!sc || !el) return;
        // short hop → smooth; a long way down the list → jump (a smooth scroll over 200 cards takes seconds)
        const far = Math.abs(el.getBoundingClientRect().top - sc.getBoundingClientRect().top) > sc.clientHeight * 2;
        el.scrollIntoView({ block: "nearest", behavior: far ? "auto" : "smooth" });
      });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewerHover, filtered]);
  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const resetAll = () => {
    resetFilters();
    setShowFavoritesOnly(false);
    selectBuilding(null);
  };

  /* ---------- active filters (count + removable pills) ---------- */
  const range = (a: number | null, b: number | null, fmt: (v: number) => string) =>
    a != null && b != null ? `${fmt(a)} – ${fmt(b)}` : a != null ? `from ${fmt(a)}` : `up to ${fmt(b!)}`;
  const pills: { key: string; label: string; clear: () => void }[] = [];
  if (filters.q.trim()) pills.push({ key: "q", label: `“${filters.q.trim()}”`, clear: () => update({ q: "" }) });
  if (filters.status.length)
    pills.push({ key: "status", label: filters.status.map((x) => t(`list.${x}`)).join(" / "), clear: () => update({ status: [] }) });
  if (filters.rooms.length)
    pills.push({
      key: "rooms",
      label:
        filters.rooms[0] >= 5
          ? "5+ rooms"
          : `${filters.rooms.join(", ")} room${filters.rooms.length > 1 || filters.rooms[0] > 1 ? "s" : ""}`,
      clear: () => update({ rooms: [] }),
    });
  if (filters.floor.length) pills.push({ key: "floor", label: `Floor ${filters.floor.join(", ")}`, clear: () => update({ floor: [] }) });
  if (filters.section.length)
    pills.push({ key: "section", label: `Section ${filters.section.join(", ")}`, clear: () => update({ section: [] }) });
  if (filters.type.length) pills.push({ key: "type", label: filters.type.join(", "), clear: () => update({ type: [] }) });
  if (filters.areaMin != null || filters.areaMax != null)
    pills.push({
      key: "area",
      label: range(filters.areaMin, filters.areaMax, formatArea),
      clear: () => update({ areaMin: null, areaMax: null }),
    });
  if (filters.priceMin != null || filters.priceMax != null)
    pills.push({
      key: "price",
      label: range(filters.priceMin, filters.priceMax, formatPriceShort),
      clear: () => update({ priceMin: null, priceMax: null }),
    });
  if (showFavoritesOnly) pills.push({ key: "fav", label: "Favourites", clear: () => setShowFavoritesOnly(false) });
  const activeCount = activeFilterCount(filters) + (showFavoritesOnly ? 1 : 0) + (selectedBuilding ? 1 : 0);

  if (unitsLoading) {
    return (
      <div className={cn("flex min-h-0 flex-col", className)} aria-busy="true" aria-label="Loading units">
        <div className="shrink-0 space-y-3 px-4 pb-3 pt-4 2xl:px-5">
          <h2 className="font-serif text-[26px] font-medium leading-tight text-ink-900">{t("list.title")}</h2>
          <div className="h-10 animate-pulse rounded-full bg-white/[0.05]" />
          <div className="flex gap-1.5">
            {[48, 92, 56, 84].map((w) => (
              <span key={w} className="h-7 animate-pulse rounded-full bg-white/[0.05]" style={{ width: w }} />
            ))}
          </div>
        </div>
        <ul className="space-y-2 overflow-hidden border-t border-white/5 px-3 py-3 2xl:px-4">
          {Array.from({ length: 5 }, (_, i) => (
            <UnitCardSkeleton key={i} />
          ))}
        </ul>
      </div>
    );
  }
  if (unitsError) {
    return (
      <div className={cn("flex min-h-0 flex-1 items-center justify-center px-6 text-center", className)}>
        <div>
          <p className="text-sm font-semibold text-ink-800">Unable to load units</p>
          <p className="mt-1 text-xs text-ink-400">{unitsError}</p>
        </div>
      </div>
    );
  }

  const roomsValue = filters.rooms.length === 0 ? "" : filters.rooms[0] >= 5 ? "5" : String(filters.rooms[0]);
  const statusChip = (s: "all" | UnitStatus) =>
    s === "all" ? filters.status.length === 0 : filters.status.length === 1 && filters.status[0] === s;

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      {/* Header */}
      <div className={cn("shrink-0 space-y-3 px-4 pb-3 pt-4 2xl:px-5", headerClassName)}>
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-[26px] font-medium leading-tight text-ink-900">{t("list.title")}</h2>
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-ink-400">{t("list.results", { n: filtered.length })}</span>
            {headerSlot}
          </div>
        </div>

        {/* Search */}
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => update({ q: e.target.value })}
            placeholder={t("list.search")}
            className="h-10 w-full rounded-full border border-white/10 bg-white/5 pl-9 pr-9 text-[16px] text-ink-900 placeholder:text-ink-400 focus:border-ink-300 focus:bg-surface focus:outline-none lg:text-sm"
          />
          {filters.q && (
            <button
              type="button"
              onClick={() => update({ q: "" })}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-ink-400 hover:bg-ink-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>

        {/* Selected building (from the masterplan) */}
        {selectedBuilding && (
          <div className="flex animate-rise items-center gap-2">
            <button
              type="button"
              onClick={() => selectBuilding(null)}
              className="inline-flex items-center gap-2 rounded-full bg-accent-600 py-1.5 pl-1.5 pr-3 text-[12px] font-semibold text-white transition-colors hover:bg-accent-700"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent-500 text-[11px] font-bold">
                {selectedBuilding}
              </span>
              {t("mp.building", { b: selectedBuilding })}
              {selectedFloor && <span className="text-white/60">· {t("list.floor", { n: selectedFloor })}</span>}
              <X className="h-3.5 w-3.5 text-white/70" />
            </button>
          </div>
        )}

        {/* Quick chips: favourites, more filters, status */}
        <div data-no-drag className="no-scrollbar -mx-4 flex touch-pan-x gap-1.5 overflow-x-auto px-4 2xl:-mx-5 2xl:px-5">
          <button
            type="button"
            onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
            aria-pressed={showFavoritesOnly}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors",
              showFavoritesOnly ? "border-accent-500 bg-accent-100 text-accent-300" : "border-line text-ink-600 hover:border-ink-300"
            )}
          >
            <Heart className={cn("h-3.5 w-3.5", showFavoritesOnly && "fill-current")} />
            {favorites.length}
          </button>

          <button
            type="button"
            onClick={() => setDrawer((o) => !o)}
            aria-expanded={drawer}
            aria-controls="unit-filter-drawer"
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors",
              drawer || drawerCount ? "border-accent-500 bg-accent-100 text-accent-300" : "border-line text-ink-600 hover:border-ink-300"
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            More filters{drawerCount ? ` · ${drawerCount}` : ""}
          </button>

          {(["all", ...STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => update({ status: s === "all" ? [] : [s] })}
              aria-pressed={statusChip(s)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                statusChip(s) ? "border-accent-500 bg-accent-600 text-white" : "border-line text-ink-600 hover:border-ink-300"
              )}
            >
              {s !== "all" && <StatusDot status={s} />}
              {t(`list.${s}`)}
              <span className={cn("tabular-nums", statusChip(s) ? "text-white/60" : "text-ink-400")}>{counts[s]}</span>
            </button>
          ))}
        </div>

        {/* Filter bar: area range, rooms, floor */}
        <div data-no-drag className="grid grid-cols-2 gap-1.5">
          <Select
            label="Rooms"
            value={roomsValue}
            onChange={(v) => update({ rooms: v === "" ? [] : v === "5" ? ROOMS_5_PLUS : [Number(v)] })}
          >
            <option value="">Any rooms</option>
            {ROOMS.map((r) => (
              <option key={r} value={r}>
                {r === 5 ? "5+ rooms" : `${r} room${r > 1 ? "s" : ""}`}
              </option>
            ))}
          </Select>
          <Select
            label="Floor"
            value={filters.floor.length === 1 ? String(filters.floor[0]) : ""}
            onChange={(v) => update({ floor: v ? [Number(v)] : [] })}
          >
            <option value="">Any floor</option>
            {Array.from({ length: maxFloor }, (_, i) => i + 1).map((f) => (
              <option key={f} value={f}>
                Floor {f}
              </option>
            ))}
          </Select>
          <div className="col-span-2 flex items-center gap-1.5">
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500">Area</span>
            <Select
              label="Minimum area"
              value={filters.areaMin != null ? String(filters.areaMin) : ""}
              onChange={(v) => update({ areaMin: v ? Number(v) : null })}
              className="min-w-0 flex-1"
            >
              <option value="">Min area</option>
              {areaSteps.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
            <span className="text-[12px] text-ink-400">–</span>
            <Select
              label="Maximum area"
              value={filters.areaMax != null ? String(filters.areaMax) : ""}
              onChange={(v) => update({ areaMax: v ? Number(v) : null })}
              className="min-w-0 flex-1"
            >
              <option value="">Max area</option>
              {areaSteps.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Active filters: count, removable pills, reset all */}
        {activeCount > 0 && (
          <div data-no-drag className="flex items-center gap-2" data-active-filters={activeCount}>
            <span
              className="shrink-0 rounded-full bg-accent-600 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white"
              aria-label={`${activeCount} filters active`}
            >
              {activeCount}
            </span>
            <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto">
              {pills.map((pl) => (
                <button
                  key={pl.key}
                  type="button"
                  onClick={pl.clear}
                  aria-label={`Remove filter ${pl.label}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.06] py-0.5 pl-2.5 pr-1.5 text-[11.5px] font-medium text-ink-800 hover:bg-white/10"
                >
                  {pl.label}
                  <X className="h-3 w-3 text-ink-500" />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-accent-300 hover:text-accent-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t("list.resetAll")}
            </button>
          </div>
        )}
      </div>

      {/* More filters drawer */}
      {drawer && (
        <div
          id="unit-filter-drawer"
          data-no-drag
          className="scrollbar-thin max-h-[45%] shrink-0 animate-rise space-y-3 overflow-y-auto border-t border-white/5 px-4 py-3 2xl:px-5"
        >
          <FilterRow label="Section">
            {sections.map((s) => (
              <Chip key={s} on={filters.section.includes(s)} onClick={() => update({ section: toggle(filters.section, s).sort() })}>
                {s}
              </Chip>
            ))}
          </FilterRow>
          <FilterRow label="Type">
            {types.map((ty) => (
              <Chip
                key={ty.code}
                on={filters.type.includes(ty.code)}
                onClick={() => update({ type: toggle(filters.type, ty.code).sort() })}
              >
                {ty.code} · {ty.name}
              </Chip>
            ))}
          </FilterRow>
          <FilterRow label="Price">
            <Select
              label="Minimum price"
              value={filters.priceMin != null ? String(filters.priceMin) : ""}
              onChange={(v) => update({ priceMin: v ? Number(v) : null })}
            >
              <option value="">Min</option>
              {PRICE_STEPS.map((v) => (
                <option key={v} value={v}>
                  {formatPriceShort(v)}
                </option>
              ))}
            </Select>
            <span className="text-ink-400">–</span>
            <Select
              label="Maximum price"
              value={filters.priceMax != null ? String(filters.priceMax) : ""}
              onChange={(v) => update({ priceMax: v ? Number(v) : null })}
            >
              <option value="">Max</option>
              {PRICE_STEPS.map((v) => (
                <option key={v} value={v}>
                  {formatPriceShort(v)}
                </option>
              ))}
            </Select>
          </FilterRow>
          <FilterRow label="Status">
            {STATUSES.map((s) => (
              <Chip
                key={s}
                on={filters.status.includes(s)}
                onClick={() =>
                  update({ status: STATUSES.filter((x) => (x === s ? !filters.status.includes(s) : filters.status.includes(x))) })
                }
              >
                <StatusDot status={s} className="mr-1.5 inline-block" />
                {t(`list.${s}`)}
              </Chip>
            ))}
          </FilterRow>
          <FilterRow label="Sort">
            {SORTS.map(([k, l, sort]) => (
              <Chip key={k} on={sameSort(filters.sort, sort)} onClick={() => update({ sort })}>
                {l}
              </Chip>
            ))}
          </FilterRow>
          {drawerCount > 0 && (
            <button
              type="button"
              onClick={() => update({ section: [], type: [], priceMin: null, priceMax: null, status: [], sort: null })}
              className="text-[12px] font-semibold text-accent-300 hover:text-accent-200"
            >
              Clear these filters
            </button>
          )}
        </div>
      )}

      {/* Unit list */}
      <div
        ref={scroller}
        data-unit-scroll
        data-no-drag
        className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-white/5 px-3 py-3 2xl:px-4"
      >
        {filtered.length > 0 && (
          <p className="mb-2 px-1 text-[11.5px] font-medium text-ink-500" aria-live="polite">
            {t("list.showing", { x: visible.length, y: filtered.length })}
          </p>
        )}
        {filtered.length > 0 ? (
          <ul className="space-y-2">
            {visible.map((unit) => (
              <UnitCardView
                key={unit.id}
                unit={unit}
                fav={favSet.has(unit.id)}
                selected={selectedId === unit.id}
                onToggleFavorite={toggleFavorite}
                onSelect={setSelectedId}
                onLocate={locate}
              />
            ))}
          </ul>
        ) : (
          <EmptyState
            kind={units.length === 0 ? "project" : showFavoritesOnly && favorites.length === 0 ? "favourites" : "filters"}
            activeCount={activeCount}
            onReset={resetAll}
          />
        )}

        {limit < filtered.length && (
          <div ref={sentinel} aria-label={t("list.loadingMore")}>
            <ul className="mt-2 space-y-2">
              <UnitCardSkeleton />
              <UnitCardSkeleton />
            </ul>
          </div>
        )}
        {filtered.length > PAGE && limit >= filtered.length && (
          <p className="py-4 text-center text-[12px] text-ink-500">{t("list.end", { y: filtered.length })}</p>
        )}
        <div className="pb-safe" />
      </div>
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-500">{label}</p>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1 text-[12px] font-semibold tabular-nums transition-colors",
        on ? "border-accent-500 bg-accent-600 text-white" : "border-line text-ink-600 hover:border-ink-300 hover:text-ink-900"
      )}
    >
      {children}
    </button>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "h-8 rounded-full border bg-white/5 px-3 text-[12px] font-semibold focus:border-accent-500 focus:outline-none",
        value ? "border-accent-500 text-accent-300" : "border-line text-ink-700",
        className
      )}
    >
      {children}
    </select>
  );
}

/** No results: explains why and offers the way out. */
function EmptyState({
  kind,
  activeCount,
  onReset,
}: {
  kind: "project" | "favourites" | "filters";
  activeCount: number;
  onReset: () => void;
}) {
  const { t } = useI18n();
  const Icon = kind === "favourites" ? HeartOff : SearchX;
  const title = kind === "project" ? t("list.emptyProject") : kind === "favourites" ? t("list.emptyFav") : t("list.empty");
  const hint =
    kind === "project"
      ? t("list.emptyProjectHint")
      : kind === "favourites"
        ? t("list.emptyFavHint")
        : t("list.emptyHint", { n: activeCount });
  return (
    <div role="status" className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.05] text-ink-400">
        <Icon className="h-6 w-6" />
      </div>
      <p className="text-[15px] font-semibold text-ink-900">{title}</p>
      <p className="mt-1 max-w-[260px] text-[13px] text-ink-500">{hint}</p>
      {kind !== "project" && activeCount > 0 && (
        <button
          type="button"
          onClick={onReset}
          className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-accent-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t("list.reset")}
        </button>
      )}
    </div>
  );
}
