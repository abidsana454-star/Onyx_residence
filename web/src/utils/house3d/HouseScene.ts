import * as THREE from "three";
import { makeGround, setGroundColor } from "./ground";
import { buildRoads, ROAD_W, type Roads } from "./roads";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Unit } from "@/data/units";
import { buildPlan, drawPlan, hitRoom, PLAN, PLAN_ASPECT, type PlanData, type PlanRoom, type RoomLabels } from "./plan3d";

export const FH = 3.0; // storey height
const MANSION_FH = 3.6;
export const fhOf = (spec: { mansion?: boolean }) => (spec.mansion ? MANSION_FH : FH);
const LIFT = 14; // floors above the opened storey move up by this much
const ROOF_H = 3.4;

export type FloorSpec = { n: number; units: Unit[] };
export type BuildingSpec = { id: string; cx: number; cz: number; W: number; D: number; floors: FloorSpec[]; mansion?: boolean };
export type Tone = "neutral" | "available" | "reserved" | "sold";

export type Pick =
  | { type: "floor"; b: string; f: number }
  | { type: "roof"; b: string }
  | { type: "room"; b: string; f: number; room: PlanRoom }
  | { type: "none" };

export type SceneState = {
  selectedBuilding: string | null;
  selectedFloor: number | null;
  selectedUnitId: string | null;
  /** tone per `${building}:${floor}` — only used while that building is selected */
  tones: Record<string, Tone>;
  /** Day 87: floors (`${building}:${floor}`) with units matching the list filters; null = no filter → nothing dimmed */
  match?: Set<string> | null;
};

export type Handlers = {
  onHover: (p: Pick, x: number, y: number) => void;
  onClick: (p: Pick) => void;
  onFrame?: (pins: Record<string, { x: number; y: number }>) => void;
};

const MANSION_WALL = 0x5a4c40;
// Modern luxury facades (warm graphite / bronze, VELMY-like). Status tints only show on the selected building.
const WALL: Record<Tone, number> = { neutral: 0x4a3f37, available: 0x2f8a63, reserved: 0xb5822e, sold: 0xa2433e };

type FloorNode = { n: number; group: THREE.Group; body: THREE.Mesh; mat: THREE.MeshStandardMaterial; lift: number; shell: THREE.Mesh };
type BuildingNode = { spec: BuildingSpec; group: THREE.Group; floors: FloorNode[]; roofGroup: THREE.Group; roofH: number; roofLift: number };

const rnd = (() => {
  let s = 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
})();

