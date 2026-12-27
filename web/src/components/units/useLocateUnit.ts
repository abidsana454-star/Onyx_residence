"use client";

import { useCallback, useRef } from "react";
import type { Unit } from "@/data/units";
import { TOWER, VILLA, VILLA_BLOCKS } from "@/data/projects";
import { useAppStore } from "@/store/AppStore";
import { useExplorerSync, type MpView } from "@/store/explorerSync";
import { useLocation, useNavigate } from "@/lib/router";
import { track } from "@/lib/analytics";

/** Which masterplan view shows a unit's building: the villa / tower renders, otherwise the 3D site. */
export function viewForBuilding(building: string, builtinProject: boolean): MpView {
  if (!builtinProject) return "site";
  if (building === VILLA.code || VILLA_BLOCKS.some((b) => b.code === building)) return "villa";
  if (building === TOWER.code) return "tower";
  return "site";
}

/** Unit orientation → 3D camera azimuth (0 = front / south, π/2 = east, π = north, -π/2 = west). */
export function orientationAz(o: string): number | null {
  const map: Record<string, number> = { S: 0, SE: Math.PI / 4, E: Math.PI / 2, NE: (3 * Math.PI) / 4, N: Math.PI, NW: (-3 * Math.PI) / 4, W: -Math.PI / 2, SW: -Math.PI / 4 };
  return map[o.toUpperCase()] ?? null;
}

/**
 * 👁 "locate on facade" (roadmap day 86): open the masterplan view that contains the unit, turn the camera to the angle
 * where it is best seen and highlight it. Filters stay in the URL.
 */
export function useLocateUnit() {
  const { activeProject } = useAppStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const setMpView = useExplorerSync((s) => s.setMpView);
  const requestLocate = useExplorerSync((s) => s.requestLocate);
  // Stable function (cards are memoised — a changing callback would re-render every card)
  const latest = useRef({ builtin: !!activeProject.builtin, pathname, navigate });
  latest.current = { builtin: !!activeProject.builtin, pathname, navigate };
  return useCallback(
    (unit: Unit, opts: { builtinProject?: boolean } = {}) => {
      const l = latest.current;
      const view = viewForBuilding(unit.building, opts.builtinProject ?? l.builtin);
      setMpView(view);
      track("unit_located", { unit_code: unit.code, building: unit.building, view });
      // The masterplan applies the selection when it handles the request (see MasterplanPage). Selecting here,
      // before the route change, made the list rewrite the URL mid-navigation and cancel it.
      requestLocate(unit);
      if (l.pathname !== "/masterplan") l.navigate("/masterplan" + window.location.search);
    },
    [requestLocate, setMpView]
  );
}
