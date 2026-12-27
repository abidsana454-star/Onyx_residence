"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, DoorOpen, Hand, Layers, Minus, Moon, Plus, RotateCcw, Sun, X } from "lucide-react";
import type { Unit, UnitStatus } from "@/data/units";
import { useI18n } from "@/i18n/I18nProvider";
import { formatArea, formatPrice } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn } from "@/utils/cn";
import { useExplorerSync, type LocateRequest } from "@/store/explorerSync";

/** Visible size of a floor in one frame: polygon area in % of the image (shoelace), corrected for the aspect ratio. */
function polyArea(polys: [number, number][][], aspect: number) {
  let a = 0;
  for (const p of polys) {
    let s = 0;
    for (let i = 0; i < p.length; i++) {
      const [x1, y1] = p[i],
        [x2, y2] = p[(i + 1) % p.length];
      s += x1 * y2 - x2 * y1;
    }
    a += Math.abs(s) / 2;
  }
  return a * aspect;
}

/** masks.json written by tools/masks/build_masks.py */
type MaskFile = {
  frames: number;
  floors: number;
  sizes: number[];
  aspect: number;
  items: { floor: number; b?: number; polys: [number, number][][] }[][];
  /** several buildings in one render: index → code (null = the main model = `building` prop) */
  buildings?: { code: string | null; floors: number }[];
};

type FloorInfo = { floor: number; units: Unit[]; available: number; reserved: number; sold: number; minPrice: number | null };

const FILL: Record<UnitStatus, string> = { available: "52 211 153", reserved: "245 185 66", sold: "248 113 113" };

/** Night look of a daylight render: darker, cooler, a little more contrast. */
const NIGHT_FILTER = "brightness(0.38) contrast(1.15) saturate(0.7) hue-rotate(-12deg)";
/** How brightly a floor is lit at night (0 = dark): fixed per floor so it doesn't flicker while turning. */
function litLevel(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const r = ((h >>> 0) % 1000) / 1000;
  return r < 0.12 ? 0 : 0.55 + r * 0.45;
}

/**
 * VELMY-style render viewer: a turntable of pre-rendered frames with clickable floor masks.
 *  - progressive loading (current frame first), responsive frame size (640 / 1280 / 1920)
 *  - drag / arrow buttons / ← → keys to rotate, wheel / pinch / buttons to zoom, drag to pan when zoomed
 *  - SVG overlay: hover = status colour + tooltip, click = floor card
 */
