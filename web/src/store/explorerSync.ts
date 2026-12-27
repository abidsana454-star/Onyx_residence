"use client";

import { create } from "zustand";

/**
 * List ↔ viewer sync (roadmap days 86–88).
 *
 * Why a separate Zustand store instead of the React-context AppStore:
 *  - hover changes many times per second. In a context every consumer (header, list, viewer, all cards) re-renders on
 *    every change; with Zustand each component subscribes to the one slice it reads (`useExplorerSync(s => …)`), so a
 *    hover re-renders only the card / polygon that actually changes (same lesson as the day-82 card memo).
 *  - the 3D scene and the facade read it from event handlers / effects without prop drilling.
 *  - no provider, ~1 kB, plain functions → easy to test.
 * Durable app state (projects, units, favourites, selection) stays in AppStore; only short-lived view sync lives here.
 */
export type MpView = "villa" | "tower" | "site";
const VIEW_KEY = "onyx.mpView.v2";

export type LocateRequest = { unitId: string; building: string; floor: number; orientation: string; nonce: number };
export type HoverTarget = { unitId: string | null; building: string; floor: number; source: "list" | "viewer" };
/** Units the list's filters currently match (null = no filter on → nothing is dimmed). */
export type FilterMatch = { ids: Set<string>; floors: Set<string> } | null;

type SyncState = {
  mpView: MpView;
  setMpView: (v: MpView) => void;
  locate: LocateRequest | null;
  requestLocate: (u: { id: string; building: string; floor: number; orientation: string }) => void;
  match: FilterMatch;
  setMatch: (m: FilterMatch) => void;
  hover: HoverTarget | null;
  setHover: (h: HoverTarget | null) => void;
};

function readView(): MpView {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return v === "villa" || v === "tower" || v === "site" ? v : "villa";
  } catch {
    return "villa";
  }
}

let nonce = 0;
export const floorKey = (b: string, f: number) => `${b}:${f}`;

export const useExplorerSync = create<SyncState>((set) => ({
  mpView: typeof window === "undefined" ? "villa" : readView(),
  setMpView: (mpView) => {
    try {
      localStorage.setItem(VIEW_KEY, mpView);
    } catch {
      /* ignore */
    }
    set({ mpView });
  },
  locate: null,
  requestLocate: (u) => set({ locate: { unitId: u.id, building: u.building, floor: u.floor, orientation: u.orientation, nonce: ++nonce } }),
  match: null,
  setMatch: (match) => set({ match }),
  hover: null,
  setHover: (hover) =>
    set((s) =>
      s.hover?.unitId === hover?.unitId && s.hover?.building === hover?.building && s.hover?.floor === hover?.floor && s.hover?.source === hover?.source ? s : { hover }
    ),
}));
