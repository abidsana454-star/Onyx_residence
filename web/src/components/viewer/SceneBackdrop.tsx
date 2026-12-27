"use client";

import { useCallback, useEffect, useState } from "react";
import { Moon, Sun, Sunset } from "lucide-react";
import { cn } from "@/utils/cn";

/**
 * Sky behind every live 3D view (3D Model page, 3D Site, custom projects).
 * The WebGL canvases are transparent, so this CSS layer is the background; the 3D scenes read
 * the same preset to colour their ground and haze so the horizon blends into the sky.
 */
export type BackdropKey = "day" | "dusk" | "night";

export const BACKDROPS: Record<
  BackdropKey,
  { label: string; sky: string; clouds: string; ground: number; groundEdge: string; fog: number; icon: typeof Sun }
> = {
  day: {
    label: "Day",
    sky: "linear-gradient(180deg, #3f7fd0 0%, #6fa6e3 30%, #b7d4ef 58%, #e4edf3 72%, #c9d6c4 100%)",
    clouds:
      "radial-gradient(38% 9% at 22% 22%, rgb(255 255 255 / .55), transparent 70%), radial-gradient(30% 7% at 70% 14%, rgb(255 255 255 / .45), transparent 70%), radial-gradient(26% 6% at 88% 34%, rgb(255 255 255 / .35), transparent 70%)",
    ground: 0x6f8f55,
    groundEdge: "#c9d6c4",
    fog: 0xdfe8ee,
    icon: Sun,
  },
  dusk: {
    label: "Dusk",
    sky: "linear-gradient(180deg, #0d1b3d 0%, #2b3a6e 28%, #7a5c8e 50%, #e0896a 64%, #f6c48a 72%, #43414a 100%)",
    clouds:
      "radial-gradient(40% 7% at 30% 40%, rgb(255 190 150 / .35), transparent 70%), radial-gradient(30% 6% at 76% 30%, rgb(255 170 140 / .28), transparent 70%)",
    ground: 0x4a5340,
    groundEdge: "#43414a",
    fog: 0xc98b77,
    icon: Sunset,
  },
  night: {
    label: "Night",
    sky: "radial-gradient(120% 80% at 50% 0%, #1c3a3f 0%, transparent 60%), radial-gradient(90% 60% at 80% 100%, rgb(47 111 120 / .22) 0%, transparent 70%), linear-gradient(180deg, #0c2226 0%, #040b0c 100%)",
    clouds:
      "radial-gradient(1px 1px at 12% 18%, #fff, transparent), radial-gradient(1px 1px at 28% 8%, #fff, transparent), radial-gradient(1.5px 1.5px at 46% 22%, #dbe7ff, transparent), radial-gradient(1px 1px at 63% 12%, #fff, transparent), radial-gradient(1px 1px at 78% 26%, #fff, transparent), radial-gradient(1.5px 1.5px at 90% 9%, #dbe7ff, transparent), radial-gradient(1px 1px at 8% 38%, #fff, transparent), radial-gradient(1px 1px at 55% 36%, #fff, transparent)",
    ground: 0x15272a,
    groundEdge: "#061214",
    fog: 0x0c2226,
    icon: Moon,
  },
};

const KEY = "onyx.backdrop";
const EVENT = "onyx:backdrop";

function read(): BackdropKey {
  try {
    const v = localStorage.getItem(KEY) as BackdropKey | null;
    return v && v in BACKDROPS ? v : "day";
  } catch {
    return "day";
  }
}

/** Current sky preset, shared by every 3D view and remembered in this browser. */
export function useBackdrop(): [BackdropKey, (k: BackdropKey) => void] {
  const [key, setKey] = useState<BackdropKey>("day");
  useEffect(() => {
    setKey(read());
    const sync = () => setKey(read());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  const set = useCallback((k: BackdropKey) => {
    try {
      localStorage.setItem(KEY, k);
    } catch {
      /* ignore */
    }
    setKey(k);
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [key, set];
}

/** The sky itself — put it first inside a `relative` container, the 3D canvas goes on top. */
export function SceneBackdrop({ preset, className }: { preset: BackdropKey; className?: string }) {
  const b = BACKDROPS[preset];
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 transition-[background] duration-700", className)} style={{ background: b.sky }}>
      <div className="absolute inset-0" style={{ background: b.clouds }} />
      {/* soft vignette keeps UI on top readable */}
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_45%,transparent_55%,rgb(6_11_24/0.45)_100%)]" />
    </div>
  );
}

/** Small Day / Dusk / Night switch. */
export function BackdropSwitcher({ value, onChange, className }: { value: BackdropKey; onChange: (k: BackdropKey) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label="Background" className={cn("flex gap-0.5 rounded-full bg-surface/90 p-1 shadow-soft ring-1 ring-line backdrop-blur", className)}>
      {(Object.keys(BACKDROPS) as BackdropKey[]).map((k) => {
        const { icon: Icon, label } = BACKDROPS[k];
        const on = k === value;
        return (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={on}
            title={`${label} background`}
            onClick={() => onChange(k)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold transition-colors",
              on ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
