"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Building2, LayoutGrid } from "lucide-react";
import { cn } from "@/utils/cn";
import { track } from "@/lib/analytics";

/**
 * Layouts / Facade toggle (P5 day 95). Both panels are rendered on the server; the toggle only switches which
 * one is visible, so it is instant and the facade image is lazy until first shown. Choice is kept in the URL hash
 * (#facade) so a shared link can open straight on the facade.
 */
export function LayoutFacadeToggle({ layout, facade, unitCode }: { layout: ReactNode; facade: ReactNode; unitCode: string }) {
  const [tab, setTab] = useState<"layout" | "facade">("layout");
  const [seen, setSeen] = useState(false);
  // a shared link ending in #facade opens on the facade (read after mount → no hydration mismatch)
  useEffect(() => {
    if (window.location.hash === "#facade") {
      setTab("facade");
      setSeen(true);
    }
  }, []);
  const pick = (t: "layout" | "facade") => {
    setTab(t);
    if (t === "facade") {
      setSeen(true);
      track("unit_facade_viewed", { unit: unitCode });
    }
    history.replaceState(null, "", t === "facade" ? "#facade" : window.location.pathname + window.location.search);
  };
  const btn = (t: "layout" | "facade", label: string, Icon: typeof LayoutGrid) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === t}
      aria-controls={`unit-${t}`}
      data-tab={t}
      onClick={() => pick(t)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors",
        tab === t ? "bg-accent-600 text-white" : "text-ink-500 hover:text-ink-900"
      )}
    >
      <Icon className="h-4 w-4" /> {label}
    </button>
  );
  return (
    <div data-view-toggle data-active={tab}>
      <div role="tablist" aria-label="Plan or facade" className="mb-4 inline-flex gap-1 rounded-full bg-canvas p-1 ring-1 ring-line">
        {btn("layout", "Layout", LayoutGrid)}
        {btn("facade", "Facade", Building2)}
      </div>
      <div id="unit-layout" role="tabpanel" hidden={tab !== "layout"}>
        {layout}
      </div>
      <div id="unit-facade" role="tabpanel" hidden={tab !== "facade"}>
        {seen ? facade : null}
      </div>
    </div>
  );
}
