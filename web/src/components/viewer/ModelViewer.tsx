"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { normalizeUnitCode } from "@/lib/mediaApi";
import { Camera as CameraIcon, RotateCcw } from "lucide-react";
import { cn } from "@/utils/cn";
import { makeGround, setGroundColor } from "@/utils/house3d/ground";
import { BACKDROPS, BackdropSwitcher, SceneBackdrop, useBackdrop } from "./SceneBackdrop";

export type ModelInfo = { meshes: number; triangles: number; named: string[]; units: string[]; floors: number[] };
export type UnitTint = "available" | "reserved" | "sold";
const TINT: Record<UnitTint | "selected", number> = { available: 0x2e9e6b, reserved: 0xd9a03f, sold: 0xc2453d, selected: 0x2f6f78 };
const floorOf = (code: string) => Number(code.split("-")[1]);

/** Light per time of day (Day / Dusk / Night buttons). */
const LIGHTING: Record<"day" | "dusk" | "night", { hemi: number; sky: number; groundLight: number; sun: number; sunColor: number }> = {
  day: { hemi: 1.4, sky: 0xffffff, groundLight: 0xb9c0cc, sun: 2.4, sunColor: 0xfff6e8 },
  dusk: { hemi: 0.95, sky: 0xffd9b8, groundLight: 0x8a7a8c, sun: 1.5, sunColor: 0xffb070 },
  night: { hemi: 0.42, sky: 0x8ea6d6, groundLight: 0x1c2333, sun: 0.35, sunColor: 0xaecbff },
};
/** Sky light for reflections per time of day (CC0 HDRIs, Poly Haven via pmndrs/assets) — used for models with a site setting. */
const HDRI: Record<"day" | "dusk" | "night", { file: string; intensity: number }> = {
  day: { file: "/hdri/park.exr", intensity: 0.16 },
  dusk: { file: "/hdri/sunset.exr", intensity: 0.2 },
  night: { file: "/hdri/night.exr", intensity: 0.1 },
};
/** A named camera angle stored in the model (glTF camera). */
type View = { label: string; position: THREE.Vector3; target: THREE.Vector3; fov: number };
/** Glass / windows: by material name, or a see-through material. These glow gold at night. */
const isGlass = (m: THREE.Material) =>
  /glass|glaz|window|vidro|pane|curtain ?wall|crystal/i.test(m.name) ||
  // see-through materials (alpha blended) that aren't plants or water — after optimisation glass often loses its name
  (m.transparent && !m.userData?.pickOverlay && !/leaf|stem|trunk|grass|plant|tree|palm|water|pool|resin/i.test(m.name));

/**
 * Loads a GLB/GLTF file and shows it with orbit controls (drag = rotate, scroll/pinch = zoom).
 * The camera auto-fits the model, so any export scale works.
 * `named` lists object names that look like unit codes (A.1.01 / A-01-01) — those can later be
 * made clickable and linked to units.
 */
