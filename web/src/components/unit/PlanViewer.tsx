"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Expand, Minus, Plus, RotateCcw, Shrink } from "lucide-react";
import { cn } from "@/utils/cn";
import { track } from "@/lib/analytics";

const MIN = 1;
const MAX = 6;

type View = { s: number; x: number; y: number };

/**
 * Zoomable plan viewer (P5 day 92): drag to pan, pinch / Ctrl+scroll / double-tap to zoom, + − reset buttons,
 * fullscreen (real Fullscreen API, CSS overlay fallback on iPhone). The transform is written straight to the DOM
 * inside requestAnimationFrame, so pinching never re-renders React → smooth on phones.
 */
export function PlanViewer({ children, label, unitCode }: { children: ReactNode; label: string; unitCode: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ s: 1, x: 0, y: 0 });
  const raf = useRef(0);
  const [zoomPct, setZoomPct] = useState(100);
  const [full, setFull] = useState(false);
  const [hint, setHint] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ d: number; mx: number; my: number; v: View } | null>(null);
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const tracked = useRef(false);

  const clamp = useCallback((v: View): View => {
    const el = boxRef.current;
    if (!el) return v;
    const s = Math.min(MAX, Math.max(MIN, v.s));
    const cw = el.clientWidth, ch = el.clientHeight;
    return { s, x: Math.min(0, Math.max(cw - cw * s, v.x)), y: Math.min(0, Math.max(ch - ch * s, v.y)) };
  }, []);

  const apply = useCallback(
    (v: View, commit = false) => {
      view.current = clamp(v);
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(() => {
        const el = innerRef.current;
        if (!el) return;
        const { s, x, y } = view.current;
        el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
        boxRef.current?.setAttribute("data-zoom", s.toFixed(2));
        boxRef.current?.style.setProperty("touch-action", s > 1.001 ? "none" : "pan-y");
      });
      if (commit) setZoomPct(Math.round(view.current.s * 100));
      if (!tracked.current && view.current.s > 1.05) {
        tracked.current = true;
        track("unit_plan_zoomed", { unit: unitCode });
      }
    },
    [clamp, unitCode]
  );

  /** Zoom by factor k around a point in box coordinates. */
  const zoomAt = useCallback(
    (k: number, px: number, py: number, commit = true) => {
      const v = view.current;
      const s = Math.min(MAX, Math.max(MIN, v.s * k));
      const r = s / v.s;
      apply({ s, x: px - (px - v.x) * r, y: py - (py - v.y) * r }, commit);
    },
    [apply]
  );
  const zoomCenter = (k: number) => {
    const el = boxRef.current;
    if (el) zoomAt(k, el.clientWidth / 2, el.clientHeight / 2);
  };
  const reset = useCallback(() => apply({ s: 1, x: 0, y: 0 }, true), [apply]);

  /* wheel: Ctrl/⌘ + scroll or a trackpad pinch zooms; plain scroll keeps scrolling the page (unless fullscreen) */
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    let hintTimer: ReturnType<typeof setTimeout>;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || full)) {
        setHint(true);
        clearTimeout(hintTimer);
        hintTimer = setTimeout(() => setHint(false), 1400);
        return;
      }
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      clearTimeout(hintTimer);
    };
  }, [zoomAt, full]);

  /* pointers: 1 = pan, 2 = pinch */
  const pos = (e: React.PointerEvent) => {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const p = pos(e);
    pointers.current.set(e.pointerId, p);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pts = [...pointers.current.values()];
    if (pts.length === 2) {
      const [a, b] = pts;
      gesture.current = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, v: { ...view.current } };
    } else if (pts.length === 1) {
      // double-tap / double-click → zoom in there (or back out)
      const now = performance.now(), lt = lastTap.current;
      if (now - lt.t < 300 && Math.hypot(p.x - lt.x, p.y - lt.y) < 30) {
        if (view.current.s > 1.5) reset();
        else zoomAt(2.5 / view.current.s, p.x, p.y);
        lastTap.current = { t: 0, x: 0, y: 0 };
      } else lastTap.current = { t: now, x: p.x, y: p.y };
      gesture.current = { d: 0, mx: p.x, my: p.y, v: { ...view.current } };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, pos(e));
    const pts = [...pointers.current.values()];
    const g = gesture.current;
    if (pts.length >= 2 && g.d > 0) {
      const [a, b] = pts;
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const s = Math.min(MAX, Math.max(MIN, (g.v.s * d) / g.d));
      const r = s / g.v.s;
      apply({ s, x: mx - (g.mx - g.v.x) * r, y: my - (g.my - g.v.y) * r });
    } else if (pts.length === 1 && view.current.s > 1.001) {
      apply({ ...g.v, x: g.v.x + pts[0].x - g.mx, y: g.v.y + pts[0].y - g.my });
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const pts = [...pointers.current.values()];
    // one finger left after a pinch → continue as a pan from here
    gesture.current = pts.length === 1 ? { d: 0, mx: pts[0].x, my: pts[0].y, v: { ...view.current } } : null;
    setZoomPct(Math.round(view.current.s * 100));
  };

  /* fullscreen: real API where available, CSS overlay otherwise (iPhone Safari) */
  const toggleFull = async () => {
    const el = boxRef.current?.parentElement;
    if (!full) {
      setFull(true);
      track("unit_plan_fullscreen", { unit: unitCode });
      try {
        if (el?.requestFullscreen) await el.requestFullscreen();
      } catch {
        /* overlay fallback is already on */
      }
    } else {
      setFull(false);
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    }
  };
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  // layout changes size → re-fit
  useEffect(() => {
    reset();
  }, [full, reset]);
  useEffect(() => {
    document.documentElement.style.overflow = full ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [full]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "+" || e.key === "=") zoomCenter(1.4);
    else if (e.key === "-") zoomCenter(1 / 1.4);
    else if (e.key === "0") reset();
    else return;
    e.preventDefault();
  };

  const btn = "grid h-9 w-9 place-items-center rounded-full text-ink-700 transition-colors hover:bg-white/10 hover:text-ink-950 disabled:opacity-35";
  return (
    <div
      className={cn("relative", full ? "fixed inset-0 z-[100] flex flex-col bg-canvas p-3 sm:p-6" : "")}
      data-plan-viewer
      data-fullscreen={full ? "true" : "false"}
    >
      <div
        ref={boxRef}
        tabIndex={0}
        role="application"
        aria-label={`${label}. Drag to move, pinch or Ctrl + scroll to zoom, double-tap to zoom in.`}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        data-zoom="1.00"
        className={cn(
          "relative select-none overflow-hidden rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent-400",
          zoomPct > 100 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in",
          full && "min-h-0 flex-1"
        )}
        style={{ touchAction: "pan-y" }}
      >
        <div
          ref={innerRef}
          className={cn("origin-top-left will-change-transform", full && "flex h-full w-full items-center justify-center [&_svg]:max-h-[calc(100dvh-7rem)] [&_svg]:w-auto [&_svg]:max-w-full")}
        >
          {children}
        </div>
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 top-3 mx-auto w-max rounded-full bg-black/70 px-3 py-1.5 text-[12px] font-medium text-white transition-opacity",
            hint ? "opacity-100" : "opacity-0"
          )}
        >
          Ctrl + scroll (⌘ + scroll on Mac) to zoom
        </div>
      </div>

      <div className={cn("mt-3 flex items-center justify-center", full && "shrink-0")}>
        <div className="flex items-center gap-0.5 rounded-full border border-line bg-surface/90 p-1 shadow-soft backdrop-blur">
          <button type="button" className={btn} onClick={() => zoomCenter(1 / 1.4)} disabled={zoomPct <= 100} aria-label="Zoom out">
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-14 text-center text-[12px] font-semibold tabular-nums text-ink-700" data-zoom-label aria-live="polite">
            {zoomPct}%
          </span>
          <button type="button" className={btn} onClick={() => zoomCenter(1.4)} disabled={zoomPct >= MAX * 100} aria-label="Zoom in">
            <Plus className="h-4 w-4" />
          </button>
          <span className="mx-1 h-5 w-px bg-line" />
          <button type="button" className={btn} onClick={reset} aria-label="Reset zoom">
            <RotateCcw className="h-4 w-4" />
          </button>
          <button type="button" className={btn} onClick={toggleFull} aria-label={full ? "Exit fullscreen" : "Fullscreen"} data-fullscreen-toggle>
            {full ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