export class HouseScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  root = new THREE.Group();
  nodes = new Map<string, BuildingNode>();
  pickables: THREE.Object3D[] = [];
  plan: PlanData | null = null;
  planMesh: THREE.Mesh;
  planCanvas = document.createElement("canvas");
  planTex: THREE.CanvasTexture;
  planKey = "";
  hoverRoom: PlanRoom | null = null;
  hoverFloor: { b: string; f: number } | null = null;
  /** Day 88: storey hovered elsewhere (a card in the unit list) */
  private extHover: { b: string; f: number } | null = null;
  state: SceneState = { selectedBuilding: null, selectedFloor: null, selectedUnitId: null, tones: {} };
  labels: RoomLabels = { living: "Living", kitchen: "Kitchen", bedroom: "Bedroom", bath: "Bath", terrace: "Terrace", core: "Stairs & lift" };
  handlers: Handlers;
  private raf = 0;
  private home = { az: 0.6, polar: 0.92, dist: 90 };
  private target = new THREE.Vector3(0, 6, 0);
  private goalAz: number | null = null;
  private focusGoal: { r: number; polar: number } | null = null;
  private center = new THREE.Vector3(0, 6, 0);
  private down: { x: number; y: number; t: number } | null = null;
  private ray = new THREE.Raycaster();
  private w = 1;
  private h = 1;
  private disposed = false;
  private ground: THREE.Mesh;
  private roads: Roads | null = null;
  private lastT = 0;

  constructor(private canvas: HTMLCanvasElement, handlers: Handlers) {
    this.handlers = handlers;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.camera = new THREE.PerspectiveCamera(32, 1, 1, 600);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.enablePan = false;
    this.controls.maxPolarAngle = 1.5;
    this.controls.minPolarAngle = 0.15;
    this.controls.rotateSpeed = 0.7;
    this.controls.autoRotateSpeed = 1.4;
    this.controls.addEventListener("start", () => {
      this.goalAz = null;
      this.focusGoal = null;
    });

    this.scene.add(this.root);
    // Golden-hour light: warm low sun + cool sky fill, soft haze into the navy stage
    this.scene.fog = new THREE.Fog(0x0c2226, 170, 420);
    // Land around the site plate that fades into the sky backdrop (colour follows Day / Dusk / Night)
    this.ground = makeGround(320, 0x6f8f55);
    this.ground.position.y = -1.32;
    this.scene.add(this.ground);
    this.scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x2a2219, 1.35));
    const fill = new THREE.DirectionalLight(0xa8d4d8, 0.55);
    fill.position.set(-60, 40, -50);
    this.scene.add(fill);
    const sun = new THREE.DirectionalLight(0xffd6a3, 3.1);
    sun.position.set(70, 62, 34);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80; sc.near = 10; sc.far = 220;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    this.scene.add(sun);

    this.planCanvas.width = 1520;
    this.planCanvas.height = Math.round(1520 / PLAN_ASPECT);
    this.planTex = new THREE.CanvasTexture(this.planCanvas);
    this.planTex.colorSpace = THREE.SRGBColorSpace;
    this.planTex.anisotropy = 8;
    this.planMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.planTex, side: THREE.DoubleSide, toneMapped: false })
    );
    this.planMesh.rotation.x = -Math.PI / 2;
    this.planMesh.visible = false;
    this.scene.add(this.planMesh);

    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointerup", this.onUp);
    this.loop();
  }

  /* ------------------------------------------------------------ build */
  setData(buildings: BuildingSpec[], reframe: boolean) {
    this.clear();
    if (!buildings.length) return;
    const minX = Math.min(...buildings.map((b) => b.cx - b.W / 2));
    const maxX = Math.max(...buildings.map((b) => b.cx + b.W / 2));
    const minZ = Math.min(...buildings.map((b) => b.cz - b.D / 2));
    const maxZ = Math.max(...buildings.map((b) => b.cz + b.D / 2));
    const gx0 = minX - 24, gx1 = maxX + 24, gz0 = minZ - 18, gz1 = maxZ + 32;

    const mat = (c: number, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, shadow = true) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      return mesh;
    };

    // Ground plate
    const plate = box(gx1 - gx0, 0.8, gz1 - gz0, mat(0x34472f), (gx0 + gx1) / 2, -0.4, (gz0 + gz1) / 2, false);
    this.root.add(plate);
    const rim = box(gx1 - gx0 + 1.2, 0.5, gz1 - gz0 + 1.2, mat(0x182628), (gx0 + gx1) / 2, -1.05, (gz0 + gz1) / 2, false);
    this.root.add(rim);

    // Ring road round every building + driveways + traffic (Onyx update)
    const roads = buildRoads(this.root, buildings);
    this.roads = roads;
    const roadEdge = roads.ring.z1 + ROAD_W / 2 + 0.7;

    // Lawn + path + pool (beyond the ring road)
    const lawnZ0 = roadEdge + 1.5, lawnZ1 = gz1 - 3;
    const lawn = box(gx1 - gx0 - 6, 0.06, lawnZ1 - lawnZ0, mat(0x4c7a3c, 1), (gx0 + gx1) / 2, 0.03, (lawnZ0 + lawnZ1) / 2, false);
    this.root.add(lawn);
    const midX = (minX + maxX) / 2;
    this.root.add(box(3.4, 0.1, lawnZ1 - roadEdge, mat(0x9d927f), midX, 0.06, (roadEdge + lawnZ1) / 2, false));
    const poolW = Math.min(18, (gx1 - gx0) * 0.22);
    const poolX = gx1 - poolW / 2 - 6, poolZ = (lawnZ0 + lawnZ1) / 2 + 1;
    this.root.add(box(poolW + 1.6, 0.14, 8.6, mat(0xb9ad98), poolX, 0.08, poolZ, false));
    const water = box(poolW, 0.1, 7, new THREE.MeshStandardMaterial({ color: 0x2b8fb3, roughness: 0.06, metalness: 0.25, emissive: 0x0b3b52, emissiveIntensity: 0.4 }), poolX, 0.14, poolZ, false);
    this.root.add(water);

    // Mansion courtyard: lawn, cross paths, forecourt with fountain
    const mans = buildings.find((b) => b.mansion);
    if (mans) {
      const cx0 = minX - 5, cx1 = maxX + 5, cz0 = minZ - 5, cz1 = maxZ + 5;
      this.root.add(box(cx1 - cx0, 0.05, cz1 - cz0, mat(0x4f8040, 1), (cx0 + cx1) / 2, 0.025, (cz0 + cz1) / 2, false));
      const pathMat = mat(0xa3988a);
      this.root.add(box(cx1 - cx0, 0.08, 3.4, pathMat, (cx0 + cx1) / 2, 0.05, mans.cz, false));
      this.root.add(box(3.4, 0.08, cz1 - cz0, pathMat, mans.cx, 0.05, (cz0 + cz1) / 2, false));
      const fz = mans.cz + mans.D / 2 + 8.5;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 0.1, 40), pathMat);
      disc.position.set(mans.cx, 0.06, fz);
      disc.receiveShadow = true;
      this.root.add(disc);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.2, 0.8, 24), mat(0xc9bfae));
      basin.position.set(mans.cx, 0.45, fz);
      basin.castShadow = true;
      this.root.add(basin);
      const wtr = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.1, 24), new THREE.MeshStandardMaterial({ color: 0x2b8fb3, roughness: 0.06, metalness: 0.25 }));
      wtr.position.set(mans.cx, 0.86, fz);
      this.root.add(wtr);
    }

    // Trees
    const trunk = mat(0x4a3a2c), leaf = mat(0x2c5233, 0.95), leaf2 = mat(0x3a6640, 0.95);
    const addTree = (x: number, z: number, s: number) => {
      const g = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.22 * s, 1.4 * s, 6), trunk);
      t.position.y = 0.7 * s; t.castShadow = true; g.add(t);
      // three stacked cones = slim pine
      [[1.55, 2.6, 1.9], [1.2, 2.2, 3.2], [0.8, 1.8, 4.3]].forEach(([r, h, y], k) => {
        const c = new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 8), k === 1 ? leaf2 : leaf);
        c.position.y = y * s; c.castShadow = true; g.add(c);
      });
      g.rotation.y = rnd() * Math.PI;
      g.position.set(x, 0, z);
      this.root.add(g);
    };
    const nearBuilding = (x: number, z: number, m: number) => buildings.some((b) => Math.abs(x - b.cx) < b.W / 2 + m && Math.abs(z - b.cz) < b.D / 2 + m);
    let placed = 0;
    for (let i = 0; i < 260 && placed < 46; i++) {
      const x = gx0 + 3 + rnd() * (gx1 - gx0 - 6);
      const z = gz0 + 3 + rnd() * (gz1 - gz0 - 6);
      if (nearBuilding(x, z, 4.5)) continue;
      if (roads.onRoad(x, z, 2.2)) continue;
      if (Math.abs(x - poolX) < poolW / 2 + 3 && Math.abs(z - poolZ) < 7) continue;
      if (Math.abs(x - midX) < 3.5 && z > maxZ) continue;
      addTree(x, z, 0.8 + rnd() * 0.55);
      placed++;
    }

    // Buildings
    // Floor slabs in light stone, deep tinted glass with warm interior glow, glass balustrades, metal roofs
    const wall = mat(0x4a3f37), trim = mat(0xd9d2c5, 0.75);
    const glass = new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.08, metalness: 0.65, emissive: 0xffb36b, emissiveIntensity: 0.16 });
    const railing = new THREE.MeshStandardMaterial({ color: 0xa9c3d6, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.2 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb9c0cc, roughness: 0.35, metalness: 0.55 });
    const roofTrim = new THREE.MeshStandardMaterial({ color: 0x1f2329, roughness: 0.6, metalness: 0.3 });
    const mansionRoof = roofMat;
    const colMat = mat(0xd9d2c5, 0.7);
    const planter = mat(0x3f6b3a, 0.95);
    void wall;

    for (const spec of buildings) {
      const fh = fhOf(spec);
      const m = !!spec.mansion;
      const g = new THREE.Group();
      g.position.set(spec.cx, 0, spec.cz);
      const floors: FloorNode[] = [];
      const nWinF = Math.max(2, Math.round(spec.W / 3.3));
      const nWinS = Math.max(1, Math.round(spec.D / 3.6));

      spec.floors.forEach((fs, i) => {
        const fg = new THREE.Group();
        fg.position.y = i * fh;
        const bm = new THREE.MeshStandardMaterial({ color: spec.mansion ? MANSION_WALL : WALL.neutral, roughness: 0.9 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(spec.W, fh - 0.16, spec.D), bm);
        body.position.y = (fh - 0.16) / 2;
        body.castShadow = true; body.receiveShadow = true;
        body.userData = { b: spec.id, f: fs.n };
        fg.add(body);
        this.pickables.push(body);

        const slab = new THREE.Mesh(new THREE.BoxGeometry(spec.W + 0.5, 0.16, spec.D + 0.5), trim);
        slab.position.y = fh - 0.08;
        slab.castShadow = true; slab.receiveShadow = true;
        slab.userData = { b: spec.id, f: fs.n };
        fg.add(slab);
        this.pickables.push(slab);

        // windows front/back/sides
        const wy = fh * 0.46;
        for (let k = 0; k < nWinF; k++) {
          const wx = -spec.W / 2 + (spec.W / nWinF) * (k + 0.5);
          for (const sz of [1, -1]) {
            const m = new THREE.Mesh(new THREE.BoxGeometry((spec.W / nWinF) * 0.78, fh * 0.74, 0.12), glass);
            m.position.set(wx, wy, sz * (spec.D / 2 + 0.02));
            fg.add(m);
          }
        }
        for (let k = 0; k < nWinS; k++) {
          const wz = -spec.D / 2 + (spec.D / nWinS) * (k + 0.5);
          for (const sx of [1, -1]) {
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, fh * 0.74, (spec.D / nWinS) * 0.72), glass);
            m.position.set(sx * (spec.W / 2 + 0.02), wy, wz);
            fg.add(m);
          }
        }
        // terrace + railing (front, +Z)
        const tw = spec.W * (m ? 0.92 : 0.62);
        if (!m || i === spec.floors.length - 1) {
        const terr = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.14, 1.2), trim);
        terr.position.set(0, 0.07 + (i === 0 ? 0 : 0), spec.D / 2 + 0.6 + 0.25);
        terr.castShadow = true; terr.receiveShadow = true;
        fg.add(terr);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.75, 0.05), railing);
        rail.position.set(0, 0.5, spec.D / 2 + 1.8);
        fg.add(rail);
        for (const px of [-tw / 2 + 0.7, tw / 2 - 0.7]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.7), planter);
          p.position.set(px, 0.42, spec.D / 2 + 1.35);
          p.castShadow = true;
          fg.add(p);
        }
        }

        if (m && i < 2) {
          const span = spec.W * 0.34;
          for (let c = 0; c < 6; c++) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, fh - 0.2, 12), colMat);
            col.position.set(-span / 2 + (span * c) / 5, (fh - 0.2) / 2, spec.D / 2 + 2.2);
            col.castShadow = true;
            fg.add(col);
          }
          const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.4, 0.3, 2.8), trim);
          beam.position.set(0, fh - 0.15, spec.D / 2 + 1.7);
          beam.castShadow = true; beam.receiveShadow = true;
          fg.add(beam);
          if (i === 1) {
            const sh = new THREE.Shape();
            sh.moveTo(-(span + 1.6) / 2, 0); sh.lineTo((span + 1.6) / 2, 0); sh.lineTo(0, 2.4); sh.closePath();
            const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 2.8, bevelEnabled: false }), trim);
            ped.position.set(0, fh, spec.D / 2 + 0.3);
            ped.castShadow = true;
            fg.add(ped);
          }
        }

        // Day 87: thin see-through shell around the storey — tinted blue when its units match the list filters,
        // dark when they don't (the facade's windows / trims are shared materials, so the body colour alone barely shows)
        const shellMat = new THREE.MeshBasicMaterial({ color: 0x6fc3cc, transparent: true, opacity: 0, depthWrite: false });
        const shell = new THREE.Mesh(new THREE.BoxGeometry(spec.W + 0.5, fh - 0.06, spec.D + (m ? 0.5 : 4.4)), shellMat);
        shell.position.set(0, (fh - 0.06) / 2, m ? 0 : 1.95);
        shell.visible = false;
        shell.renderOrder = 2;
        fg.add(shell);
        g.add(fg);
        floors.push({ n: fs.n, group: fg, body, mat: bm, lift: 0, shell });
      });

      // Roofs (grouped so they can lift / hide together)
      const topY = spec.floors.length * fh;
      const rg = new THREE.Group();
      rg.position.y = topY;
      // Modern roof: overhanging metal slab + dark parapet + rooftop plant box (pickable as "roof")
      const hip = (w: number, d: number, h: number, x: number, y: number, mat: THREE.Material) => {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 2.6, 0.38, d + 2.6), mat);
        slab.position.set(x, y + 0.55, 0);
        slab.castShadow = true; slab.receiveShadow = true;
        slab.userData = { b: spec.id, roof: true };
        rg.add(slab);
        this.pickables.push(slab);
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.4, d + 0.2), roofTrim);
        parapet.position.set(x, y + 0.2, 0);
        parapet.castShadow = true;
        rg.add(parapet);
        const plant = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, Math.min(h * 0.38, 1.4), d * 0.4), roofTrim);
        plant.position.set(x, y + 0.74 + Math.min(h * 0.38, 1.4) / 2, 0);
        plant.castShadow = true;
        plant.userData = { b: spec.id, roof: true };
        rg.add(plant);
        this.pickables.push(plant);
      };
      let roofH = ROOF_H;
      if (m) {
        hip(spec.W * 0.5, spec.D, ROOF_H * 0.95, -spec.W * 0.25, 0, mansionRoof);
        hip(spec.W * 0.5, spec.D, ROOF_H * 0.95, spec.W * 0.25, 0, mansionRoof);
        const tw2 = spec.W * 0.2, td = spec.D * 0.62;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(tw2, 2.4, td), new THREE.MeshStandardMaterial({ color: MANSION_WALL, roughness: 0.9 }));
        tower.position.y = 1.2 + 0.2;
        tower.castShadow = true; tower.receiveShadow = true;
        tower.userData = { b: spec.id, roof: true };
        rg.add(tower);
        this.pickables.push(tower);
        for (const sx of [-1, 1]) {
          const tw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 1.1), glass);
          tw.position.set(sx * (tw2 / 2 + 0.02), 1.5, 0);
          rg.add(tw);
        }
        hip(tw2, td, ROOF_H * 1.5, 0, 2.4 + 0.2, mansionRoof);
        roofH = 2.6 + ROOF_H * 1.5;
      } else {
        hip(spec.W, spec.D, ROOF_H, 0, 0, roofMat);
      }
      g.add(rg);

      this.root.add(g);
      this.nodes.set(spec.id, { spec, group: g, floors, roofGroup: rg, roofH, roofLift: 0 });
    }

    // Framing
    const sizeX = gx1 - gx0, sizeZ = gz1 - gz0;
    const maxFloors = Math.max(...buildings.map((b) => (b.floors.length * fhOf(b)) / FH));
    this.center.set((minX + maxX) / 2, Math.max(4, maxFloors * FH * 0.4), (minZ + maxZ) / 2 + 3);
    const tanH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distH = (sizeX * 0.5 * 0.8) / (tanH * Math.max(this.camera.aspect, 0.5));
    const distV = (Math.max(sizeZ * 0.55, maxFloors * FH * 1.25) + 8) / tanH;
    this.home.dist = Math.max(distH, distV, 60);
    this.controls.minDistance = 22;
    this.controls.maxDistance = this.home.dist * 1.7;
    this.target.copy(this.center);
    if (reframe) this.goHome(true);
    this.applyState();
  }

  private clear() {
    this.nodes.clear();
    this.roads = null;
    this.pickables = [];
    for (const c of [...this.root.children]) {
      this.root.remove(c);
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mm = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mm)) mm.forEach((x) => x.dispose());
        else mm?.dispose();
      });
    }
  }

  /* ------------------------------------------------------------ state */
  setState(s: SceneState) {
    const prev = this.state;
    this.state = s;
    // zoom in on an opened storey (and back out again when it is closed)
    if (s.selectedBuilding !== prev.selectedBuilding || s.selectedFloor !== prev.selectedFloor) {
      if (s.selectedBuilding && s.selectedFloor != null) {
        const bw = this.nodes.get(s.selectedBuilding)?.spec.W ?? 18;
        this.focusGoal = { r: Math.max(this.controls.minDistance, Math.min(this.home.dist * 0.8, bw * 2.3)), polar: 0.7 };
        this.controls.autoRotate = false;
      } else if (prev.selectedFloor != null) {
        this.focusGoal = { r: this.home.dist, polar: this.home.polar };
      }
    }
    this.applyState();
  }
  setExternalHover(h: { b: string; f: number } | null) {
    if (h?.b === this.extHover?.b && h?.f === this.extHover?.f) return;
    this.extHover = h;
    this.applyState();
  }
  setLabels(l: RoomLabels) {
    this.labels = l;
    this.planKey = "";
    this.applyState();
  }

  private applyState() {
    const { selectedBuilding: sb, selectedFloor: sf, tones, match } = this.state;
    const edge = new THREE.Color(0x4fa3ad);
    this.nodes.forEach((node, id) => {
      node.floors.forEach((fl) => {
        const isHover = (this.hoverFloor?.b === id && this.hoverFloor.f === fl.n) || (this.extHover?.b === id && this.extHover.f === fl.n);
        const isSel = sb === id && sf === fl.n;
        const tone: Tone = sb === id ? tones[`${id}:${fl.n}`] ?? "neutral" : "neutral";
        const base = isSel ? 0xd9c8b0 : tone === "neutral" && node.spec.mansion ? MANSION_WALL : WALL[tone];
        const isMatch = !!match && match.has(`${id}:${fl.n}`);
        // filters on: matching storeys glow blue, the rest goes dark grey (selection / hover still win)
        fl.mat.color.setHex(match && !isSel && !isHover ? (isMatch ? 0xd2f0f2 : 0x3a4152) : base);
        fl.mat.emissive.copy(edge);
        fl.mat.emissiveIntensity = isHover ? 0.45 : isSel ? 0.22 : isMatch ? 0.3 : 0;
        const sm = fl.shell.material as THREE.MeshBasicMaterial;
        fl.shell.visible = !!match && !isSel && !isHover;
        sm.color.setHex(isMatch ? 0x6fc3cc : 0x0c2226);
        sm.opacity = isMatch ? 0.42 : 0.62;
      });
    });
    this.refreshPlan();
  }

  private selIndex(): number {
    const { selectedBuilding: sb, selectedFloor: sf } = this.state;
    if (!sb || sf == null) return -1;
    return this.nodes.get(sb)?.floors.findIndex((f) => f.n === sf) ?? -1;
  }

  private refreshPlan() {
    const { selectedBuilding: sb, selectedFloor: sf } = this.state;
    const node = sb ? this.nodes.get(sb) : undefined;
    const idx = this.selIndex();
    if (!node || idx < 0 || sf == null) {
      this.planMesh.visible = false;
      this.plan = null;
      this.planKey = "";
      this.hoverRoom = null;
      return;
    }
    const units = node.spec.floors[idx].units;
    const key = `${sb}:${sf}:${units.map((u) => u.id + u.status).join(",")}:${this.state.selectedUnitId}:${this.hoverRoom ? this.hoverRoom.unit.id + this.hoverRoom.room.x + this.hoverRoom.room.y : ""}:${this.labels.living}`;
    if (!this.plan || this.planKey.split("|")[0] !== `${sb}:${sf}`) {
      this.plan = buildPlan(units);
      this.hoverRoom = null;
    }
    this.planMesh.scale.set(node.spec.W, node.spec.D, 1);
    this.planMesh.visible = true;
    if (key !== this.planKey.split("|")[1]) {
      drawPlan(this.planCanvas, this.plan, { hover: this.hoverRoom, selectedUnitId: this.state.selectedUnitId, labels: this.labels });
      this.planTex.needsUpdate = true;
    }
    this.planKey = `${sb}:${sf}|${key}`;
  }

  /* ------------------------------------------------------------ camera */
  private sph() {
    const off = this.camera.position.clone().sub(this.controls.target);
    const r = off.length();
    return { r, az: Math.atan2(off.x, off.z), polar: Math.acos(THREE.MathUtils.clamp(off.y / r, -1, 1)) };
  }
  private place(r: number, az: number, polar: number) {
    const t = this.controls.target;
    this.camera.position.set(t.x + r * Math.sin(polar) * Math.sin(az), t.y + r * Math.cos(polar), t.z + r * Math.sin(polar) * Math.cos(az));
  }
  goHome(instant = false) {
    this.controls.autoRotate = false;
    if (instant) {
      this.controls.target.copy(this.target);
      this.place(this.home.dist, this.home.az, this.home.polar);
      this.goalAz = null;
    } else {
      this.goalAz = this.home.az;
    }
  }
  /** az: 0 = front (+Z), π/2 = right (+X), π = back, -π/2 = left */
  setView(az: number) {
    this.controls.autoRotate = false;
    this.goalAz = az;
  }
  setAutoRotate(v: boolean) {
    this.controls.autoRotate = v;
    if (v) this.goalAz = null;
  }
  get autoRotate() {
    return this.controls.autoRotate;
  }

  /** Match the sky behind the canvas: ground colour + haze colour. */
  setBackdrop(groundColor: number, fogColor: number) {
    setGroundColor(this.ground, groundColor);
    (this.scene.fog as THREE.Fog).color.setHex(fogColor);
  }

  resize(w: number, h: number) {
    this.w = Math.max(w, 1);
    this.h = Math.max(h, 1);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  /* ------------------------------------------------------------ picking */
  private pick(e: PointerEvent): { pick: Pick; x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    this.ray.setFromCamera(new THREE.Vector2((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1), this.camera);
    const objs: THREE.Object3D[] = this.pickables.filter((o) => o.visible && o.parent?.visible !== false);
    if (this.planMesh.visible) objs.push(this.planMesh);
    const hit = this.ray.intersectObjects(objs, false)[0];
    if (!hit) return { pick: { type: "none" }, x, y };
    if (hit.object === this.planMesh && this.plan && hit.uv) {
      const px = PLAN.x + hit.uv.x * PLAN.w;
      const py = PLAN.y + (1 - hit.uv.y) * PLAN.h;
      const room = hitRoom(this.plan, px, py);
      const { selectedBuilding: b, selectedFloor: f } = this.state;
      if (room && b && f != null) return { pick: { type: "room", b, f, room }, x, y };
      if (b && f != null) return { pick: { type: "floor", b, f }, x, y };
      return { pick: { type: "none" }, x, y };
    }
    const d = hit.object.userData as { b: string; f?: number; roof?: boolean };
    if (d.roof) return { pick: { type: "roof", b: d.b }, x, y };
    return { pick: { type: "floor", b: d.b, f: d.f as number }, x, y };
  }

  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.buttons) return;
    const { pick, x, y } = this.pick(e);
    const hf = pick.type === "floor" ? { b: pick.b, f: pick.f } : pick.type === "room" ? { b: pick.b, f: pick.f } : null;
    const hr = pick.type === "room" ? pick.room : null;
    const changed = hf?.b !== this.hoverFloor?.b || hf?.f !== this.hoverFloor?.f || hr !== this.hoverRoom;
    this.hoverFloor = hf;
    this.hoverRoom = hr;
    if (changed) this.applyState();
    this.canvas.style.cursor = pick.type === "none" ? "grab" : "pointer";
    this.handlers.onHover(pick, x, y);
  };
  private onLeave = () => {
    if (this.hoverFloor || this.hoverRoom) {
      this.hoverFloor = null;
      this.hoverRoom = null;
      this.applyState();
    }
    this.handlers.onHover({ type: "none" }, 0, 0);
  };
  private onDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
  };
  private onUp = (e: PointerEvent) => {
    const d = this.down;
    this.down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 600) return;
    this.handlers.onClick(this.pick(e).pick);
  };

  /* ------------------------------------------------------------ loop */
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = this.lastT ? Math.min(0.1, (now - this.lastT) / 1000) : 0;
    this.lastT = now;
    this.roads?.update(dt);

    // focus target follows selection
    const { selectedBuilding: sb } = this.state;
    const idx = this.selIndex();
    const goal = this.center.clone();
    const node = sb ? this.nodes.get(sb) : undefined;
    if (node) {
      const nf = fhOf(node.spec);
      goal.set(node.spec.cx, idx >= 0 ? (idx + 0.6) * nf : node.spec.floors.length * nf * 0.45, node.spec.cz);
    }
    const t = this.controls.target;
    const delta = goal.sub(t).multiplyScalar(0.07);
    if (delta.lengthSq() > 1e-6) {
      t.add(delta);
      this.camera.position.add(delta);
    }

    // animated view change (shortest way round)
    if (this.goalAz !== null) {
      const s = this.sph();
      let d = this.goalAz - s.az;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const dp = this.home.polar - s.polar;
      if (Math.abs(d) < 0.003) {
        this.goalAz = null;
      } else {
        this.place(s.r, s.az + d * 0.1, s.polar + dp * 0.06);
      }
    }

    // lift storeys above the opened one
    this.nodes.forEach((n, id) => {
      const open = sb === id ? idx : -1;
      n.floors.forEach((fl, i) => {
        const want = open >= 0 && i > open ? LIFT : 0;
        fl.lift += (want - fl.lift) * 0.12;
        fl.group.position.y = i * fhOf(n.spec) + fl.lift;
        fl.group.visible = fl.lift < 3.5;
      });
      const wantRoof = open >= 0 ? LIFT : 0;
      n.roofLift += (wantRoof - n.roofLift) * 0.12;
      const nfh = fhOf(n.spec);
      n.roofGroup.position.y = n.spec.floors.length * nfh + n.roofLift;
      n.roofGroup.visible = n.roofLift < 3.5;
      if (sb === id && idx >= 0) {
        this.planMesh.position.set(n.spec.cx, (idx + 1) * nfh + 0.03, n.spec.cz);
      }
    });

    if (this.focusGoal) {
      const s = this.sph();
      const dr = this.focusGoal.r - s.r;
      const dp = this.focusGoal.polar - s.polar;
      if (Math.abs(dr) < 0.3 && Math.abs(dp) < 0.01) this.focusGoal = null;
      else this.place(s.r + dr * 0.07, s.az, s.polar + dp * 0.07);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.handlers.onFrame) {
      const out: Record<string, { x: number; y: number }> = {};
      const v = new THREE.Vector3();
      this.nodes.forEach((n, id) => {
        const open = sb === id && idx >= 0;
        const pf = fhOf(n.spec);
        v.set(n.spec.cx, open ? (idx + 1) * pf + 0.3 : n.spec.floors.length * pf + n.roofH - 0.4, n.spec.cz).project(this.camera);
        out[id] = { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h };
      });
      this.handlers.onFrame(out);
    }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerleave", this.onLeave);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.controls.dispose();
    this.clear();
    this.planTex.dispose();
    this.renderer.dispose();
  }
}
