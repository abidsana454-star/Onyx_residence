"use client";

import { useEffect, useState } from "react";
import { Columns3, X } from "lucide-react";
import { useAppStore } from "@/store/AppStore";
import { COMPARE_MAX, useCompare } from "@/store/compareStore";
import { Link, useLocation } from "@/lib/router";
import { cn } from "@/utils/cn";

/**
 * Bar at the bottom while units are picked for comparing (P10): their codes, remove buttons and "Compare".
 * Hidden on the compare page itself. Says so when a 4th unit is refused.
 */
export function CompareTray() {
  const ids = useCompare((s) => s.ids);
  const full = useCompare((s) => s.full);
  const remove = useCompare((s) => s.remove);
  const clear = useCompare((s) => s.clear);
  const { allUnits } = useAppStore();
  const { pathname } = useLocation();
  const [warn, setWarn] = useState(false);
  useEffect(() => {
    if (!full) return;
    setWarn(true);
    const t = setTimeout(() => setWarn(false), 2600);
    return () => clearTimeout(t);
  }, [full]);
  if (!ids.length || pathname.startsWith("/compare") || pathname.startsWith("/admin")) return null;
  const units = ids.map((id) => allUnits.find((u) => u.id === id)).filter(Boolean);
  const href = `/compare?u=${ids.map(encodeURIComponent).join(",")}`;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-3" data-compare-tray>
      <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-line bg-surface/95 p-1.5 pl-4 shadow-2xl backdrop-blur-xl">
        <Columns3 className="h-4 w-4 shrink-0 text-accent-400" />
        <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
          {units.map((u) => (
            <span key={u!.id} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-[12px] font-medium text-ink-800">
              {u!.code}
              <button type="button" aria-label={`Remove ${u!.code}`} onClick={() => remove(u!.id)} className="text-ink-400 hover:text-ink-900">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {Array.from({ length: COMPARE_MAX - units.length }).map((_, k) => (
            <span key={k} className="hidden h-6 w-14 shrink-0 rounded-full border border-dashed border-line sm:inline-block" aria-hidden />
          ))}
        </div>
        <span className={cn("shrink-0 text-[12px] text-amber-400 transition-opacity", warn ? "opacity-100" : "hidden opacity-0")} role="status">
          Up to {COMPARE_MAX}
        </span>
        <button type="button" onClick={clear} className="shrink-0 px-2 text-[12px] text-ink-500 hover:text-ink-900">
          Clear
        </button>
        <Link
          to={href}
          className={cn(
            "shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition",
            units.length >= 2 ? "bg-accent-500 text-white hover:bg-accent-600" : "pointer-events-none bg-canvas text-ink-400"
          )}
          aria-disabled={units.length < 2}
          data-compare-open
        >
          Compare {units.length}
        </Link>
      </div>
    </div>
  );
}
