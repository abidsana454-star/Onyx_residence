"use client";

import { useEffect, useRef } from "react";

/**
 * Background animation for the hero: a tower drawn the way an architect draws it — floor plates, columns, mullions —
 * in thin Onyx-teal lines. On load it is drawn floor by floor from the ground up, then it turns slowly in 3D; the
 * mouse tilts it, scrolling turns it faster. Plain canvas (no library), pauses when off screen, a still drawing for
 * reduced motion.
 */
export function WireTower({
  className = "",
  opacity = 0.5,
  focusX = 0.5,
  size = 1,
}: {
  className?: string;
  opacity?: number;
  focusX?: number;
  size?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ---- the model (metres): podium + tower with a stepped crown
    type V = [number, number, number];
    const segs: { a: V; b: V; floor: number; kind: 0 | 1 | 2 }[] = []; // kind: 0 slab, 1 column/mullion, 2 detail
    const box = (w: number, d: number, y0: number, y1: number, floors: number, mull: number, f0: number) => {
      const hx = w / 2,
        hz = d / 2;
      const ring = (y: number): V[] => [
        [-hx, y, -hz],
        [hx, y, -hz],
        [hx, y, hz],
        [-hx, y, hz],
      ];
      for (let i = 0; i <= floors; i++) {
        const y = y0 + ((y1 - y0) * i) / floors;
        const r = ring(y);
        for (let k = 0; k < 4; k++) segs.push({ a: r[k], b: r[(k + 1) % 4], floor: f0 + i, kind: 0 });
      }
      // mullions on all four faces
      for (let k = 0; k <= mull; k++) {
        const t = -hx + (w * k) / mull;
        segs.push({ a: [t, y0, -hz], b: [t, y1, -hz], floor: f0, kind: k % mull === 0 ? 1 : 2 });
        segs.push({ a: [t, y0, hz], b: [t, y1, hz], floor: f0, kind: k % mull === 0 ? 1 : 2 });
      }
      for (let k = 1; k < mull * (d / w); k++) {
        const t = -hz + (d * k) / Math.round(mull * (d / w));
        segs.push({ a: [-hx, y0, t], b: [-hx, y1, t], floor: f0, kind: 2 });
        segs.push({ a: [hx, y0, t], b: [hx, y1, t], floor: f0, kind: 2 });
      }
    };
    box(44, 30, 0, 9, 2, 8, 0); // podium
    box(22, 18, 9, 84, 25, 6, 2); // tower
    box(16, 13, 84, 93, 3, 4, 27); // crown
    segs.push({ a: [0, 93, 0], b: [0, 108, 0], floor: 30, kind: 1 }); // spire
    // ground grid
    for (let i = -6; i <= 6; i++) {
      segs.push({ a: [i * 10, 0, -60], b: [i * 10, 0, 60], floor: -1, kind: 2 });
      segs.push({ a: [-60, 0, i * 10], b: [60, 0, i * 10], floor: -1, kind: 2 });
    }
    const maxFloor = 30;

    let W = 0,
      H = 0,
      dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = c.clientWidth;
      H = c.clientHeight;
      c.width = W * dpr;
      c.height = H * dpr;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(c);

    let mx = 0,
      my = 0,
      tmx = 0,
      tmy = 0,
      spin = 0,
      lastY = window.scrollY,
      boost = 0,
      visible = true;
    const onMove = (e: MouseEvent) => {
      tmx = (e.clientX / window.innerWidth - 0.5) * 2;
      tmy = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    const onScroll = () => {
      boost += Math.abs(window.scrollY - lastY) * 0.0006;
      lastY = window.scrollY;
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(c);

    const t0 = performance.now();
    let raf = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!visible) return;
      const t = reduce ? 99 : (now - t0) / 1000;
      mx += (tmx - mx) * 0.04;
      my += (tmy - my) * 0.04;
      boost *= 0.94;
      spin += 0.0016 + boost * 0.02;
      const yaw = (reduce ? 0.6 : spin + 0.6) + mx * 0.25;
      const pitch = 0.32 + my * 0.08;
      const built = Math.min(1, t / 3.2) * (maxFloor + 1); // floors drawn so far
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const scale = (Math.min(W, H * 1.2) / 140) * size;
      const cx = W * focusX,
        cy = H * 0.9;
      const cyw = Math.cos(yaw),
        syw = Math.sin(yaw),
        cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      const P = (v: V): [number, number, number] => {
        const x = v[0] * cyw - v[2] * syw;
        const z = v[0] * syw + v[2] * cyw;
        const y = v[1] - 46;
        const y2 = y * cp - z * sp;
        const z2 = y * sp + z * cp;
        const persp = 260 / (260 + z2);
        return [cx + x * scale * persp, cy - (y2 + 46 * cp) * scale * persp, z2];
      };
      for (const s of segs) {
        const k = s.floor < 0 ? Math.min(1, t / 1.2) : Math.max(0, Math.min(1, built - s.floor));
        if (k <= 0) continue;
        const a = P(s.a),
          b = P(s.b);
        // vertical lines grow upward while their floor is being drawn
        const bx = a[0] + (b[0] - a[0]) * (s.kind === 0 ? 1 : k),
          by = a[1] + (b[1] - a[1]) * (s.kind === 0 ? 1 : k);
        const depth = Math.max(0.25, Math.min(1, 0.75 - (a[2] + b[2]) / 400));
        ctx.strokeStyle = `rgba(17,64,70,${(s.kind === 2 ? 0.35 : s.kind === 1 ? 0.9 : 0.7) * depth * opacity * (s.kind === 0 ? k : 1)})`;
        ctx.lineWidth = s.kind === 1 ? 1.2 : 0.8;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
      // a scan line that sweeps up the tower now and then
      if (!reduce) {
        const sweep = ((t % 7) / 7) * 1.4 - 0.2;
        if (sweep > 0 && sweep < 1) {
          const y = 9 + sweep * 84;
          const ring: V[] = [
            [-11, y, -9],
            [11, y, -9],
            [11, y, 9],
            [-11, y, 9],
          ];
          ctx.strokeStyle = `rgba(17,64,70,${0.9 * opacity})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ring.forEach((v, i) => {
            const p = P(v);
            if (i === 0) ctx.moveTo(p[0], p[1]);
            else ctx.lineTo(p[0], p[1]);
          });
          ctx.closePath();
          ctx.stroke();
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("scroll", onScroll);
    };
  }, [opacity, focusX, size]);
  return <canvas ref={ref} className={className} aria-hidden data-wire-tower />;
}
