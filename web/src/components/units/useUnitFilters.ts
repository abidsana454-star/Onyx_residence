"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EMPTY_FILTERS, filtersToParams, FILTER_KEYS, parseFilters, type UnitFilters } from "@/lib/unitFilters";

/** Old param names (before day 81) — removed from the URL when the filters are written. */
const LEGACY_KEYS = ["amin", "pmin", "pmax"];

const readUrl = () => parseFilters(new URLSearchParams(window.location.search));

/** Current URL with the filter params replaced (b / f / fav and anything else are kept). */
function urlWith(f: UnitFilters) {
  const p = new URLSearchParams(window.location.search);
  for (const k of [...FILTER_KEYS, ...LEGACY_KEYS]) p.delete(k);
  filtersToParams(f).forEach((v, k) => p.set(k, v));
  const qs = p.toString();
  return window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash;
}
const here = () => window.location.pathname + window.location.search + window.location.hash;

/**
 * Unit-list filters with the URL as the source of truth (roadmap day 81).
 *  - every filter change adds a browser-history entry → Back / Forward step through the filters;
 *  - typing in the search box only replaces the current entry (no entry per letter);
 *  - Back / Forward (popstate) and tab switches read the filters back from the URL;
 *  - params use the API names, so a copied link reproduces the list (and works against the API).
 */
export function useUnitFilters() {
  const [filters, setFilters] = useState<UnitFilters>(() => (typeof window === "undefined" ? EMPTY_FILTERS : readUrl()));
  const latest = useRef(filters);
  latest.current = filters;

  // URL → state on Back / Forward, and when the route changes (pathname is passed in by the caller's effect below)
  useEffect(() => {
    const sync = () => {
      const fromUrl = readUrl();
      if (JSON.stringify(fromUrl) !== JSON.stringify(latest.current)) setFilters(fromUrl);
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  /** Apply a change: state + URL (push = new history entry, replace = same entry). */
  const commit = useCallback((next: UnitFilters, mode: "push" | "replace") => {
    setFilters(next);
    const url = urlWith(next);
    if (url === here()) return;
    // Next.js keeps its router in sync with native pushState / replaceState (state arg must be null).
    if (mode === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }, []);

  const update = useCallback(
    (patch: Partial<UnitFilters>) => {
      const next = { ...latest.current, ...patch };
      const onlySearch = Object.keys(patch).every((k) => k === "q");
      commit(next, onlySearch ? "replace" : "push");
    },
    [commit]
  );
  const reset = useCallback(() => commit(EMPTY_FILTERS, "push"), [commit]);

  /** Re-read the URL (after a route change the explorer keeps this hook alive). */
  const resync = useCallback(() => {
    const fromUrl = readUrl();
    if (JSON.stringify(fromUrl) !== JSON.stringify(latest.current)) setFilters(fromUrl);
  }, []);

  return { filters, update, reset, resync };
}
