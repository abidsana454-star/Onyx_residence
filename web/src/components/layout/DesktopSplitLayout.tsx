import type { ReactNode } from "react";
import { ChevronLeft, List, PanelLeftClose } from "lucide-react";
import { useAppStore } from "@/store/AppStore";
import { useLocation } from "@/lib/router";
import { useI18n } from "@/i18n/I18nProvider";
import { UnitList } from "@/components/units/UnitList";
import { IconButton } from "@/components/ui/IconButton";
import { cn } from "@/utils/cn";

/**
 * Desktop layout (≥1024px): the viewer fills the whole stage, the unit list floats
 * on top of it as a dark glass panel (VELMY-style). Panel width: 340px @1280 → 460px @2560.
 */
export function DesktopSplitLayout({ children }: { children: ReactNode }) {
  const { panelCollapsed, setPanelCollapsed } = useAppStore();
  const { t } = useI18n();
  const { pathname } = useLocation();
  // 3D views run edge-to-edge under the glass panel; data pages (dashboard, plans) sit beside it.
  const fullBleed = pathname.startsWith("/masterplan") || pathname.startsWith("/3d-model");

  return (
    <div className="bg-stage relative min-h-0 flex-1 overflow-hidden [--panel-w:clamp(372px,25vw,460px)]">
      {/* Left panel */}
      <aside
        aria-label={t("list.title")}
        aria-hidden={panelCollapsed}
        inert={panelCollapsed}
        className={cn(
          "glass absolute bottom-4 left-4 top-4 z-10 w-[var(--panel-w)] overflow-hidden rounded-panel shadow-lift transition-[transform,opacity] duration-500 ease-[var(--ease-out-expo)]",
          panelCollapsed ? "pointer-events-none -translate-x-[calc(100%+2rem)] opacity-0" : "translate-x-0 opacity-100"
        )}
      >
        <UnitList
          className="h-full w-[var(--panel-w)]"
          headerSlot={
            <IconButton size="sm" aria-label={t("list.collapse")} title={t("list.collapse")} onClick={() => setPanelCollapsed(true)}>
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.8} />
            </IconButton>
          }
        />
      </aside>

      {/* Viewer */}
      <main
        className={cn(
          "absolute inset-0 overflow-hidden transition-[padding] duration-500 ease-[var(--ease-out-expo)]",
          !fullBleed && !panelCollapsed && "pl-[calc(var(--panel-w)+1rem)]"
        )}
      >
        {children}

        {/* Collapse / expand handle on the panel edge */}
        <button
          type="button"
          onClick={() => setPanelCollapsed(!panelCollapsed)}
          aria-label={panelCollapsed ? t("list.expand") : t("list.collapse")}
          aria-expanded={!panelCollapsed}
          title={panelCollapsed ? t("list.expand") : t("list.collapse")}
          className={cn(
            "glass group absolute top-1/2 z-20 flex h-16 w-6 -translate-y-1/2 items-center justify-center rounded-r-xl border-l-0 text-ink-500 shadow-soft transition-[left,width,color] duration-500 ease-[var(--ease-out-expo)] hover:w-7 hover:text-ink-900",
            panelCollapsed ? "left-0" : "left-[calc(var(--panel-w)+1rem)]"
          )}
        >
          <ChevronLeft className={cn("h-4 w-4 transition-transform duration-500", panelCollapsed && "rotate-180")} />
        </button>

        {/* Floating "show list" pill when collapsed */}
        {panelCollapsed && (
          <button
            type="button"
            onClick={() => setPanelCollapsed(false)}
            className="absolute left-10 top-5 z-20 inline-flex animate-rise items-center gap-2 rounded-full bg-accent-600 px-4 py-2.5 text-[13px] font-semibold text-white shadow-lift transition-colors hover:bg-accent-700"
          >
            <List className="h-4 w-4" />
            {t("list.expand")}
          </button>
        )}
      </main>
    </div>
  );
}