export function ModelViewer({
  src,
  className,
  onInfo,
  onPick,
  selected = null,
  tint = null,
  floor = null,
  zoom = 1,
}: {
  src: string;
  className?: string;
  onInfo?: (i: ModelInfo) => void;
  /** Click on a unit (object named with its unit number) → its normalised code "A-1-01"; empty space → null. */
  onPick?: (code: string | null) => void;
  selected?: string | null;
  /** Colour units by status (sales view). */
  tint?: Record<string, UnitTint> | null;
  /** Cut the building: show this floor and everything below it. */
  floor?: number | null;
  /** Start closer (>1) or further (<1) than the automatic fit — e.g. 2 for flat, wide site models. */
  zoom?: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const resetRef = useRef<() => void>(() => {});
  const groundRef = useRef<THREE.Mesh | null>(null);
  const fogRef = useRef<THREE.Fog | null>(null);
  const [backdrop, setBackdrop] = useBackdrop();
  const backdropRef = useRef(backdrop);
  backdropRef.current = backdrop;
  const [progress, setProgress] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  // unit objects in the loaded model + what each mesh looked like originally (for highlight / cut)
  const unitsRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const meshesRef = useRef<{ mesh: THREE.Mesh; minY: number; code: string | null; orig: THREE.Material | THREE.Material[] }[]>([]);
  const floorTopRef = useRef<Map<number, number>>(new Map());
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const [loadedAt, setLoadedAt] = useState(0);
  // Day / Dusk / Night lighting: the sky light + sun, and warm gold windows at night
  const lightsRef = useRef<{ hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight; glow: THREE.PointLight } | null>(null);
  // camera angles saved in the model (e.g. Onyx Villa with its street, garden and aerial views)
  const [views, setViews] = useState<View[]>([]);
  const [activeView, setActiveView] = useState<string | null>(null);
  const goToRef = useRef<(v: View) => void>(() => {});
  // models with a site setting (a "Surroundings" node) get real sky light for reflections
  const envRef = useRef<{ load: (k: "day" | "dusk" | "night") => void } | null>(null);
  const hasSiteRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    setState("loading");
    setProgress(0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setError("3D view needs WebGL, which isn't available in this browser.");
      setState("error");
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.49; // never go below the ground

    const hemi = new THREE.HemisphereLight(0xffffff, 0xb9c0cc, 1.4);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff6e8, 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    scene.add(sun);
    // warm light spilling out of the building at night (placed at the model's centre once it has loaded)
    const glow = new THREE.PointLight(0xffb347, 0, 0, 1.6);
    scene.add(glow);
    lightsRef.current = { hemi, sun, glow };
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envCache = new Map<string, THREE.Texture>();
    envRef.current = {
      load: (k) => {
        const h = HDRI[k];
        const apply = (t: THREE.Texture) => {
          if (disposed) return;
          scene.environment = t;
          scene.environmentIntensity = h.intensity;
        };
        const hit = envCache.get(h.file);
        if (hit) return apply(hit);
        new EXRLoader().load(h.file, (tex) => {
          const env = pmrem.fromEquirectangular(tex).texture;
          tex.dispose();
          envCache.set(h.file, env);
          apply(env);
        });
      },
    };

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // click (not drag) on a unit → onPick(code)
    const ray = new THREE.Raycaster();
    let down = { x: 0, y: 0 };
    const el = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      if (!onPickRef.current || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hits = ray.intersectObjects(
        meshesRef.current.filter((m) => m.mesh.visible && !m.mesh.userData.inSite).map((m) => m.mesh),
        false
      );
      for (const h of hits) {
        for (let p: THREE.Object3D | null = h.object; p; p = p.parent) {
          if (p.userData.unitCode) return onPickRef.current(p.userData.unitCode);
        }
      }
      onPickRef.current(null);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);

    let frame = 0;
    // smooth move to a saved camera angle
    let tween: { p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; f0: number; f1: number; start: number } | null = null;
    goToRef.current = (v: View) => {
      tween = { p0: camera.position.clone(), p1: v.position.clone(), t0: controls.target.clone(), t1: v.target.clone(), f0: camera.fov, f1: v.fov, start: performance.now() };
    };
    controls.addEventListener("start", () => {
      tween = null;
      setActiveView(null);
    });
    // ?film → tools/film/render-hero.js drives the camera frame by frame and grabs each picture (hero film)
    const film = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("film");
    if (film)
      (window as unknown as { __onyxViewer?: unknown }).__onyxViewer = {
        manual: false,
        /** "full" = as built · "empty" = only the site (plot before building) · "clay" = white study model. */
        mode(m: "full" | "empty" | "clay") {
          const root = scene.children.find((o) => o.getObjectByName?.("Surroundings")) ?? null;
          const site = root?.getObjectByName("Surroundings") ?? null;
          if (!root) return false;
          for (const ch of root.children) if (ch !== site && ch.name !== "Cameras") ch.visible = m !== "empty";
          const clay = new THREE.MeshStandardMaterial({ color: "#f2f0ec", roughness: 0.9 });
          root.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh || mesh.userData.inSite) return;
            if (mesh.userData.realMat === undefined) mesh.userData.realMat = mesh.material;
            mesh.material = m === "clay" ? clay : mesh.userData.realMat;
          });
          return true;
        },
        shot(p: number[], t: number[], fov: number, quality = 0.9) {
          // the page's CSS sky is not in the canvas picture → paint a sky into the scene for the film
          if (!scene.background) {
            const c = document.createElement("canvas");
            c.width = 4;
            c.height = 512;
            const g = c.getContext("2d")!;
            const gr = g.createLinearGradient(0, 0, 0, 512);
            gr.addColorStop(0, "#6f9fcf");
            gr.addColorStop(0.55, "#bcd3e6");
            gr.addColorStop(0.62, "#dfe7ea");
            gr.addColorStop(1, "#dfe7ea");
            g.fillStyle = gr;
            g.fillRect(0, 0, 4, 512);
            const tex = new THREE.CanvasTexture(c);
            tex.colorSpace = THREE.SRGBColorSpace;
            scene.background = tex;
            if (scene.fog) (scene.fog as THREE.Fog).color.set("#dfe7ea");
          }
          camera.position.set(p[0], p[1], p[2]);
          controls.target.set(t[0], t[1], t[2]);
          camera.fov = fov;
          camera.updateProjectionMatrix();
          camera.lookAt(controls.target);
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL("image/jpeg", quality);
        },
      };
    const loop = () => {
      frame = requestAnimationFrame(loop);
      if (film && (window as unknown as { __onyxViewer?: { manual: boolean } }).__onyxViewer?.manual) return;
      if (tween) {
        const k = Math.min(1, (performance.now() - tween.start) / 1400);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        camera.position.lerpVectors(tween.p0, tween.p1, e);
        controls.target.lerpVectors(tween.t0, tween.t1, e);
        camera.fov = tween.f0 + (tween.f1 - tween.f0) * e;
        camera.updateProjectionMatrix();
        if (k >= 1) tween = null;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    // compressed models (Draco / Meshopt / KTX2 textures) — what the "web version" of a big model uses
    const draco = new DRACOLoader().setDecoderPath("/decoders/draco/");
    const ktx2 = new KTX2Loader().setTranscoderPath("/decoders/basis/").detectSupport(renderer);
    const gltfLoader = new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
    gltfLoader.setCrossOrigin("anonymous");
    gltfLoader.load(
      src,
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        let meshes = 0;
        let triangles = 0;
        const named: string[] = [];
        model.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) {
            meshes++;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            // sharper textures on ground seen at a low angle (lawn, road)
            for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) if (m?.map) m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            const g = mesh.geometry;
            triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
          }
          if (o.name && /^[A-Z]{1,2}[.\-_]\d{1,2}[.\-_]\d{1,3}$/i.test(o.name)) named.push(o.name);
        });
        scene.add(model);
        model.updateMatrixWorld(true);
        // site setting + saved camera angles (Surroundings / Cameras nodes made by tools/villa-surroundings)
        const site = model.getObjectByName("Surroundings") ?? null;
        hasSiteRef.current = !!site;
        const camRoot = model.getObjectByName("Cameras");
        const saved: View[] = [];
        for (const c of gltf.cameras as THREE.PerspectiveCamera[]) {
          const holder = c.parent && c.parent !== camRoot ? c.parent : c;
          const ud = { ...(c.userData ?? {}), ...(holder.userData ?? {}) } as { label?: string; target?: number[] };
          const pos = c.getWorldPosition(new THREE.Vector3());
          const dir = c.getWorldDirection(new THREE.Vector3());
          const target = ud.target?.length === 3 ? new THREE.Vector3(ud.target[0], ud.target[1], ud.target[2]) : pos.clone().addScaledVector(dir, 30);
          saved.push({ label: ud.label ?? c.name ?? `View ${saved.length + 1}`, position: pos, target, fov: c.fov || 40 });
        }
        setViews(saved);
        if (site) envRef.current?.load(backdropRef.current);
        site?.traverse((o) => (o.userData.inSite = true));

        // unit objects: the top-most object whose name is a unit number (A-1-01 / A.1.01 / A_01_01 …)
        const units = new Map<string, THREE.Object3D>();
        // three.js strips "." from names (A.1.01 → A101) — read the original names from the glTF file
        const json = gltf.parser.json as { nodes?: { name?: string }[] };
        const originalName = (o: THREE.Object3D) => {
          const idx = gltf.parser.associations.get(o)?.nodes;
          return (idx !== undefined ? json.nodes?.[idx]?.name : undefined) ?? o.name;
        };
        model.traverse((o) => {
          const raw = originalName(o);
          const code = raw ? normalizeUnitCode(raw) : null;
          if (!code || units.has(code)) return;
          let p = o.parent,
            inside = false;
          while (p) {
            if (p.userData.unitCode === code) inside = true;
            p = p.parent;
          }
          if (!inside) {
            o.userData.unitCode = code;
            units.set(code, o);
          }
        });
        unitsRef.current = units;
        const list: { mesh: THREE.Mesh; minY: number; code: string | null; orig: THREE.Material | THREE.Material[] }[] = [];
        const tmpBox = new THREE.Box3();
        model.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          let code: string | null = null;
          for (let p: THREE.Object3D | null = mesh; p; p = p.parent)
            if (p.userData.unitCode) {
              code = p.userData.unitCode;
              break;
            }
          tmpBox.setFromObject(mesh);
          for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (m.userData?.pickOverlay) m.depthWrite = false; // see-through, never hides the building
          list.push({ mesh, minY: tmpBox.min.y, code, orig: mesh.material });
        });
        meshesRef.current = list;
        // top of every floor = highest point of that floor's units
        const tops = new Map<number, number>();
        for (const [code, obj] of units) {
          const f = floorOf(code);
          const top = tmpBox.setFromObject(obj).max.y;
          tops.set(f, Math.max(tops.get(f) ?? -Infinity, top));
        }
        floorTopRef.current = tops;

        // the building itself (without its surroundings) decides camera, light and shadows
        const focusBox = () => {
          if (!site) return new THREE.Box3().setFromObject(model);
          const b = new THREE.Box3();
          for (const ch of model.children) if (ch !== site && ch.name !== "Cameras") b.expandByObject(ch);
          return b;
        };
        // Ground under the model (fades into the sky backdrop); a model with its own terrain only needs the haze
        if (site) {
          const s = focusBox().getSize(new THREE.Vector3());
          const far = (Math.max(s.x, s.y, s.z) * 0.6 || 10) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
          scene.fog = fogRef.current = new THREE.Fog(BACKDROPS[backdropRef.current].fog, far * 2.2, far * 7);
        } else {
          const b = new THREE.Box3().setFromObject(model);
          const s = b.getSize(new THREE.Vector3());
          const ground = makeGround(Math.max(s.x, s.z) * 9 || 120, BACKDROPS[backdropRef.current].ground);
          ground.position.set((b.min.x + b.max.x) / 2, b.min.y - Math.max(s.y, 1) * 0.002, (b.min.z + b.max.z) / 2);
          scene.add(ground);
          groundRef.current = ground;
          // haze: the far ground fades into the horizon colour of the sky
          const far = (Math.max(s.x, s.y, s.z) * 0.6 || 10) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
          scene.fog = fogRef.current = new THREE.Fog(BACKDROPS[backdropRef.current].fog, far * 1.6, far * 4.5);
        }

        // Fit camera + light to the model
        const box = focusBox();
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const radius = Math.max(size.x, size.y, size.z) * 0.6 || 10;
        const fit = () => {
          // flat, wide models (a whole site plan in 3D) start closer, otherwise they look tiny
          const flat = size.y < Math.max(size.x, size.z) * 0.05 ? 2 : 1;
          const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) / zoom / flat;
          camera.near = radius / 100;
          camera.far = dist * 20;
          camera.updateProjectionMatrix();
          camera.position.set(center.x + dist * 0.55, center.y + dist * 0.45, center.z + dist * 0.7);
          controls.target.copy(center);
          controls.minDistance = site ? radius * 0.04 : radius * 0.3;
          controls.maxDistance = site ? dist * 4 : dist * 3;
          controls.update();
        };
        fit();
        // with saved angles, start on the first one ("Aerial")
        const first = saved[0];
        const start = () => {
          if (!first) return fit();
          fit();
          camera.position.copy(first.position);
          controls.target.copy(first.target);
          camera.fov = first.fov;
          camera.updateProjectionMatrix();
          controls.update();
          setActiveView(first.label);
        };
        start();
        resetRef.current = start;
        sun.position.set(center.x + radius * 2, center.y + radius * 3, center.z + radius * 1.5);
        sun.target.position.copy(center);
        scene.add(sun.target);
        const cam = sun.shadow.camera;
        cam.left = cam.bottom = -radius * 1.5;
        cam.right = cam.top = radius * 1.5;
        cam.far = radius * 10;
        cam.updateProjectionMatrix();

        setState("ready");
        setLoadedAt(Date.now());
        onInfo?.({
          meshes,
          triangles: Math.round(triangles),
          named,
          units: [...units.keys()].sort(),
          floors: [...tops.keys()].sort((a, b) => a - b),
        });
      },
      (e) => {
        if (e.total) setProgress(e.loaded / e.total);
      },
      (err) => {
        if (disposed) return;
        setError(err instanceof Error ? err.message : "Could not load the 3D model.");
        setState("error");
      }
    );

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      controls.dispose();
      pmrem.dispose();
      envRef.current = null;
      draco.dispose();
      ktx2.dispose();
      for (const m of meshesRef.current) {
        const cur = Array.isArray(m.mesh.material) ? m.mesh.material : [m.mesh.material];
        const orig = Array.isArray(m.orig) ? m.orig : [m.orig];
        cur.forEach((c) => !orig.includes(c) && c.dispose());
      }
      meshesRef.current = [];
      unitsRef.current = new Map();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          Object.values(m).forEach((v) => v instanceof THREE.Texture && v.dispose());
          m.dispose();
        });
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [src, onInfo, zoom]);

  // Selected unit / availability colours / floor cut — applied without reloading the model
  useEffect(() => {
    if (!loadedAt) return;
    const cache = new Map<string, THREE.Material>();
    const paint = (m: THREE.Material, hex: number, strong: boolean) => {
      const key = `${m.uuid}|${hex}|${strong}`;
      let c = cache.get(key);
      if (!c) {
        c = m.clone();
        const std = c as THREE.MeshStandardMaterial;
        // tint the surface colour (visible even under bright light) + a little glow
        if ((c as THREE.MeshBasicMaterial).color) (c as THREE.MeshBasicMaterial).color.lerp(new THREE.Color(hex), strong ? 0.85 : 0.65);
        if (std.emissive) {
          std.emissive.setHex(hex);
          std.emissiveIntensity = strong ? 0.35 : 0.12;
        }
        // invisible click volumes (one per home, e.g. Magnolia Trace) show up as a coloured glass block when tinted
        if (c.userData?.pickOverlay) {
          (c as THREE.MeshBasicMaterial).color.setHex(hex);
          c.transparent = true;
          // status colours stay off the model (no green blocks over the homes); only the selected home gets a soft highlight
          c.opacity = strong ? 0.35 : 0;
        }
        cache.set(key, c);
      }
      return c;
    };
    const cutTop = floor === null ? null : (floorTopRef.current.get(floor) ?? null);
    for (const m of meshesRef.current) {
      // restore, dispose previous paint
      const cur = Array.isArray(m.mesh.material) ? m.mesh.material : [m.mesh.material];
      const orig = Array.isArray(m.orig) ? m.orig : [m.orig];
      cur.forEach((c) => !orig.includes(c) && c.dispose());
      m.mesh.material = m.orig;
      const hex = m.code && m.code === selected ? TINT.selected : m.code && tint?.[m.code] ? TINT[tint[m.code]] : null;
      if (hex !== null) {
        const strong = m.code === selected;
        m.mesh.material = Array.isArray(m.orig) ? m.orig.map((o) => paint(o, hex, strong)) : paint(m.orig, hex, strong);
      }
      // floor cut: hide upper floors' units and anything that starts above this floor's top
      m.mesh.visible = cutTop === null ? true : m.code ? floorOf(m.code) <= (floor as number) : m.minY < cutTop - 0.01;
    }
  }, [selected, tint, floor, loadedAt]);

  // Day / Dusk / Night: recolour the ground to match the sky
  useEffect(() => {
    setGroundColor(groundRef.current, BACKDROPS[backdrop].ground);
    fogRef.current?.color.setHex(BACKDROPS[backdrop].fog);
  }, [backdrop, state]);

  // Lighting: dim the sun at dusk / night, and at night light the glass gold (as if every room were lit)
  useEffect(() => {
    const L = lightsRef.current;
    if (!L) return;
    const look = LIGHTING[backdrop];
    L.hemi.intensity = hasSiteRef.current ? look.hemi * 0.9 : look.hemi;
    if (hasSiteRef.current) envRef.current?.load(backdrop);
    L.hemi.color.setHex(look.sky);
    L.hemi.groundColor.setHex(look.groundLight);
    L.sun.intensity = look.sun;
    L.sun.color.setHex(look.sunColor);
    L.glow.intensity = 0;
    const night = backdrop === "night";
    const box = new THREE.Box3();
    for (const { mesh, orig } of meshesRef.current) {
      for (const m of (Array.isArray(orig) ? orig : [orig]) as THREE.MeshStandardMaterial[]) {
        if (!m || !("emissive" in m) || !m.emissive) continue;
        if (!isGlass(m)) continue;
        m.userData.dayEmissive ??= { hex: m.emissive.getHex(), intensity: m.emissiveIntensity, map: m.emissiveMap };
        const d = m.userData.dayEmissive as { hex: number; intensity: number; map: THREE.Texture | null };
        const map = night ? null : d.map;
        if (night) {
          m.emissive.setHex(0xffb347);
          m.emissiveIntensity = 1.25;
        } else {
          m.emissive.setHex(d.hex);
          m.emissiveIntensity = d.intensity;
        }
        // changing a texture slot recompiles the shader — only do it when it really changes
        if (m.emissiveMap !== map) {
          m.emissiveMap = map;
          m.needsUpdate = true;
        }
      }
      // the warm light inside the building — not the street lights / neighbours of a site setting
      if (night && !mesh.userData.inSite) box.expandByObject(mesh);
    }
    if (night && !box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      L.glow.position.set(c.x, box.min.y + size.y * 0.45, c.z);
      L.glow.distance = Math.max(size.x, size.z) * 1.4;
      L.glow.intensity = Math.max(size.x, size.z) ** 2 * 0.22;
    }
  }, [backdrop, state, loadedAt]);

  return (
    <div className={cn("relative h-full w-full overflow-hidden", className)}>
      <SceneBackdrop preset={backdrop} />
      <div ref={hostRef} className="absolute inset-0" />
      <BackdropSwitcher value={backdrop} onChange={setBackdrop} className="absolute right-4 top-4 z-10" />
      {state === "loading" && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-3 rounded-2xl bg-surface/85 px-6 py-4 shadow-soft ring-1 ring-line backdrop-blur">
          <div className="h-[3px] w-48 overflow-hidden rounded-full bg-ink-100">
            <div
              className="h-full rounded-full bg-accent-500 transition-[width] duration-200"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <p className="text-[13px] font-medium text-ink-500">Loading 3D model… {Math.round(progress * 100)}%</p>
        </div>
      )}
      {state === "error" && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
          <p className="rounded-2xl bg-surface/90 px-5 py-3 text-[14px] text-ink-700 shadow-soft">{error}</p>
        </div>
      )}
      {state === "ready" && views.length > 0 && (
        <div className="absolute bottom-4 left-4 right-36 z-10 flex flex-wrap items-center gap-1.5" data-camera-views>
          <span className="mr-1 inline-flex items-center gap-1 rounded-full bg-surface/90 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500 ring-1 ring-line backdrop-blur">
            <CameraIcon className="h-3.5 w-3.5" /> Angles
          </span>
          {views.map((v) => (
            <button
              key={v.label}
              type="button"
              onClick={() => {
                setActiveView(v.label);
                goToRef.current(v);
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-[12.5px] font-semibold shadow-soft ring-1 backdrop-blur transition",
                activeView === v.label ? "bg-accent-500 text-white ring-accent-500" : "bg-surface/95 text-ink-700 ring-line hover:text-ink-900"
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}
      {state === "ready" && (
        <button
          type="button"
          onClick={() => resetRef.current()}
          className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-surface/95 px-4 py-2 text-[13px] font-semibold text-ink-700 shadow-soft ring-1 ring-line backdrop-blur hover:text-ink-900"
        >
          <RotateCcw className="h-4 w-4" /> Reset view
        </button>
      )}
    </div>
  );
}
