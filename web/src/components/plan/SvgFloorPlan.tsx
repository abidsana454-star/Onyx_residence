"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Unit, UnitStatus } from "@/data/units";
import { cn } from "@/utils/cn";

const FILL: Record<UnitStatus, string> = { available: "#34D399", reserved: "#F5B942", sold: "#F87171" };
const norm = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
const cache = new Map<string, Promise<string | null>>();

/** Fetches `/floor-plans/<name>.svg`; resolves to null when there is no CAD plan for that floor. */
export function loadCadPlan(url: string): Promise<string | null> {
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(url)
        .then(async (r) => {
          if (!r.ok) return null;
          const text = await r.text();
          return /<svg[\s>]/i.test(text) ? sanitize(text) : null;
        })
        .catch(() => null)
    );
  }
  return cache.get(url)!;
}

/** CAD exports are files from outside the app: drop scripts, foreign objects, event handlers and javascript: links. */
function sanitize(text: string): string {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  if (doc.querySelector("parsererror")) return "";
  doc.querySelectorAll("script, foreignObject, iframe, object, embed").forEach((n) => n.remove());
  doc.querySelectorAll("*").forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      if (/^on/i.test(a.name) || (/href$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
    }
  });
  const svg = doc.documentElement;
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  return new XMLSerializer().serializeToString(svg);
}

/**
 * Draws a CAD-exported floor plan (docs/cad-svg-standard.md): every shape inside <g id="UNITS"> whose id matches a unit
 * code is coloured by that unit's status and clickable. Shapes without a matching unit stay neutral and inert.
 */
export function SvgFloorPlan({ markup, units, selectedId, onSelect, className }: { markup: string; units: Unit[]; selectedId: string | null; onSelect: (u: Unit) => void; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ u: Unit; x: number; y: number } | null>(null);
  const byKey = useMemo(() => new Map(units.map((u) => [norm(u.code), u])), [units]);

  // colour + tag the unit shapes whenever the markup, the statuses or the selection change
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    root.querySelectorAll<SVGElement>("#UNITS [id]").forEach((el) => {
      const u = byKey.get(norm(el.id));
      if (!u || (el.tagName.toLowerCase() === "g" && el.parentElement?.id !== "UNITS")) return;
      const on = u.id === selectedId;
      el.setAttribute("data-unit-id", u.id);
      el.setAttribute("data-status", u.status);
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.setAttribute("aria-label", `${u.code} · ${u.status}`);
      const paint = (n: SVGElement) => {
        n.style.fill = FILL[u.status];
        n.style.fillOpacity = on ? "0.75" : "0.38";
        n.style.stroke = FILL[u.status];
        n.style.strokeWidth = on ? "6" : "3";
        n.style.cursor = "pointer";
        n.style.transition = "fill-opacity .2s";
      };
      if (el.tagName.toLowerCase() === "g") el.querySelectorAll<SVGElement>("path, polygon, rect").forEach(paint);
      else paint(el);
    });
  }, [markup, byKey, selectedId]);

  const unitAt = (t: EventTarget | null) => {
    const id = (t as Element | null)?.closest?.("[data-unit-id]")?.getAttribute("data-unit-id");
    return id ? units.find((u) => u.id === id) ?? null : null;
  };

  return (
    <div className={cn("relative h-full w-full", className)}>
      <div
        ref={host}
        className="absolute inset-0 flex items-center justify-center p-2 [&>svg]:h-full [&>svg]:w-full [&>svg]:max-h-full"
        // markup was sanitised in loadCadPlan
        dangerouslySetInnerHTML={{ __html: markup }}
        onClick={(e) => {
          const u = unitAt(e.target);
          if (u) { e.stopPropagation(); onSelect(u); }
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          const u = unitAt(e.target);
          if (u) { e.preventDefault(); onSelect(u); }
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const u = unitAt(e.target);
          setTip(u ? { u, x: e.clientX, y: e.clientY } : null);
        }}
        onPointerLeave={() => setTip(null)}
      />
      {tip && (
        <div role="tooltip" className="pointer-events-none fixed z-[200] rounded-lg bg-black/85 px-2.5 py-1.5 text-[12px] font-semibold text-white shadow-lg" style={{ left: tip.x + 12, top: tip.y + 12 }}>
          {tip.u.code} · <span className="capitalize">{tip.u.status}</span>
        </div>
      )}
    </div>
  );
}
