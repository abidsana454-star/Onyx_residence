import * as THREE from "three";
import type { BuildingSpec } from "./HouseScene";

/**
 * Site roads + traffic for the 3D Site.
 *
 * - A two-lane ring road (rounded rectangle) runs around every building.
 * - Every building gets a driveway to the ring: the shortest straight run (N / S / E / W) that does not cross
 *   another building. Equally short runs on opposite sides are both drawn (e.g. the mansion gets E + W).
 * - Cars drive round the ring in both directions (outer lane clockwise, inner lane anti-clockwise),
 *   evenly spaced per lane so they never collide.
 *
 * Everything is cheap: one shape mesh for the ring, instanced dashes, shared car geometry/materials.
 */

export const ROAD_W = 6; // two lanes, ~3 m each
const DRIVE_W = 4.2;
const CORNER_R = 7;
const Y = 0.1; // above lawn / courtyard paths

type Rect = { x0: number; z0: number; x1: number; z1: number };
type Lane = { pts: THREE.Vector2[]; cum: number[]; len: number };
type Car = { obj: THREE.Group; lane: Lane; s: number; speed: number; dir: 1 | -1 };

export type Roads = {
  /** The ring road centre-line rectangle (used to keep the lawn / pool clear). */
  ring: Rect;
  /** True when (x, z) is on (or within `m` of) any road — used to keep trees off the asphalt. */
  onRoad: (x: number, z: number, m: number) => boolean;
  /** Advance the traffic by `dt` seconds. */
  update: (dt: number) => void;
};

/** Points of a rounded rectangle (x/z plane), clockwise when viewed from above. */
function roundedRect(r: Rect, rad: number, seg = 10): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  const corners: [number, number, number][] = [
    [r.x1 - rad, r.z0 + rad, -Math.PI / 2], // NE  (z0 = north / far side)
    [r.x1 - rad, r.z1 - rad, 0], // SE
    [r.x0 + rad, r.z1 - rad, Math.PI / 2], // SW
    [r.x0 + rad, r.z0 + rad, Math.PI], // NW
  ];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      out.push(new THREE.Vector2(cx + Math.cos(a) * rad, cz + Math.sin(a) * rad));
    }
  }
  return out;
}

const grow = (r: Rect, d: number): Rect => ({ x0: r.x0 - d, z0: r.z0 - d, x1: r.x1 + d, z1: r.z1 + d });

function makeLane(pts: THREE.Vector2[]): Lane {
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) cum.push(cum[i - 1] + pts[i % pts.length].distanceTo(pts[i - 1]));
  return { pts, cum, len: cum[cum.length - 1] };
}

/** Position + heading on a closed lane at arc length s. */
function sample(l: Lane, s: number, out: THREE.Vector2): THREE.Vector2 {
  s = ((s % l.len) + l.len) % l.len;
  let lo = 0, hi = l.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (l.cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const a = l.pts[lo], b = l.pts[(lo + 1) % l.pts.length];
  const t = (s - l.cum[lo]) / Math.max(1e-6, l.cum[lo + 1] - l.cum[lo]);
  return out.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
}

/* ------------------------------------------------------------------ cars */

const CAR_COLORS = [0xf2f2ef, 0x223f45, 0x14181b, 0xa9b0b6, 0x8c2f2a, 0x3c5a73, 0xd8cfc0, 0x4a959f];

function carFactory() {
  const body = new THREE.BoxGeometry(1.9, 0.62, 4.3);
  const cabin = new THREE.BoxGeometry(1.62, 0.56, 2.2);
  const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 12).rotateZ(Math.PI / 2);
  const lamp = new THREE.BoxGeometry(0.42, 0.16, 0.06);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b2a2e, roughness: 0.1, metalness: 0.7 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff1c8, emissiveIntensity: 1.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xa31111, emissive: 0xff2a1a, emissiveIntensity: 1.2 });
  const paint = CAR_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.32, metalness: 0.55 }));

  return (i: number) => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(body, paint[i % paint.length]);
    b.position.y = 0.66;
    b.castShadow = true;
    g.add(b);
    const c = new THREE.Mesh(cabin, glassMat);
    c.position.set(0, 1.25, -0.2);
    c.castShadow = true;
    g.add(c);
    for (const [x, z] of [[-0.86, 1.35], [0.86, 1.35], [-0.86, -1.35], [0.86, -1.35]]) {
      const w = new THREE.Mesh(wheel, tyreMat);
      w.position.set(x, 0.36, z);
      g.add(w);
    }
    for (const sx of [-0.6, 0.6]) {
      const h = new THREE.Mesh(lamp, headMat);
      h.position.set(sx, 0.72, 2.16);
      g.add(h);
      const t = new THREE.Mesh(lamp, tailMat);
      t.position.set(sx, 0.72, -2.16);
      g.add(t);
    }
    return g;
  };
}

