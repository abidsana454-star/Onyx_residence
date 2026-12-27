"use client";

import { memo, useCallback, useMemo, useState } from "react";
import { useNavigate } from "@/lib/router";
import type { Unit, UnitStatus } from "@/data/units";
import { useI18n } from "@/i18n/I18nProvider";
import { useExplorerSync } from "@/store/explorerSync";
import { unitPageHref } from "@/lib/unitDetail";
import { formatArea, formatPrice } from "@/lib/format";
import { cn } from "@/utils/cn";

const STATUSES: UnitStatus[] = ["available", "reserved", "sold"];
const TONE: Record<UnitStatus, string> = {
  available: "bg-available-soft text-available ring-available/30",
  reserved: "bg-reserved-soft text-reserved ring-reserved/30",
  sold: "bg-sold-soft text-sold ring-sold/30",
};

type Hover = { u: Unit; x: number; y: number } | null;

/** "A.1.01" → "01" (the unit's own number inside its floor). */
const shortCode = (code: string) => code.split(/[.\-_]/).pop() ?? code;

const Cell = memo(function Cell({ u, dim, onOpen, onHover }: { u: Unit; dim: boolean; onOpen: (u: Unit) => void; onHover: (h: Hover) => void }) {
  return (
    <button
      type="button"
      data-unit-cell={u.code}
      data-status={u.status}
      aria-label={`${u.code} · ${u.status}`}
      onClick={() => onOpen(u)}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover({ u, x: e.clientX, y: e.clientY })}
      onPointerMove={(e) => e.pointerType === "mouse" && onHover({ u, x: e.clientX, y: e.clientY })}
      onPointerLeave={() => onHover(null)}
      className={cn(
        "h-8 w-9 shrink-0 rounded-md text-[11px] font-semibold tabular-nums ring-1 ring-inset transition-[transform,opacity] hover:scale-110 active:scale-95",
        TONE[u.status],
        dim && "opacity-20"
      )}
    >
      {shortCode(u.code)}
    </button>
  );
});

/**
 * Availability grid: sections as columns, floors as rows, every unit one coloured cell.
 * - hover → unit info, click → the unit's page, cells that don't match the list's filters are dimmed
 * - legend with counts, horizontal scroll on phones
 * - 1,000+ units: floor rows use `content-visibility: auto`, so rows outside the screen are not painted/laid out,
 *   and cells are memoised (a status change re-renders only its own cell).
 */
export function AvailabilityGrid({ units, sections, onFallbackOpen }: { units: Unit[]; sections: string[]; onFallbackOpen?: (u: Unit) => void }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const match = useExplorerSync((s) => s.match);
  const [hover, setHover] = useState<Hover>(null);

  const { rows, counts, perSection } = useMemo(() => {
    const by = new Map<string, Unit[]>(); // `${floor}|${section}` → units
    const counts: Record<UnitStatus, number> & { total: number } = { total: 0, available: 0, reserved: 0, sold: 0 };
    const perSection = new Map<string, Record<UnitStatus, number> & { total: number }>(sections.map((s) => [s, { total: 0, available: 0, reserved: 0, sold: 0 }]));
    let top = 1;
    for (const u of units) {
      if (!sections.includes(u.building)) continue;
      const k = `${u.floor}|${u.building}`;
      (by.get(k) ?? by.set(k, []).get(k)!).push(u);
      counts[u.status]++;
      counts.total++;
      const ps = perSection.get(u.building)!;
      ps[u.status]++;
      ps.total++;
      top = Math.max(top, u.floor);
    }
    by.forEach((l) => l.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })));
    const rows = Array.from({ length: top }, (_, i) => top - i).map((f) => ({ f, cols: sections.map((s) => by.get(`${f}|${s}`) ?? []) }));
    return { rows, counts, perSection };
  }, [units, sections]);

  const open = useCallback(
    (u: Unit) => {
      const href = unitPageHref(u);
      if (href) navigate(href);
      else onFallbackOpen?.(u);
    },
    [navigate, onFallbackOpen]
  );

  return (
    <div data-availability-grid data-units={counts.total}>
      {/* legend + counts (numbers come from the same unit list as the cells) */}
      <ul className="mb-4 flex flex-wrap gap-2" aria-label={t("dash.gridLegend")}>
        {STATUSES.map((s) => (
          <li key={s} data-legend={s} className={cn("flex items-center gap-2 rounded-full px-3 py-1 text-[12px] font-semibold ring-1 ring-inset", TONE[s])}>
            <span className="capitalize">{t(`list.${s}` as never)}</span>
            <span className="tabular-nums" data-count={s}>{counts[s]}</span>
          </li>
        ))}
        <li className="flex items-center gap-2 rounded-full px-3 py-1 text-[12px] font-semibold text-ink-500 ring-1 ring-inset ring-white/10">
          {t("dash.total")} <span className="tabular-nums" data-count="total">{counts.total}</span>
        </li>
      </ul>

      {/* sections = columns, floors = rows; wide grids scroll sideways inside the card */}
      <div className="no-scrollbar max-h-[560px] touch-pan-x overflow-auto overscroll-contain rounded-xl border border-white/[0.06]">
        <div className="grid w-max min-w-full" style={{ gridTemplateColumns: `3rem repeat(${sections.length}, max-content)` }}>
          <div className="sticky left-0 top-0 z-20 bg-canvas" />
          {sections.map((s) => (
            <div key={s} className="sticky top-0 z-10 bg-canvas px-3 py-2 text-center text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-500">
              {t("mp.building", { b: s })}
              <span className="mt-0.5 block text-[11px] font-medium normal-case tracking-normal text-ink-400" data-section-counts={s}>
                <span className="text-available">{perSection.get(s)?.available}</span> · <span className="text-reserved">{perSection.get(s)?.reserved}</span> · <span className="text-sold">{perSection.get(s)?.sold}</span>
              </span>
            </div>
          ))}
          {rows.map((row) => (
            <div key={row.f} className="contents [content-visibility:auto] [contain-intrinsic-size:auto_40px]" data-floor-row={row.f}>
              <div className="sticky left-0 z-10 flex items-center bg-canvas px-2 text-[12px] font-medium tabular-nums text-ink-400">{t("mp.floorShort", { n: row.f })}</div>
              {row.cols.map((list, i) => (
                <div key={sections[i]} className="flex gap-1 border-l border-white/[0.05] px-3 py-1">
                  {list.length ? (
                    list.map((u) => <Cell key={u.id} u={u} dim={!!match && !match.ids.has(u.id)} onOpen={open} onHover={setHover} />)
                  ) : (
                    <span aria-hidden className="h-8 w-9 rounded-md border border-dashed border-white/[0.06]" />
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {hover && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-[200] w-52 rounded-xl border border-white/10 bg-surface/95 p-3 text-[12px] shadow-soft backdrop-blur"
          style={{ left: Math.min(hover.x + 14, (typeof window === "undefined" ? 9999 : window.innerWidth) - 220), top: hover.y + 14 }}
        >
          <p className="font-serif text-[16px] text-ink-950">{hover.u.code}</p>
          <p className={cn("mb-1 text-[11px] font-semibold uppercase tracking-wider", TONE[hover.u.status].split(" ")[1])}>{hover.u.status}</p>
          <p className="text-ink-500">
            {hover.u.rooms} · {formatArea(hover.u.area)}
          </p>
          {hover.u.price ? <p className="font-semibold text-ink-900">{formatPrice(hover.u.price)}</p> : null}
        </div>
      )}
    </div>
  );
}
