"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ArrowUp, Loader, Maximize2, Minimize2 } from "lucide-react";
import type { TourRoom } from "@/lib/mediaApi";
import { cn } from "@/utils/cn";

/** yaw / pitch in degrees → a direction. yaw 0 = straight ahead (−Z), yaw 90 = right. */
const dirOf = (yaw: number, pitch: number) => {
  const y = THREE.MathUtils.degToRad(yaw), p = THREE.MathUtils.degToRad(pitch);
  return new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
};

/**
 * 360° interior viewer: drag to look around, scroll / pinch to zoom, arrows walk to the next room.
 * `editable` → clicking the picture reports where (yaw / pitch) so the editor can place a door arrow there.
 */
export function PanoViewer({
  rooms,
  startId,
  editable,
  onPick,
  onRoomChange,
  className,
  keepView,
  autoRotate,
  wheelZoom = true,
}: {
  rooms: TourRoom[];
  startId?: string;
  editable?: boolean;
  onPick?: (roomId: string, yaw: number, pitch: number) => void;
  onRoomChange?: (roomId: string) => void;
  className?: string;
  /** keep looking the same way when the picture changes (e.g. day ↔ night of the same room) */
  keepView?: boolean;
  /** turn slowly by itself until someone drags */
  autoRotate?: boolean;
  /** mouse-wheel zoom (off on the home page so the wheel keeps scrolling the page) */
  wheelZoom?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const linkRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [roomId, setRoomId] = useState(startId ?? rooms[0]?.id);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const view = useRef({ yaw: room?.startYaw ?? 0, pitch: 0, fov: 75 });
  const api = useRef<{ setTexture: (url: string) => void } | null>(null);
  const roomRef = useRef(room);
  roomRef.current = room;
  const autoRef = useRef(autoRotate);
  autoRef.current = autoRotate;
  const wheelRef = useRef(wheelZoom);
  wheelRef.current = wheelZoom;
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    if (startId && rooms.some((r) => r.id === startId)) setRoomId(startId);
  }, [startId, rooms]);

  // scene (once)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1100);
    const geo = new THREE.SphereGeometry(500, 64, 40);
    geo.scale(-1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const sphere = new THREE.Mesh(geo, mat);
    scene.add(sphere);
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    let current = "";
    api.current = {
      setTexture(url) {
        current = url;
        setLoading(true);
        setFailed(false);
        loader.load(
          url,
          (tex) => {
            if (current !== url) return tex.dispose();
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
            mat.map?.dispose();
            mat.map = tex;
            mat.color.set(0xffffff);
            mat.needsUpdate = true;
            setLoading(false);
          },
          undefined,
          () => {
            if (current === url) {
              setLoading(false);
              setFailed(true);
            }
          }
        );
      },
    };

    const resize = () => {
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // look around
    const v = view.current;
    const pointers = new Map<number, { x: number; y: number }>();
    let downAt = { x: 0, y: 0, t: 0 };
    let pinch = 0;
    const el = renderer.domElement;
    let lastTouch = -1e9;
    const onDown = (e: PointerEvent) => {
      lastTouch = performance.now();
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) v.fov = THREE.MathUtils.clamp(v.fov * (pinch / d), 30, 90);
        pinch = d;
        return;
      }
      const k = (v.fov / el.clientHeight) * 1.0;
      v.yaw -= (e.clientX - prev.x) * k;
      v.pitch = THREE.MathUtils.clamp(v.pitch + (e.clientY - prev.y) * k, -85, 85);
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = 0;
      const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
      if (moved < 5 && performance.now() - downAt.t < 400 && onPickRef.current && roomRef.current) {
        // click → which direction was clicked (for placing a door arrow)
        const r = el.getBoundingClientRect();
        const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(ndc, camera);
        const d = ray.ray.direction;
        const yaw = THREE.MathUtils.radToDeg(Math.atan2(d.x, -d.z));
        const pitch = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)));
        onPickRef.current(roomRef.current.id, Math.round(yaw * 10) / 10, Math.round(pitch * 10) / 10);
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!wheelRef.current) return;
      e.preventDefault();
      v.fov = THREE.MathUtils.clamp(v.fov + e.deltaY * 0.04, 30, 90);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });

    let raf = 0;
    const tmp = new THREE.Vector3();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (autoRef.current && pointers.size === 0 && performance.now() - lastTouch > 2500) v.yaw += 0.04;
      camera.fov = v.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(dirOf(v.yaw, v.pitch));
      renderer.render(scene, camera);
      // door arrows follow the picture
      const links = roomRef.current?.links ?? [];
      const w = el.clientWidth, h = el.clientHeight;
      links.forEach((l, i) => {
        const btn = linkRefs.current[i];
        if (!btn) return;
        tmp.copy(dirOf(l.yaw, l.pitch)).multiplyScalar(400).project(camera);
        const behind = tmp.z > 1;
        btn.style.display = behind ? "none" : "flex";
        btn.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * w}px, ${(-tmp.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
      });
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      mat.map?.dispose();
      mat.dispose();
      geo.dispose();
      renderer.dispose();
      el.remove();
      api.current = null;
    };
  }, []);

  // room change → new picture, start view
  useEffect(() => {
    if (!room) return;
    if (!keepView) {
      view.current.yaw = room.startYaw ?? 0;
      view.current.pitch = 0;
    }
    api.current?.setTexture(room.url);
    onRoomChange?.(room.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.id, room?.url]);

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrapRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  if (!room) return null;
  return (
    <div ref={wrapRef} className={cn("relative overflow-hidden bg-black", editable && "cursor-crosshair", className)} data-pano-viewer data-room={room.name}>
      <div ref={hostRef} className="absolute inset-0" />
      {(room.links ?? []).map((l, i) => {
        const target = rooms.find((r) => r.id === l.to);
        if (!target) return null;
        return (
          <button
            key={`${room.id}-${i}`}
            ref={(b) => {
              linkRefs.current[i] = b;
            }}
            type="button"
            onClick={() => setRoomId(target.id)}
            className="absolute left-0 top-0 hidden items-center gap-1.5 rounded-full bg-white/90 py-1.5 pl-1.5 pr-3 text-[12px] font-semibold text-[#10181a] shadow-lift backdrop-blur transition-colors hover:bg-white"
            data-door={target.name}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-600 text-white">
              <ArrowUp className="h-3.5 w-3.5" />
            </span>
            {target.name}
          </button>
        );
      })}

      {loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-[13px] text-white/80">
          <Loader className="h-4 w-4 animate-spin" /> Loading {room.name}…
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-[13px] text-white/80">
          This 360° image could not be loaded. The link may have expired — close and open the tour again.
        </div>
      )}

      <div className="absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1.5 text-[12px] font-semibold text-white backdrop-blur">{room.name}</div>
      <button
        type="button"
        onClick={toggleFull}
        aria-label={full ? "Exit full screen" : "Full screen"}
        className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-black/70"
      >
        {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>

      {rooms.length > 1 && (
        <div className="absolute inset-x-0 bottom-0 flex gap-2 overflow-x-auto bg-gradient-to-t from-black/70 to-transparent p-3 pt-8" data-room-strip>
          {rooms.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRoomId(r.id)}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors",
                r.id === room.id ? "bg-white text-[#10181a]" : "bg-white/15 text-white hover:bg-white/25"
              )}
            >
              {r.name}
            </button>
          ))}
        </div>
      )}
      {editable && <p className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1.5 text-[11px] text-white">Click where the door is to place an arrow</p>}
    </div>
  );
}
