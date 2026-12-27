"use client";

import { create } from "zustand";
import { track } from "@/lib/analytics";

/**
 * Compare units (P10, 07-May-2027): up to 3 units picked from any list, kept in this browser.
 * A small Zustand store (like explorerSync) so ticking "Compare" on one card re-renders only that card.
 */
export const COMPARE_MAX = 3;
const KEY = "onyx.compare";

const load = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, COMPARE_MAX) : [];
  } catch {
    return [];
  }
};
const save = (ids: string[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {}
};

type CompareState = {
  ids: string[];
  /** set when a 4th unit was refused, so the tray can say why */
  full: number;
  toggle: (id: string, code?: string) => void;
  remove: (id: string) => void;
  set: (ids: string[]) => void;
  clear: () => void;
};

export const useCompare = create<CompareState>((setState, get) => ({
  ids: typeof window === "undefined" ? [] : load(),
  full: 0,
  toggle: (id, code) => {
    const ids = get().ids;
    if (ids.includes(id)) {
      const next = ids.filter((x) => x !== id);
      save(next);
      setState({ ids: next });
      return;
    }
    if (ids.length >= COMPARE_MAX) {
      setState({ full: Date.now() });
      return;
    }
    const next = [...ids, id];
    save(next);
    setState({ ids: next });
    track("compare_added", { unit_code: code ?? id, compare: next.length });
  },
  remove: (id) => {
    const next = get().ids.filter((x) => x !== id);
    save(next);
    setState({ ids: next });
  },
  set: (ids) => {
    const next = [...new Set(ids)].slice(0, COMPARE_MAX);
    save(next);
    setState({ ids: next });
  },
  clear: () => {
    save([]);
    setState({ ids: [] });
  },
}));

// keep tabs in step
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => e.key === KEY && useCompare.setState({ ids: load() }));
}
