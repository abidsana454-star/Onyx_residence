import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { UnitList } from "@/components/units/UnitList";
import { cn } from "@/utils/cn";

type Snap = "peek" | "half" | "full";
const PEEK = 92; // px visible: grabber + title row
const TOP_GAP = 12; // px gap left above sheet at full

/**
 * Mobile layout (<1024px): viewer on top, unit list as a draggable bottom sheet.
 */
export function MobileSheetLayout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { showFavoritesOnly, selectedBuilding, selectedFloor } = useAppStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  const [snap, setSnap] = useState<Snap>("half");
  const [dragVisible, setDragVisible] = useState<number | null>(null);
  const drag = useRef<{ startY: number; startVisible: number; lastY: number; lastT: number; v: number; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    setH(el.clientHeight);
    return () => ro.disconnect();
  }, []);

  const snapValue = useCallback(
    (s: Snap) => {
      if (s === "peek") return PEEK;
      if (s === "half") return Math.round(h * 0.5);
      return h - TOP_GAP;
    },
    [h]
  );

  // Open the sheet when favorites filter is toggled from the header
  useEffect(() => {
    if (showFavoritesOnly) setSnap((s) => (s === "peek" ? "half" : s));
  }, [showFavoritesOnly]);

  // When a building is picked on the masterplan, keep the plan visible and show matching units
  useEffect(() => {
    if (selectedBuilding) setSnap("peek");
  }, [selectedBuilding, selectedFloor]);

  const sheetHeight = Math.max(h - TOP_GAP, PEEK);
  const visible = dragVisible ?? snapValue(snap);
  const translate = sheetHeight - visible;

  const onPointerDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("input, button, a, [data-no-drag]")) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startVisible: visible, lastY: e.clientY, lastT: performance.now(), v: 0, moved: false };
  };

  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.startY;
    if (Math.abs(dy) > 4) d.moved = true;
    const now = performance.now();
    d.v = (e.clientY - d.lastY) / Math.max(now - d.lastT, 1);
    d.lastY = e.clientY;
    d.lastT = now;
    const next = Math.min(Math.max(d.startVisible - dy, PEEK - 24), h - TOP_GAP + 16);
    setDragVisible(next);
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      // Tap on grabber/header cycles snap points
      setSnap((s) => (s === "peek" ? "half" : s === "half" ? "full" : "peek"));
      setDragVisible(null);
      return;
    }
    const current = dragVisible ?? visible;
    const order: Snap[] = ["peek", "half", "full"];
    const nearest = order.reduce(
      (best, s) => (Math.abs(snapValue(s) - current) < Math.abs(snapValue(best) - current) ? s : best),
      "half" as Snap
    );
    let target: Snap = nearest;
    if (Math.abs(d.v) > 0.5) {
      // Fling: go to the next snap point in the fling direction
      if (d.v < 0) target = order.find((s) => snapValue(s) > current + 1) ?? "full";
      else target = [...order].reverse().find((s) => snapValue(s) < current - 1) ?? "peek";
    }
    setSnap(target);
    setDragVisible(null);
  };

  return (
    <div ref={containerRef} className="bg-stage relative min-h-0 flex-1 overflow-hidden">
      {/* Viewer fills the space; bottom padding keeps content clear of the peeking sheet */}
      <main
        className="absolute inset-0 transition-[padding] duration-500 ease-[var(--ease-out-expo)]"
        style={{ paddingBottom: snap === "peek" ? PEEK : Math.max(snapValue("half"), PEEK) }}
      >
        {children}
      </main>

      {/* Scrim when sheet is fully open */}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 bg-black transition-opacity duration-300",
          snap === "full" && dragVisible === null ? "opacity-20" : "opacity-0"
        )}
      />

      {/* Bottom sheet */}
      <section
        aria-label={t("list.title")}
        className={cn(
          "absolute inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-[24px] border-t border-white/10 bg-[#0d1526]/95 backdrop-blur-xl shadow-sheet will-change-transform",
          dragVisible === null && "transition-transform duration-500 ease-[var(--ease-out-expo)]"
        )}
        style={{ height: sheetHeight, transform: `translate3d(0, ${translate}px, 0)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="flex shrink-0 touch-none justify-center pb-0 pt-2.5" role="separator" aria-label={t("sheet.handle")}>
          <span className="h-1.5 w-10 rounded-full bg-ink-200" />
        </div>
        <UnitList className="min-h-0 flex-1" headerClassName="touch-none pt-2" />
      </section>
    </div>
  );
}
