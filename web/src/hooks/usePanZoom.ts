import { useCallback, useEffect, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from "react";

export type PanZoom = { k: number; x: number; y: number };

/**
 * Mouse-wheel, pinch and drag zoom for a box of size `box` (transform-origin 0 0).
 * Put `ref` + `handlers` on the viewport and apply `style` to the element inside it.
 * A drag never ends in a click on the shapes below (`onClickCapture` swallows it).
 */
export function usePanZoom(box: { w: number; h: number }, max = 4) {
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState<PanZoom>({ k: 1, x: 0, y: 0 });
  const tRef = useRef(t);
  tRef.current = t;
  const boxRef = useRef(box);
  boxRef.current = box;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragged = useRef(false);
  const start = useRef({ x: 0, y: 0 });

  const clamp = useCallback(
    (n: PanZoom): PanZoom => {
      const k = Math.min(max, Math.max(1, n.k));
      const { w, h } = boxRef.current;
      return { k, x: Math.min(0, Math.max(w - w * k, n.x)), y: Math.min(0, Math.max(h - h * k, n.y)) };
    },
    [max]
  );

  /** zoom to `k` keeping the viewport point (cx, cy) fixed */
  const zoomAt = useCallback(
    (cx: number, cy: number, k: number) => {
      const c = tRef.current;
      const nk = Math.min(max, Math.max(1, k));
      const r = nk / c.k;
      setT(clamp({ k: nk, x: cx - (cx - c.x) * r, y: cy - (cy - c.y) * r }));
    },
    [clamp, max]
  );

  const zoomBy = useCallback((f: number) => zoomAt(boxRef.current.w / 2, boxRef.current.h / 2, tRef.current.k * f), [zoomAt]);
  const reset = useCallback(() => setT({ k: 1, x: 0, y: 0 }), []);

  // wheel needs a non-passive listener to stop the page from scrolling while zooming the plan
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && tRef.current.k === 1 && Math.abs(e.deltaY) < 1) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, tRef.current.k * Math.exp(-e.deltaY * 0.0018));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const handlers = {
    onPointerDown: (e: RPointerEvent<HTMLElement>) => {
      if (pointers.current.size === 0) dragged.current = false;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      start.current = { x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: RPointerEvent<HTMLElement>) => {
      const p = pointers.current.get(e.pointerId);
      if (!p) return;
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        const before = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const midBefore = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [c, d] = [...pointers.current.values()];
        const after = Math.hypot(c.x - d.x, c.y - d.y) || 1;
        const mid = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };
        const cur = tRef.current;
        const nk = Math.min(max, Math.max(1, cur.k * (after / before)));
        const ratio = nk / cur.k;
        const cx = midBefore.x - r.left;
        const cy = midBefore.y - r.top;
        setT(clamp({ k: nk, x: cx - (cx - cur.x) * ratio + (mid.x - midBefore.x), y: cy - (cy - cur.y) * ratio + (mid.y - midBefore.y) }));
        dragged.current = true;
        return;
      }
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (tRef.current.k <= 1) return;
      if (!dragged.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) < 6) return;
      if (!dragged.current) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      dragged.current = true;
      setT((c) => clamp({ ...c, x: c.x + dx, y: c.y + dy }));
    },
    onPointerUp: (e: RPointerEvent<HTMLElement>) => void pointers.current.delete(e.pointerId),
    onPointerCancel: (e: RPointerEvent<HTMLElement>) => void pointers.current.delete(e.pointerId),
    onClickCapture: (e: RMouseEvent<HTMLElement>) => {
      if (dragged.current) {
        e.stopPropagation();
        e.preventDefault();
        dragged.current = false;
      }
    },
  };

  const style = { transform: `translate(${t.x}px, ${t.y}px) scale(${t.k})`, transformOrigin: "0 0" } as const;
  return { ref, t, handlers, style, zoomBy, reset, zoomed: t.k > 1 };
}