export function FrameViewer({
  base,
  building,
  units,
  selectedFloor,
  onSelectFloor,
  onOpenFloorPlan,
  onSelectUnit,
  unitFloor = (f: number) => f,
  floorLabel,
  openLabel = "Open floor plan",
  selectedBuilding,
  onSelect,
  locate,
  selectedUnitId,
  onInterior,
  className,
}: {
  base: string;
  building: string;
  units: Unit[];
  selectedFloor: number | null;
  onSelectFloor: (f: number | null) => void;
  onOpenFloorPlan: (f: number, b: string) => void;
  onSelectUnit: (id: string) => void;
  /** which unit floor a mask floor belongs to (villas: the whole house = floor 1) */
  unitFloor?: (maskFloor: number) => number;
  /** custom title for a floor (villas: "15 villa plans") */
  floorLabel?: (maskFloor: number) => string;
  openLabel?: string;
  /** multi-building renders: which building the selected floor belongs to (default: `building`) */
  selectedBuilding?: string | null;
  /** multi-building renders: called instead of onSelectFloor with the building code */
  onSelect?: (b: string | null, f: number | null) => void;
  /** 👁 request from the list: turn to the frame where this floor is biggest and highlight it (day 86) */
  locate?: LocateRequest | null;
  /** highlighted unit in the floor card */
  selectedUnitId?: string | null;
  /** shows an "Interior" button that opens the rooms (renders) of this building */
  onInterior?: () => void;
  className?: string;
}) {
  const { t, lang } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const [masks, setMasks] = useState<MaskFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [frame, setFrame] = useState(0);
  const [loaded, setLoaded] = useState<boolean[]>([]);
  const [size, setSize] = useState(1280);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hover, setHover] = useState<{ code: string; floor: number; x: number; y: number } | null>(null);
  const [hintSeen, setHintSeen] = useState(false);
  // Day / Night: at night the render is darkened and every floor glows with warm gold window light
  const [night, setNightState] = useState(false);
  useEffect(() => {
    try {
      setNightState(localStorage.getItem("onyx.frames.lighting") === "night");
    } catch {
      /* private mode */
    }
  }, []);
  const setNight = (v: boolean) => {
    setNightState(v);
    try {
      localStorage.setItem("onyx.frames.lighting", v ? "night" : "day");
    } catch {
      /* private mode */
    }
  };
  const [flash, setFlash] = useState<string | null>(null); // `${code}:${floor}` pulsing after a locate
  // Day 87: floors with units that match the list's filters stay bright, the rest of the render is dimmed
  const match = useExplorerSync((s) => s.match);
  // Day 88: card hovered in the list → outline its floor here
  const listHover = useExplorerSync((s) => (s.hover?.source === "list" ? s.hover : null));
  const drag = useRef<{ x: number; y: number; frame: number; pan: { x: number; y: number }; moved: boolean } | null>(null);
  const pinch = useRef<{ d: number; zoom: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  /* ---------- data ---------- */
  useEffect(() => {
    let off = false;
    fetch(`${base}/masks.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`masks.json: HTTP ${r.status}`))))
      .then((m: MaskFile) => !off && (setMasks(m), setLoaded(new Array(m.frames).fill(false))))
      .catch((e) => !off && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      off = true;
    };
  }, [base]);

  // responsive frame width: smallest size that covers the box at device pixel ratio
  useEffect(() => {
    const el = boxRef.current;
    if (!el || !masks) return;
    const pick = () => {
      setBox({ w: el.clientWidth, h: el.clientHeight });
      const need = el.clientWidth * Math.min(window.devicePixelRatio || 1, 2) * zoom;
      setSize(masks.sizes.find((s) => s >= need) ?? masks.sizes[masks.sizes.length - 1]);
    };
    pick();
    const ro = new ResizeObserver(pick);
    ro.observe(el);
    return () => ro.disconnect();
  }, [masks, zoom]);

  const src = useCallback((i: number) => `${base}/${size}/${i}.webp`, [base, size]);

  // progressive preload: current frame, then neighbours outward
  useEffect(() => {
    if (!masks) return;
    let cancelled = false;
    const n = masks.frames;
    const order = [0];
    for (let k = 1; k <= n / 2; k++) order.push(k % n, (n - k) % n);
    const seen = new Set<number>();
    const load = (i: number) =>
      new Promise<void>((res) => {
        const img = new Image();
        img.onload = img.onerror = () => res();
        img.src = src(i);
      }).then(() => {
        if (!cancelled) setLoaded((l) => (l[i] ? l : Object.assign([...l], { [i]: true })));
      });
    // M1 day 123 (performance): the whole turntable is 36 frames (~3–4 MB). Show the current frame first, its
    // neighbours next, and fetch the rest only when the buyer starts turning — or a few seconds after the page
    // has settled — so the first view isn't competing with 30 images on a slow 4G line.
    let goRest: () => void = () => {};
    const restReady = new Promise<void>((r) => (goRest = r));
    const timer = window.setTimeout(() => goRest(), 3500);
    const box = boxRef.current;
    box?.addEventListener("pointerdown", goRest, { once: true });
    box?.addEventListener("wheel", goRest, { once: true, passive: true });
    (async () => {
      const queue = order.filter((i) => !seen.has(i) && (seen.add(i), true));
      const first = queue.shift();
      if (first !== undefined) await load(first);
      const worker = async () => {
        while (!cancelled && queue.length) await load(queue.shift()!);
      };
      const near = queue.splice(0, 4); // ±2 frames: the first drag is smooth right away
      await Promise.all(near.map((i) => load(i)));
      await restReady;
      if (!cancelled) await Promise.all([worker(), worker(), worker(), worker()]);
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      box?.removeEventListener("pointerdown", goRest);
      box?.removeEventListener("wheel", goRest);
    };
  }, [masks, src]);

  const codes = useMemo(
    () => new Set([building, ...(masks?.buildings ?? []).map((b) => b.code).filter((c): c is string => !!c)]),
    [building, masks]
  );
  const codeOf = useCallback(
    (it: { b?: number }) => (it.b != null ? (masks?.buildings?.[it.b]?.code ?? building) : building),
    [masks, building]
  );
  const inView = useMemo(() => units.filter((u) => codes.has(u.building)).map((u) => u.id), [units, codes]);
  const floors = useMemo(() => {
    const map = new Map<string, FloorInfo>();
    for (const u of units) {
      if (!codes.has(u.building)) continue;
      const key = `${u.building}:${u.floor}`;
      const f = map.get(key) ?? { floor: u.floor, units: [], available: 0, reserved: 0, sold: 0, minPrice: null };
      f.units.push(u);
      f[u.status]++;
      if (u.price && u.status !== "sold") f.minPrice = f.minPrice == null ? u.price : Math.min(f.minPrice, u.price);
      map.set(key, f);
    }
    return map;
  }, [units, codes]);
  const info = (code: string, maskFloor: number) => floors.get(`${code}:${code === building ? unitFloor(maskFloor) : maskFloor}`);
  const label = (code: string, maskFloor: number) =>
    code === building && floorLabel ? floorLabel(maskFloor) : t("list.floor", { n: maskFloor });
  const selCode = selectedBuilding ?? building;
  const select = (code: string | null, f: number | null) => (onSelect ? onSelect(code, f) : onSelectFloor(f));
  const tone = (f: FloorInfo | undefined): UnitStatus => (!f ? "sold" : f.available ? "available" : f.reserved ? "reserved" : "sold");

  /* ---------- 👁 locate: best camera angle + highlight ---------- */
  const selectRef = useRef(select);
  selectRef.current = select;
  useEffect(() => {
    if (!locate || !masks || !codes.has(locate.building)) return;
    const code = locate.building;
    // the main villa is one home drawn over 2 mask floors → its ground floor; everything else: the unit's floor
    const maskFloor = code === building && unitFloor(2) === unitFloor(1) ? 1 : locate.floor;
    let best = -1,
      bestArea = 0;
    masks.items.forEach((items, i) => {
      const area = items
        .filter((it) => codeOf(it) === code && it.floor === maskFloor)
        .reduce((sum, it) => sum + polyArea(it.polys, masks.aspect), 0);
      if (area > bestArea + 1e-6) ((best = i), (bestArea = area));
    });
    if (best >= 0) setFrame(best);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    selectRef.current(code, maskFloor);
    setHintSeen(true);
    setFlash(`${code}:${maskFloor}`);
    useExplorerSync.setState({ locate: null }); // handled — don't replay when the viewer mounts again
    const t = setTimeout(() => setFlash(null), 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locate?.nonce, masks]);

  /* ---------- rotate / zoom ---------- */
  const n = masks?.frames ?? 1;
  const step = useCallback((d: number) => setFrame((f) => (((f + d) % n) + n) % n), [n]);
  const clampPan = useCallback(
    (p: { x: number; y: number }, z = zoom) => {
      const el = boxRef.current;
      if (!el) return p;
      const mx = ((z - 1) * el.clientWidth) / 2,
        my = ((z - 1) * el.clientHeight) / 2;
      return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
    },
    [zoom]
  );
  const setZoomTo = useCallback(
    (z: number) => {
      const nz = Math.max(1, Math.min(3, z));
      setZoom(nz);
      setPan((p) => (nz === 1 ? { x: 0, y: 0 } : clampPan(p, nz)));
    },
    [clampPan]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select")) return;
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "Escape") onSelect ? onSelect(null, null) : onSelectFloor(null);
      else if (e.key === "+" || e.key === "=") setZoomTo(zoom + 0.5);
      else if (e.key === "-") setZoomTo(zoom - 0.5);
      else return;
      setHintSeen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, onSelectFloor, onSelect, setZoomTo, zoom]);

  const onPointerDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom };
      drag.current = null;
      return;
    }
    drag.current = { x: e.clientX, y: e.clientY, frame, pan, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      setZoomTo(pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d));
      return;
    }
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) {
      // capture only once it is a real drag, so plain clicks still reach the floor shapes
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      d.moved = true;
      setHover(null);
      setHintSeen(true);
    }
    if (zoom > 1) setPan(clampPan({ x: d.pan.x + dx, y: d.pan.y + dy }));
    else {
      const w = boxRef.current?.clientWidth ?? 1000;
      const per = Math.max(8, w / (n * 1.4)); // px of drag per frame
      setFrame((((d.frame - Math.round(dx / per)) % n) + n) % n);
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const d = drag.current;
    drag.current = null;
    // a click (not a drag) on empty space closes the floor card
    if (d && !d.moved && !(e.target as Element).closest("[data-floor]")) select(null, null);
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    setZoomTo(zoom * (e.deltaY > 0 ? 0.9 : 1.1));
  };

  // Day 88: floor hovered here → highlight its cards in the list (unit floor, e.g. both villa mask floors = floor 1)
  useEffect(() => {
    const st = useExplorerSync.getState();
    if (hover)
      st.setHover({
        unitId: null,
        building: hover.code,
        floor: hover.code === building ? unitFloor(hover.floor) : hover.floor,
        source: "viewer",
      });
    else if (st.hover?.source === "viewer") st.setHover(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover?.code, hover?.floor]);
  useEffect(
    () => () => {
      if (useExplorerSync.getState().hover?.source === "viewer") useExplorerSync.getState().setHover(null);
    },
    []
  );

  const shapes = masks?.items[frame] ?? [];
  const matchKey = (code: string, floor: number) => `${code}:${code === building ? unitFloor(floor) : floor}`;
  const matched = match ? shapes.filter((it) => match.floors.has(matchKey(codeOf(it), it.floor))) : [];
  const matchCount = match ? inView.filter((id) => match.ids.has(id)).length : 0;
  const sel = selectedFloor != null ? info(selCode, selectedFloor) : undefined;
  const hovered = hover ? info(hover.code, hover.floor) : undefined;
  const progress = loaded.length ? loaded.filter(Boolean).length / loaded.length : 0;

  if (error) return <div className="flex h-full items-center justify-center p-6 text-center text-[14px] text-ink-500">{error}</div>;

  return (
    <div className={cn("relative h-full w-full select-none overflow-hidden", className)}>
      {/* stage */}
      <div
        ref={boxRef}
        className={cn("absolute inset-0 touch-none", zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-ew-resize")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)}
        onWheel={onWheel}
      >
        {masks && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src(frame)}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-90 blur-2xl transition-[filter] duration-700"
            style={night ? { filter: NIGHT_FILTER } : undefined}
          />
        )}
        {masks && (
          <div
            className="absolute left-1/2 top-1/2 transition-transform duration-150 ease-out"
            style={{
              // "contain" fit: the whole building is always visible (tall towers never get cut off);
              // the blurred copy behind fills the rest of the stage seamlessly
              width: Math.min(box.w, box.h * masks.aspect),
              height: Math.min(box.w, box.h * masks.aspect) / masks.aspect,
              transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src(frame)}
              alt=""
              draggable={false}
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover transition-[filter] duration-700 [mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]"
              style={night ? { filter: NIGHT_FILTER } : undefined}
            />
            {night && (
              // gold window light: each floor band gets vertical "lit window" stripes + a soft glow; some rooms stay dark
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full mix-blend-screen"
                data-night-lights
              >
                <defs>
                  <pattern id={`win-${building}`} patternUnits="userSpaceOnUse" width="1.15" height="100">
                    <rect x="0.18" y="0" width="0.62" height="100" fill="#ffc768" />
                  </pattern>
                  <filter id={`glow-${building}`} x="-10%" y="-10%" width="120%" height="120%">
                    <feGaussianBlur stdDeviation="0.9" />
                  </filter>
                </defs>
                {shapes.map((it) => {
                  const code = codeOf(it);
                  const lit = litLevel(`${code}:${it.floor}`);
                  if (lit === 0) return null;
                  return (
                    <g key={`n-${code}:${it.floor}`}>
                      {it.polys.map((p, k) => {
                        const pts = p.map(([x, y]) => `${x},${y}`).join(" ");
                        return (
                          <g key={k}>
                            <polygon points={pts} fill="#ffa63d" opacity={0.42 * lit} filter={`url(#glow-${building})`} />
                            <polygon points={pts} fill={`url(#win-${building})`} opacity={0.75 * lit} />
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </svg>
            )}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full"
              data-filter-dim={match ? matched.length : undefined}
            >
              {match && (
                <>
                  {/* dim everything except the matching floors (cut out of the dark layer with a mask) */}
                  <defs>
                    <mask id={`match-cut-${building}`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                      <rect x="0" y="0" width="100" height="100" fill="white" />
                      {matched.flatMap((it, i) =>
                        it.polys.map((p, k) => <polygon key={`${i}-${k}`} points={p.map(([x, y]) => `${x},${y}`).join(" ")} fill="black" />)
                      )}
                    </mask>
                  </defs>
                  <rect
                    x="0"
                    y="0"
                    width="100"
                    height="100"
                    fill="rgb(4 11 12 / 0.62)"
                    mask={`url(#match-cut-${building})`}
                    className="pointer-events-none transition-opacity duration-300"
                  />
                </>
              )}
              {shapes.map((it) => {
                const { floor, polys } = it;
                const code = codeOf(it);
                const st = tone(info(code, floor));
                const isSel = selCode === code && selectedFloor === floor;
                const isHover = hover?.code === code && hover.floor === floor;
                const isFlash = flash === `${code}:${floor}`;
                const isMatch = !!match && match.floors.has(matchKey(code, floor));
                const isListHover = !!listHover && matchKey(code, floor) === `${listHover.building}:${listHover.floor}`;
                const on = isSel || isHover || isFlash || isListHover;
                return (
                  <g
                    key={`${code}:${floor}`}
                    data-floor={floor}
                    data-building={code}
                    data-selected={isSel || undefined}
                    data-match={isMatch || undefined}
                    data-hover-sync={isListHover || undefined}
                    className={cn("cursor-pointer", isFlash && "animate-locate")}
                    onPointerMove={(e) => {
                      if (drag.current?.moved) return;
                      const r = boxRef.current!.getBoundingClientRect();
                      setHover({ code, floor, x: e.clientX - r.left, y: e.clientY - r.top });
                    }}
                    onClick={() => {
                      if (drag.current?.moved) return;
                      if (isSel) select(null, null);
                      else select(code, floor);
                      setHintSeen(true);
                    }}
                  >
                    {polys.map((p, k) => (
                      <polygon
                        key={k}
                        points={p.map(([x, y]) => `${x},${y}`).join(" ")}
                        vectorEffect="non-scaling-stroke"
                        style={{
                          fill: `rgb(${FILL[st]} / ${isSel ? 0.5 : isHover || isListHover ? 0.38 : isMatch ? 0.16 : 0})`,
                          stroke: on ? `rgb(${FILL[st]} / 0.95)` : isMatch ? "rgb(157 208 214 / 0.9)" : "transparent",
                          strokeWidth: isSel ? 2 : 1.25,
                          transition: "fill 160ms ease, stroke 160ms ease",
                        }}
                      />
                    ))}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* filter highlight note */}
      {match && (
        <div
          className="glass pointer-events-none absolute bottom-[4.25rem] left-1/2 z-10 -translate-x-1/2 rounded-full px-3.5 py-1.5 text-[12px] font-medium text-ink-800 shadow-soft"
          data-match-note
        >
          {matchCount > 0 ? t("mp.matchNote", { n: matchCount }) : t("mp.matchNone")}
        </div>
      )}

      {/* loading bar */}
      {progress < 1 && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-white/5">
          <div className="h-full bg-accent-500 transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}

      {/* tooltip */}
      {hover && hovered && !drag.current?.moved && (
        <div
          className="glass pointer-events-none absolute z-20 min-w-[190px] -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-xl px-3.5 py-2.5 shadow-lift"
          style={{ left: hover.x, top: hover.y }}
        >
          <p className="font-display text-[14px] font-semibold text-ink-950">
            {t("mp.building", { b: hover.code })} · {label(hover.code, hover.floor)}
          </p>
          <p className="mt-0.5 text-[12px] text-ink-600">{t("mp.availableOf", { a: hovered.available, n: hovered.units.length })}</p>
          {hovered.minPrice != null && (
            <p className="mt-1 text-[12px] text-ink-600">
              {t("mp.from")} <span className="font-semibold text-ink-900">{formatPrice(hovered.minPrice, lang)}</span>
            </p>
          )}
        </div>
      )}

      {/* floor card */}
      {sel && (
        <div className="glass absolute right-4 top-[4.25rem] z-30 w-[min(340px,calc(100%-2rem))] animate-rise overflow-hidden rounded-panel shadow-lift">
          <div className="flex items-start justify-between gap-3 border-b border-white/5 p-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-300">{t("mp.building", { b: selCode })}</p>
              <p className="mt-1 font-display text-[22px] font-semibold text-ink-950">{label(selCode, selectedFloor ?? sel.floor)}</p>
              <p className="mt-0.5 text-[12px] text-ink-600">{t("mp.availableOf", { a: sel.available, n: sel.units.length })}</p>
            </div>
            <button
              onClick={() => select(null, null)}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-500 hover:bg-white/5 hover:text-ink-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <ul className="max-h-[42vh] space-y-1.5 overflow-y-auto p-3">
            {sel.units.map((u) => (
              <li key={u.id} ref={u.id === selectedUnitId ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}>
                <button
                  onClick={() => onSelectUnit(u.id)}
                  data-unit-row={u.code}
                  aria-current={u.id === selectedUnitId || undefined}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                    u.id === selectedUnitId
                      ? "border-accent-500 bg-accent-600/15 shadow-[0_0_0_1px_rgb(74_149_245/0.5)]"
                      : "border-white/[0.06] bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.06]"
                  )}
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink-950">{u.code}</span>
                    <span className="block text-[12px] text-ink-600">
                      {t("list.rooms", { n: u.rooms })} · {formatArea(u.area)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <StatusBadge status={u.status} />
                    <span className="text-[13px] font-semibold tabular-nums text-ink-900">
                      {u.price ? formatPrice(u.price, lang) : "—"}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {!sel.units.length && <li className="px-2 py-4 text-center text-[13px] text-ink-500">No units on this floor yet.</li>}
          </ul>
          <div className="border-t border-white/5 p-3">
            <button
              onClick={() => onOpenFloorPlan(selectedFloor ?? sel.floor, selCode)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent-600 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-accent-700"
            >
              <Layers className="h-4 w-4" /> {selCode === building ? openLabel : "Open floor plan"}
            </button>
          </div>
        </div>
      )}

      {/* lighting + interior */}
      <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2">
        {onInterior && (
          <button
            type="button"
            onClick={onInterior}
            className="glass inline-flex h-11 items-center gap-2 rounded-full px-4 text-[13px] font-semibold text-ink-800 shadow-soft hover:text-ink-950"
            data-interior-open
          >
            <DoorOpen className="h-4 w-4 text-accent-400" /> Interior
          </button>
        )}
        <div className="glass flex items-center gap-1 rounded-full p-1 shadow-soft" role="group" aria-label="Lighting" data-lighting>
          {([false, true] as const).map((v) => (
            <button
              key={String(v)}
              type="button"
              onClick={() => setNight(v)}
              aria-pressed={night === v}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition-colors",
                night === v ? (v ? "bg-[#ffb347] text-[#2a1a00]" : "bg-accent-600 text-white") : "text-ink-600 hover:text-ink-900"
              )}
              data-lighting-mode={v ? "night" : "day"}
            >
              {v ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />} {v ? "Night" : "Day"}
            </button>
          ))}
        </div>
      </div>

      {/* controls */}
      <div className="glass absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full p-1 shadow-soft">
        <CtrlBtn label="Rotate left" onClick={() => step(-1)}>
          <ChevronLeft className="h-4 w-4" />
        </CtrlBtn>
        <span className="min-w-[64px] text-center text-[12px] font-semibold tabular-nums text-ink-700">
          {Math.round((frame / n) * 360)}°
        </span>
        <CtrlBtn label="Rotate right" onClick={() => step(1)}>
          <ChevronRight className="h-4 w-4" />
        </CtrlBtn>
        <span className="mx-1 h-5 w-px bg-white/10" />
        <CtrlBtn label="Zoom out" onClick={() => setZoomTo(zoom - 0.5)} disabled={zoom <= 1}>
          <Minus className="h-4 w-4" />
        </CtrlBtn>
        <CtrlBtn label="Zoom in" onClick={() => setZoomTo(zoom + 0.5)} disabled={zoom >= 3}>
          <Plus className="h-4 w-4" />
        </CtrlBtn>
        <CtrlBtn
          label="Reset view"
          onClick={() => {
            setZoomTo(1);
            setFrame(0);
          }}
        >
          <RotateCcw className="h-4 w-4" />
        </CtrlBtn>
      </div>

      {/* hint */}
      {!hintSeen && masks && (
        <div className="glass pointer-events-none absolute left-1/2 top-6 z-10 hidden -translate-x-1/2 animate-rise sm:flex items-center gap-2 rounded-full px-4 py-2 text-[12px] font-medium text-ink-700 shadow-soft lg:top-6">
          <Hand className="h-4 w-4 text-accent-400" />
          Drag to rotate · scroll to zoom · click a floor
        </div>
      )}
    </div>
  );
}

function CtrlBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-9 w-9 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-white/10 hover:text-ink-950 disabled:opacity-35"
    >
      {children}
    </button>
  );
}
