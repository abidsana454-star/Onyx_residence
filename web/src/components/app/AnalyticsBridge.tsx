"use client";

import { useEffect, useRef } from "react";
import { useAppStore } from "@/store/AppStore";
import { useLocation } from "@/lib/router";
import { track } from "@/lib/analytics";

/** `unit_viewed` whenever a unit gets selected anywhere (list card, facade card, 3D room, 👁, favourites). Day 89. */
export function AnalyticsBridge() {
  const { selectedId, allUnits, activeProject } = useAppStore();
  const { pathname } = useLocation();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedId || selectedId === last.current) return;
    const u = allUnits.find((x) => x.id === selectedId);
    if (!u) return;
    last.current = selectedId;
    track("unit_viewed", { unit_code: u.code, building: u.building, floor: u.floor, status: u.status, project: activeProject.name, page: pathname });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, allUnits]);
  return null;
}