/* ------------------------------------------------------------------ build */

export function buildRoads(root: THREE.Group, buildings: BuildingSpec[]): Roads {
  const minX = Math.min(...buildings.map((b) => b.cx - b.W / 2));
  const maxX = Math.max(...buildings.map((b) => b.cx + b.W / 2));
  const minZ = Math.min(...buildings.map((b) => b.cz - b.D / 2));
  const maxZ = Math.max(...buildings.map((b) => b.cz + b.D / 2));
  // ring centre-line: clear of the building faces (and the mansion courtyard, which ends 5 m out)
  const ring: Rect = { x0: minX - 10, z0: minZ - 9, x1: maxX + 10, z1: maxZ + 9 };

  const asphalt = new THREE.MeshStandardMaterial({ color: 0x2c3336, roughness: 0.92, metalness: 0 });
  const kerb = new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.85 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xf1ede2, roughness: 0.6, emissive: 0x222222 });

  const flat = (geo: THREE.BufferGeometry, m: THREE.Material, y: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.rotation.x = -Math.PI / 2; // shape (x, -z) → world x/z, facing up
    mesh.position.y = y;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const ringShape = (half: number) => {
    const flip = (pts: THREE.Vector2[]) => pts.map((v) => new THREE.Vector2(v.x, -v.y));
    const outer = new THREE.Shape(flip(roundedRect(grow(ring, half), CORNER_R + half)));
    outer.holes.push(new THREE.Path(flip(roundedRect(grow(ring, -half), CORNER_R - half))));
    return new THREE.ShapeGeometry(outer, 4);
  };
  flat(ringShape(ROAD_W / 2 + 0.7), kerb, Y - 0.02);
  flat(ringShape(ROAD_W / 2), asphalt, Y);

  // dashed centre line (instanced)
  const centre = makeLane(roundedRect(ring, CORNER_R, 14));
  const DASH = 2.2, GAP = 2.6;
  const nDash = Math.floor(centre.len / (DASH + GAP));
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, DASH).rotateX(-Math.PI / 2), paint, nDash);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector2(), p2 = new THREE.Vector2();
  for (let i = 0; i < nDash; i++) {
    const s = i * (DASH + GAP);
    sample(centre, s, p);
    sample(centre, s + 0.5, p2);
    q.setFromAxisAngle(up, Math.atan2(p2.x - p.x, p2.y - p.y));
    m4.compose(new THREE.Vector3(p.x, Y + 0.012, p.y), q, new THREE.Vector3(1, 1, 1));
    dashes.setMatrixAt(i, m4);
  }
  dashes.receiveShadow = true;
  root.add(dashes);

  // driveways: building face → ring centre-line
  const drives: Rect[] = [];
  const blocked = (r: Rect, self: BuildingSpec) =>
    buildings.some(
      (b) => b !== self && r.x0 < b.cx + b.W / 2 + 1 && r.x1 > b.cx - b.W / 2 - 1 && r.z0 < b.cz + b.D / 2 + 1 && r.z1 > b.cz - b.D / 2 - 1
    );
  for (const b of buildings) {
    const hw = DRIVE_W / 2;
    const opts: { r: Rect; len: number }[] = [
      { r: { x0: b.cx - hw, x1: b.cx + hw, z0: ring.z0, z1: b.cz - b.D / 2 }, len: b.cz - b.D / 2 - ring.z0 }, // north
      { r: { x0: b.cx - hw, x1: b.cx + hw, z0: b.cz + b.D / 2, z1: ring.z1 }, len: ring.z1 - (b.cz + b.D / 2) }, // south
      { r: { x0: ring.x0, x1: b.cx - b.W / 2, z0: b.cz - hw, z1: b.cz + hw }, len: b.cx - b.W / 2 - ring.x0 }, // west
      { r: { x0: b.cx + b.W / 2, x1: ring.x1, z0: b.cz - hw, z1: b.cz + hw }, len: ring.x1 - (b.cx + b.W / 2) }, // east
    ].filter((o) => o.len > 0.5 && !blocked(o.r, b));
    if (!opts.length) continue;
    const best = Math.min(...opts.map((o) => o.len));
    for (const o of opts) if (o.len <= best * 1.05 + 0.5) drives.push(o.r);
  }
  for (const r of drives) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    const k = new THREE.Mesh(new THREE.BoxGeometry(w + (w < d ? 1.2 : 0), 0.04, d + (d < w ? 1.2 : 0)), kerb);
    k.position.set((r.x0 + r.x1) / 2, Y - 0.03, (r.z0 + r.z1) / 2);
    k.receiveShadow = true;
    root.add(k);
    const a = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), asphalt);
    a.position.set((r.x0 + r.x1) / 2, Y - 0.005, (r.z0 + r.z1) / 2);
    a.receiveShadow = true;
    root.add(a);
  }

  // traffic: outer lane clockwise, inner lane anti-clockwise
  const outer = makeLane(roundedRect(grow(ring, ROAD_W / 4), CORNER_R + ROAD_W / 4, 14));
  const inner = makeLane(roundedRect(grow(ring, -ROAD_W / 4), CORNER_R - ROAD_W / 4, 14));
  const make = carFactory();
  const cars: Car[] = [];
  const perLane = Math.max(3, Math.min(7, Math.round(centre.len / 70)));
  let n = 0;
  for (const [lane, dir] of [[outer, 1], [inner, -1]] as const) {
    const speed = dir === 1 ? 9 : 7.5; // m/s ≈ 30 km/h — a calm, residential pace
    for (let i = 0; i < perLane; i++) {
      const obj = make(n++);
      obj.userData.car = true;
      root.add(obj);
      cars.push({ obj, lane, s: (i / perLane) * lane.len + (dir === 1 ? 0 : lane.len / perLane / 2), speed, dir });
    }
  }

  const a = new THREE.Vector2(), b2 = new THREE.Vector2();
  const update = (dt: number) => {
    for (const c of cars) {
      c.s += c.speed * c.dir * dt;
      sample(c.lane, c.s, a);
      sample(c.lane, c.s + c.dir * 1.2, b2);
      c.obj.position.set(a.x, Y, a.y);
      c.obj.rotation.y = Math.atan2(b2.x - a.x, b2.y - a.y);
    }
  };
  update(0);

  const ringOuter = grow(ring, ROAD_W / 2 + 0.7);
  const ringInner = grow(ring, -(ROAD_W / 2 + 0.7));
  const onRoad = (x: number, z: number, m: number) => {
    const inOuter = x > ringOuter.x0 - m && x < ringOuter.x1 + m && z > ringOuter.z0 - m && z < ringOuter.z1 + m;
    const inInner = x > ringInner.x0 + m && x < ringInner.x1 - m && z > ringInner.z0 + m && z < ringInner.z1 - m;
    if (inOuter && !inInner) return true;
    return drives.some((r) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m);
  };

  return { ring, onRoad, update };
}
