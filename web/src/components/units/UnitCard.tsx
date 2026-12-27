import { memo } from "react";
import { BedDouble, Building2, Columns3, Compass, Eye, FileText, Heart, Maximize2 } from "lucide-react";
import { useCompare } from "@/store/compareStore";
import { Link } from "@/lib/router";
import { rememberListForBack } from "@/components/unit/BackToUnits";
import { unitPageHref } from "@/lib/unitDetail";
import type { Unit } from "@/data/units";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { UnitPlanMini } from "@/components/plan/UnitPlanMini";
import { cn } from "@/utils/cn";
import { formatArea, formatPrice } from "@/lib/format";
import { unitTypeCode, unitTypeName } from "@/lib/unitFilters";
import { useLocateUnit } from "./useLocateUnit";
import { useExplorerSync } from "@/store/explorerSync";

export { formatPrice } from "@/lib/format";

/** Store-connected card (design-system page and single cards). */
export function UnitCard({ unit }: { unit: Unit }) {
  const { isFavorite, toggleFavorite, selectedId, setSelectedId } = useAppStore();
  const locate = useLocateUnit();
  return <UnitCardView unit={unit} fav={isFavorite(unit.id)} selected={selectedId === unit.id} onToggleFavorite={toggleFavorite} onSelect={setSelectedId} onLocate={locate} />;
}

type ViewProps = {
  unit: Unit;
  fav: boolean;
  selected: boolean;
  onToggleFavorite: (id: string) => void;
  onSelect: (id: string | null) => void;
  /** 👁 — locate on the facade (stable function from useLocateUnit). */
  onLocate: (unit: Unit) => void;
};

/**
 * The card itself. Memoised and fed by props (not the store), so in a long list only the cards whose
 * unit / favourite / selection changed re-render — smooth with 500+ units (roadmap day 82).
 */
export const UnitCardView = memo(function UnitCardView({ unit, fav, selected, onToggleFavorite: toggleFavorite, onSelect: setSelectedId, onLocate }: ViewProps) {
  const { t, lang } = useI18n();
  const type = unitTypeCode(unit);
  const sold = unit.status === "sold";
  // Day 88: highlighted while its floor (or the unit itself) is hovered in the facade / 3D view.
  // A boolean selector → only the cards whose value flips re-render, not the whole list.
  const synced = useExplorerSync(
    (s) => s.hover?.source === "viewer" && s.hover.building === unit.building && s.hover.floor === unit.floor && (!s.hover.unitId || s.hover.unitId === unit.id)
  );
  const hoverIn = () => useExplorerSync.getState().setHover({ unitId: unit.id, building: unit.building, floor: unit.floor, source: "list" });
  const hoverOut = () => {
    const h = useExplorerSync.getState().hover;
    if (h?.source === "list" && h.unitId === unit.id) useExplorerSync.getState().setHover(null);
  };

  const statusBar = { available: "bg-available", reserved: "bg-reserved", sold: "bg-sold" }[unit.status];

  /** 👁 — locate the unit on the facade / 3D site: best camera angle + highlight (day 86). Filters stay in the URL. */
  const view = () => onLocate(unit);
  const iconBtn = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all active:scale-90";

  return (
    <li data-unit-card={unit.code} data-hover-sync={synced || undefined} className="[contain-intrinsic-size:auto_150px] [content-visibility:auto]">
      <div
        onPointerEnter={hoverIn}
        onPointerLeave={hoverOut}
        onFocus={hoverIn}
        onBlur={hoverOut}
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        onClick={() => setSelectedId(selected ? null : unit.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setSelectedId(selected ? null : unit.id);
          }
        }}
        className={cn(
          "group relative flex cursor-pointer items-stretch gap-3.5 overflow-hidden rounded-card border p-3.5 pl-4 transition-all duration-300",
          "bg-gradient-to-br from-white/[0.06] to-white/[0.015]",
          selected
            ? "border-accent-500/70 shadow-[0_0_0_1px_rgb(74_149_245/0.5),0_12px_40px_rgb(30_107_230/0.25)]"
            : synced
              ? "border-accent-400/80 from-accent-600/20 shadow-[0_0_0_1px_rgb(108_176_247/0.55)]"
              : "border-white/[0.07] hover:-translate-y-0.5 hover:border-white/15 hover:from-white/[0.09]",
          sold && !selected && "opacity-60"
        )}
      >
        {/* status accent bar */}
        <span className={cn("absolute inset-y-3 left-0 w-[3px] rounded-r-full", statusBar)} />

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-baseline gap-2 truncate">
                <span className="font-display text-[17px] font-semibold tracking-tight text-ink-950">{unit.code}</span>
                <span className="truncate text-[11px] font-semibold text-accent-300" title={`Type ${type} — ${unitTypeName(type)}`}>
                  {type} · {unitTypeName(type)}
                </span>
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">
                <Building2 className="h-3 w-3 shrink-0" strokeWidth={2} />
                <span className="truncate">
                  {t("list.section", { s: unit.building })} · {t("list.floor", { n: unit.floor })}
                </span>
              </p>
            </div>
            <div className="-mr-1 -mt-1 flex shrink-0 items-center">
              <button
                type="button"
                aria-label={t("list.view", { code: unit.code })}
                title={t("list.view", { code: unit.code })}
                onClick={(e) => {
                  e.stopPropagation();
                  view();
                }}
                className={cn(iconBtn, "text-ink-400 hover:bg-white/5 hover:text-ink-800")}
              >
                <Eye className="h-[17px] w-[17px]" strokeWidth={1.8} />
              </button>
              {unitPageHref(unit) && (
                <Link
                  to={unitPageHref(unit)!}
                  aria-label={`Open the page of ${unit.code}`}
                  title={`Open the page of ${unit.code}`}
                  data-unit-page-link
                  onClick={(e) => {
                    e.stopPropagation();
                    rememberListForBack();
                  }}
                  className={cn(iconBtn, "text-ink-400 hover:bg-white/5 hover:text-ink-800")}
                >
                  <FileText className="h-[17px] w-[17px]" strokeWidth={1.8} />
                </Link>
              )}
              <button
                type="button"
                aria-label={t("header.favorites")}
                aria-pressed={fav}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(unit.id);
                }}
                className={cn(iconBtn, fav ? "text-accent-400" : "text-ink-400 hover:bg-white/5 hover:text-ink-800")}
              >
                <Heart className={cn("h-[17px] w-[17px]", fav && "fill-current")} strokeWidth={1.8} />
              </button>
              <CompareButton id={unit.id} code={unit.code} className={iconBtn} />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-700">
            <span className="inline-flex items-center gap-1.5">
              <BedDouble className="h-3.5 w-3.5 text-ink-500" strokeWidth={1.8} />
              {t("list.rooms", { n: unit.rooms })}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Maximize2 className="h-3.5 w-3.5 text-ink-500" strokeWidth={1.8} />
              {formatArea(unit.area)}
            </span>
            <span className="inline-flex items-center gap-1.5" title="Facing">
              <Compass className="h-3.5 w-3.5 text-ink-500" strokeWidth={1.8} />
              {unit.orientation}
            </span>
          </div>

          <div className="mt-3 flex items-end justify-between gap-2 border-t border-white/[0.06] pt-3">
            <StatusBadge status={unit.status} />
            <p
              className={cn(
                "whitespace-nowrap text-right text-[15px] font-semibold tabular-nums tracking-tight",
                sold ? "text-ink-500 line-through decoration-ink-400" : "text-ink-950"
              )}
            >
              {unit.price ? formatPrice(unit.price, lang) : t("list.onRequest")}
            </p>
          </div>
        </div>

        {/* Mini plan thumbnail */}
        <div className="relative hidden w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/[0.03] ring-1 ring-inset ring-white/[0.06] min-[400px]:flex 2xl:w-[80px]">
          <UnitPlanMini unit={unit} className="h-11 w-auto 2xl:h-14 opacity-90 transition-opacity group-hover:opacity-100" />
        </div>
      </div>
    </li>
  );
});

/** Grey placeholder in the shape of a card, shown while units load / the next page is coming. */
/** "Compare" tick (P10): subscribes to its own slice of the compare store, so the memoised card isn't re-rendered. */
function CompareButton({ id, code, className }: { id: string; code: string; className: string }) {
  const on = useCompare((s) => s.ids.includes(id));
  const toggle = useCompare((s) => s.toggle);
  return (
    <button
      type="button"
      aria-label={on ? `Remove ${code} from compare` : `Compare ${code}`}
      title={on ? "Remove from compare" : "Compare (up to 3)"}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        toggle(id, code);
      }}
      className={cn(className, on ? "bg-accent-500/15 text-accent-400" : "text-ink-400 hover:bg-white/5 hover:text-ink-800")}
      data-compare-toggle
    >
      <Columns3 className="h-[17px] w-[17px]" strokeWidth={1.8} />
    </button>
  );
}

export function UnitCardSkeleton() {
  return (
    <li aria-hidden="true" className="flex animate-pulse items-stretch gap-3.5 rounded-card border border-white/[0.06] bg-white/[0.03] p-3.5 pl-4">
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-center gap-2">
          <span className="h-4 w-16 rounded bg-white/10" />
          <span className="h-3 w-20 rounded bg-white/[0.07]" />
        </div>
        <span className="block h-3 w-32 rounded bg-white/[0.07]" />
        <span className="block h-3 w-40 rounded bg-white/[0.07]" />
        <div className="flex items-center justify-between border-t border-white/[0.05] pt-3">
          <span className="h-5 w-20 rounded-full bg-white/[0.07]" />
          <span className="h-4 w-24 rounded bg-white/10" />
        </div>
      </div>
      <span className="hidden w-[60px] shrink-0 rounded-xl bg-white/[0.05] min-[400px]:block 2xl:w-[80px]" />
    </li>
  );
}
