// Site setting for any project GLB: terrain + lawn, roads along curves (kerbs, pavements, markings, lights),
// trees that avoid the buildings, optional neighbouring houses, and named camera angles.
//   node site.mjs <magnolia|aurelia> <in.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshGPUInstancing } from '@gltf-transform/extensions';
import { meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import { SITES } from './sites.mjs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const [SITE, inp, out] = process.argv.slice(2);
const S = SITES[SITE]; if (!S) throw new Error('unknown site ' + SITE);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
const root = doc.getRoot(); const scene = root.listScenes()[0]; const buffer = root.listBuffers()[0];
const T0 = Date.now(); const log = (s) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
let seed = S.seed ?? 4242; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const R = (a, b) => a + rnd() * (b - a);
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z); const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }; const tx = x - xi, tz = z - zi; const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz); return (h(xi, zi) * (1 - sx) + h(xi + 1, zi) * sx) * (1 - sz) + (h(xi, zi + 1) * (1 - sx) + h(xi + 1, zi + 1) * sx) * sz; }
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.15;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const B = S.bounds; // [x0, x1, z0, z1] of the project
const siteDist = (x, z) => Math.hypot(Math.max(B[0] - x, 0, x - B[1]), Math.max(B[2] - z, 0, z - B[3]));

/* ── roads: smooth centre lines sampled every 3 m ── */
function sampleLine(pts, step = 3) {
  const P = [pts[0], ...pts, pts[pts.length - 1]]; const out = [];
  for (let i = 1; i < P.length - 2; i++) { const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]]; const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; const c = (a, b, c2, d) => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3); out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]); } }
  out.push(pts[pts.length - 1]); return out;
}
const ROADS = S.roads.map((r) => ({ ...r, line: sampleLine(r.points) }));
const distToSeg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const roadDist = (x, z) => { let d = 1e9; for (const r of ROADS) for (let i = 0; i < r.line.length - 1; i++) d = Math.min(d, distToSeg(x, z, r.line[i], r.line[i + 1]) - r.width / 2); return d; };

/* ── where the project's buildings are (boxes of every mesh / instance) ── */
const occ = new Set(); const OC = 1.5; const key = (i, j) => i * 100000 + j;
{
  const mul = (A, Bm) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += A[k * 4 + i] * Bm[j * 4 + k]; return o; };
  const compose = (t, q, s) => { const [x, y, z, w] = q; const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z; return [(1 - 2 * (yy + zz)) * s[0], 2 * (xy + wz) * s[0], 2 * (xz - wy) * s[0], 0, 2 * (xy - wz) * s[1], (1 - 2 * (xx + zz)) * s[1], 2 * (yz + wx) * s[1], 0, 2 * (xz + wy) * s[2], 2 * (yz - wx) * s[2], (1 - 2 * (xx + yy)) * s[2], 0, t[0], t[1], t[2], 1]; };
  for (const n of root.listNodes()) {
    const m = n.getMesh(); if (!m) continue; const W = n.getWorldMatrix(); const ins = n.getExtension('EXT_mesh_gpu_instancing'); let mats = [W];
    if (ins) { const T = ins.getAttribute('TRANSLATION'), Rr = ins.getAttribute('ROTATION'), Sc = ins.getAttribute('SCALE'); const c = (T || Rr || Sc).getCount(); mats = []; for (let i = 0; i < c; i++) mats.push(mul(W, compose(T ? T.getElement(i, [0, 0, 0]) : [0, 0, 0], Rr ? Rr.getElement(i, [0, 0, 0, 1]) : [0, 0, 0, 1], Sc ? Sc.getElement(i, [1, 1, 1]) : [1, 1, 1]))); }
    for (const p of m.listPrimitives()) { const pos = p.getAttribute('POSITION'); if (!pos) continue; const lo = pos.getMin([0, 0, 0]), hi = pos.getMax([0, 0, 0]);
      for (const M of mats) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = -1e9;
        for (const cx of [lo[0], hi[0]]) for (const cy of [lo[1], hi[1]]) for (const cz of [lo[2], hi[2]]) { const x = M[0] * cx + M[4] * cy + M[8] * cz + M[12], y = M[1] * cx + M[5] * cy + M[9] * cz + M[13], z = M[2] * cx + M[6] * cy + M[10] * cz + M[14]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y1 = Math.max(y1, y); }
        if ((x1 - x0) * (z1 - z0) > 4000) continue; // a ground slab, not a building
        for (let i = Math.floor(x0 / OC); i <= Math.floor(x1 / OC); i++) for (let j = Math.floor(z0 / OC); j <= Math.floor(z1 / OC); j++) occ.add(key(i, j)); } }
  }
  log(`occupied cells ${occ.size}`);
}
const busy = (x, z, r = 2) => { for (let i = Math.floor((x - r) / OC); i <= Math.floor((x + r) / OC); i++) for (let j = Math.floor((z - r) / OC); j <= Math.floor((z + r) / OC); j++) if (occ.has(key(i, j))) return true; return false; };

/* ── terrain height: level at the project and along roads, gentle hills further away ── */
function height(x, z) {
  const far = smooth(S.flat ?? 40, (S.flat ?? 40) + 140, siteDist(x, z)) * smooth(6, 30, roadDist(x, z));
  return S.ground + far * ((fbm(x / 90, z / 90) - 0.45) * 24 + smooth(160, 340, siteDist(x, z)) * 10);
}

/* ── geometry helper ── */
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, w, col) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, w); if (col) this.c.push(...col); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** axis-aligned box from (x0,y0,z0) to (x1,y1,z1), uv in metres / scale */
  box(x0, y0, z0, x1, y1, z1, s = 1, top = true) {
    const F = [
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], 'xy'], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], 'xy'],
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], 'zy'], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], 'zy'],
    ];
    if (top) F.push([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], 'xz']);
    for (const [a, b, c, d, n, m] of F) { const ids = [a, b, c, d].map((q) => this.v(...q, ...n, (m === 'zy' ? q[2] : q[0]) / s, (m === 'xz' ? q[2] : q[1]) / s)); this.quad(...ids); }
  }
  /** flat rectangle at height y (or following f(x,z)) */
  rect(x0, z0, x1, z1, y, s = 1, seg = 1) {
    const base = this.p.length / 3;
    for (let j = 0; j <= seg; j++) for (let k = 0; k <= 1; k++) { const z = z0 + (z1 - z0) * (j / seg), x = k ? x1 : x0; this.v(x, typeof y === 'function' ? y(x, z) : y, z, 0, 1, 0, x / s, z / s); }
    for (let j = 0; j < seg; j++) { const a = base + j * 2; this.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  cyl(x, y0, z, r0, r1, h, seg = 8, tilt = null) {
    const base = this.p.length / 3; const [tx, tz] = tilt ?? [0, 0];
    for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      this.v(x + c * r0, y0, z + s * r0, c, 0, s, k / seg, 0); this.v(x + tx * h + c * r1, y0 + h, z + tz * h + s * r1, c, 0, s, k / seg, h / 1.5); }
    for (let k = 0; k < seg; k++) { const a = base + k * 2; this.i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  prim(material, { color = false } = {}) {
    const acc = (type, arr, A) => doc.createAccessor().setType(type).setArray(new A(arr)).setBuffer(buffer);
    const pr = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', this.p, Float32Array)).setAttribute('NORMAL', acc('VEC3', this.n, Float32Array)).setAttribute('TEXCOORD_0', acc('VEC2', this.uv, Float32Array)).setIndices(acc('SCALAR', this.i, Uint32Array)).setMaterial(material);
    if (color && this.c.length) pr.setAttribute('COLOR_0', acc('VEC3', this.c, Float32Array));
    return pr;
  }
}
const texCache = new Map();
async function tex(name, opts = {}) {
  const key = name + JSON.stringify(opts); if (texCache.has(key)) return texCache.get(key);
  let img = fs.readFileSync(`tex/${name}.webp`);
  if (opts.under) img = await sharp({ create: { width: 512, height: 512, channels: 4, background: opts.under } }).composite([{ input: await sharp(img).resize(512, 512).toBuffer() }]).flatten({ background: opts.under }).webp({ quality: 85 }).toBuffer();
  const t = doc.createTexture(name).setImage(img).setMimeType('image/webp'); texCache.set(key, t); return t;
}
const mat = async (name, texName, o = {}) => {
  const m = doc.createMaterial(name).setRoughnessFactor(o.rough ?? 0.95).setMetallicFactor(o.metal ?? 0).setBaseColorFactor(o.color ?? [1, 1, 1, 1]);
  if (texName) m.setBaseColorTexture(await tex(texName, o.tex));
  if (o.alphaTest) m.setAlphaMode('MASK').setAlphaCutoff(o.alphaTest).setDoubleSided(true);
  if (o.emissive) m.setEmissiveFactor(o.emissive);
  if (o.double) m.setDoubleSided(true);
  return m;
};
const surround = doc.createNode('Surroundings'); scene.addChild(surround);
const addMesh = (name, prims, parent = surround) => { const me = doc.createMesh(name); for (const p of prims) me.addPrimitive(p); const n = doc.createNode(name).setMesh(me); parent.addChild(n); return n; };

/* ── terrain (lawn under the whole project, meadow and hills further out) ── */
{
  const cx = (B[0] + B[1]) / 2, cz = (B[2] + B[3]) / 2, ext = Math.max(B[1] - B[0], B[3] - B[2]) / 2 + 320;
  const X = [], Z = [];
  for (let x = cx - ext; x <= cx + ext; x += Math.abs(x - cx) < (B[1] - B[0]) / 2 + 40 ? 5 : 14) X.push(x);
  for (let z = cz - ext; z <= cz + ext; z += Math.abs(z - cz) < (B[3] - B[2]) / 2 + 40 ? 5 : 14) Z.push(z);
  const g = new Geo(); const NXp = X.length;
  for (let j = 0; j < Z.length; j++) for (let i = 0; i < X.length; i++) { const x = X[i], z = Z[j]; const n = fbm(x / 23, z / 23), dry = smooth(60, 260, siteDist(x, z)); g.v(x, height(x, z) - (siteDist(x, z) < 1 && S.under ? S.under : 0), z, 0, 1, 0, x / 3, z / 3, [0.84 + n * 0.24 + dry * 0.16, 0.8 + n * 0.16 + dry * 0.02, 0.74 + n * 0.12 - dry * 0.06]); }
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) { const a = j * NXp + i; g.i.push(a, a + NXp, a + NXp + 1, a, a + NXp + 1, a + 1); }
  const n = new Float32Array(g.p.length);
  for (let k = 0; k < g.i.length; k += 3) { const [a, b, c] = [g.i[k], g.i[k + 1], g.i[k + 2]].map((q) => q * 3); const u = [g.p[b] - g.p[a], g.p[b + 1] - g.p[a + 1], g.p[b + 2] - g.p[a + 2]], v = [g.p[c] - g.p[a], g.p[c + 1] - g.p[a + 1], g.p[c + 2] - g.p[a + 2]]; const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) { n[q] += cr[0]; n[q + 1] += cr[1]; n[q + 2] += cr[2]; } }
  for (let k = 0; k < n.length; k += 3) { const Lh = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; const sg = n[k + 1] < 0 ? -1 : 1; g.n[k] = (n[k] / Lh) * sg; g.n[k + 1] = (n[k + 1] / Lh) * sg; g.n[k + 2] = (n[k + 2] / Lh) * sg; }
  addMesh('Site_Terrain', [g.prim(await mat('Site_Grass', 'lawn', { rough: 1 }), { color: true })]);
  log(`terrain ${g.i.length / 3} tris`);
}

/* ── roads: asphalt, kerbs, pavements, centre line, street lights ── */
const inViewL = (x, z) => S.views.some(([, p, t]) => p[1] < 4 && (Math.hypot(x - p[0], z - p[2]) < 14 || distToSeg(x, z, [p[0], p[2]], [p[0] + (t[0] - p[0]) * 0.6, p[2] + (t[2] - p[2]) * 0.6]) < 4));
const lamps = [];
{
  const asphalt = new Geo(), walk = new Geo(), kerb = new Geo(), paint = new Geo();
  const ribbon = (g, line, o0, o1, y, uvs = 4, dash = null) => {
    let acc = 0;
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]]; const dx = b[0] - a[0], dz = b[1] - a[1]; const len = Math.hypot(dx, dz) || 1; const nx = -dz / len, nz = dx / len;
      const prev = i ? line[i - 1] : a, next = line[i + 2] ?? b; const na = (() => { const ddx = b[0] - prev[0], ddz = b[1] - prev[1]; const l = Math.hypot(ddx, ddz) || 1; return [-ddz / l, ddx / l]; })(), nb = (() => { const ddx = next[0] - a[0], ddz = next[1] - a[1]; const l = Math.hypot(ddx, ddz) || 1; return [-ddz / l, ddx / l]; })();
      if (dash && Math.floor(acc / dash[0]) % 2 === 1) { acc += len; continue; }
      const hy = (x, z) => (typeof y === 'function' ? y(x, z) : height(x, z) + y);
      const P = [[a[0] + na[0] * o0, a[1] + na[1] * o0], [a[0] + na[0] * o1, a[1] + na[1] * o1], [b[0] + nb[0] * o1, b[1] + nb[1] * o1], [b[0] + nb[0] * o0, b[1] + nb[1] * o0]];
      const ids = P.map(([x, z], k) => g.v(x, hy(x, z), z, 0, 1, 0, (k === 0 || k === 3 ? o0 : o1) / uvs, (acc + (k >= 2 ? len : 0)) / uvs));
      g.i.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]); acc += len; void nx; void nz;
    }
  };
  for (const r of ROADS) {
    const w = r.width / 2;
    ribbon(asphalt, r.line, -w, w, 0.03, 5);
    ribbon(kerb, r.line, w, w + 0.25, 0.15, 1); ribbon(kerb, r.line, -w - 0.25, -w, 0.15, 1);
    if (r.walk !== false) { ribbon(walk, r.line, w + 0.25, w + 2.25, 0.15, 2.4); ribbon(walk, r.line, -w - 2.25, -w - 0.25, 0.15, 2.4); }
    ribbon(paint, r.line, -0.075, 0.075, 0.036, 1, [3, 6]);
    // lights every ~30 m on one side
    let acc = 0; for (let i = 0; i < r.line.length - 1; i++) { const [a, b] = [r.line[i], r.line[i + 1]]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += len; if (acc > 30) { acc = 0; const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len; const x = a[0] + nx * (w + 0.6), z = a[1] + nz * (w + 0.6); if (!busy(x, z, 1.5) && !inViewL(x, z)) lamps.push([x, height(x, z) + 0.15, z, Math.atan2(nz, -nx)]); } }
  }
  addMesh('Site_Roads', [
    asphalt.prim(await mat('Site_Asphalt', 'asphalt', { rough: 0.92 })),
    walk.prim(await mat('Site_Pavement', 'sidewalk', { rough: 0.85 })),
    kerb.prim(await mat('Site_Kerb', 'sidewalk', { rough: 0.8, color: [0.85, 0.85, 0.85, 1] })),
    paint.prim(await mat('Site_RoadPaint', null, { color: [0.93, 0.93, 0.9, 1], rough: 0.6 })),
  ]);
  if (S.aprons?.length) { const ap = new Geo(); for (const [x0, z0, x1, z1] of S.aprons) ap.rect(x0, z0, x1, z1, (x, z) => height(x, z) + 0.05, 2.2, 4); addMesh('Site_Driveways', [ap.prim(await mat('Site_Pavers', 'pavers', { rough: 0.85 }))]); }
}

async function treeMesh(name, { trunkH, trunkR, crown, crownC, cards, card, leaf, branches = 3, conifer = false }) {
  const bark = new Geo(); bark.cyl(0, 0, 0, trunkR, trunkR * 0.55, trunkH, 7);
  for (let b = 0; b < branches; b++) { const a = (b / branches) * Math.PI * 2 + R(0, 1); bark.cyl(0, trunkH * R(0.55, 0.8), 0, trunkR * 0.45, trunkR * 0.15, crown[1] * 0.8, 5, [Math.cos(a) * 0.55, Math.sin(a) * 0.55]); }
  const lv = new Geo();
  for (let k = 0; k < cards; k++) {
    // a point inside the crown (an ellipsoid, or a cone for conifers)
    let x, y, z; do { x = R(-1, 1); y = R(-1, 1); z = R(-1, 1); } while (x * x + y * y + z * z > 1);
    if (conifer) { const h = (y + 1) / 2; x *= 1 - h * 0.85; z *= 1 - h * 0.85; }
    const cx = x * crown[0], cy = crownC + y * crown[1], cz = z * crown[2];
    const s = card * R(0.75, 1.2); const yaw = R(0, Math.PI), pitch = R(-0.5, 0.5);
    const ux = Math.cos(yaw) * s / 2, uz = Math.sin(yaw) * s / 2, vy = Math.cos(pitch) * s / 2, vx = -Math.sin(pitch) * Math.sin(yaw) * s / 2, vz = Math.sin(pitch) * Math.cos(yaw) * s / 2;
    const nl = Math.hypot(x, y * 0.6 + 0.4, z) || 1; const n = [x / nl, (y * 0.6 + 0.4) / nl, z / nl]; // outward normals: soft, round shading
    const a = lv.v(cx - ux - vx, cy - vy, cz - uz - vz, ...n, 0, 1), b = lv.v(cx + ux - vx, cy - vy, cz + uz - vz, ...n, 1, 1), c = lv.v(cx + ux + vx, cy + vy, cz + uz + vz, ...n, 1, 0), d = lv.v(cx - ux + vx, cy + vy, cz - uz + vz, ...n, 0, 0);
    lv.quad(a, b, c, d);
  }
  const me = doc.createMesh(name);
  if (trunkH > 0) me.addPrimitive(bark.prim(await mat(name + '_Bark', 'bark', { rough: 1 })));
  me.addPrimitive(lv.prim(await mat(name + '_Leaves', leaf, { rough: 0.9, alphaTest: 0.45 })));
  return me;
}
const TREES = {
  oak: await treeMesh('Tree_Broadleaf', { trunkH: 3.2, trunkR: 0.22, crown: [3.2, 2.6, 3.2], crownC: 5.4, cards: 70, card: 2.6, leaf: 'leaves' }),
  lime: await treeMesh('Tree_Round', { trunkH: 2.6, trunkR: 0.16, crown: [2.3, 2.3, 2.3], crownC: 4.4, cards: 50, card: 2.2, leaf: 'leaves2' }),
  cypress: await treeMesh('Tree_Cypress', { trunkH: 0.8, trunkR: 0.14, crown: [1.1, 4.2, 1.1], crownC: 4.6, cards: 54, card: 1.7, leaf: 'needles', branches: 0, conifer: true }),
  shrub: await treeMesh('Shrub', { trunkH: 0, trunkR: 0.1, crown: [1.1, 0.7, 1.1], crownC: 0.65, cards: 22, card: 1.2, leaf: 'leaves2', branches: 0 }),
};
const inst = doc.createExtension(EXTMeshGPUInstancing).setRequired(false);

const place = new Map(Object.keys(TREES).map((k) => [k, []]));
// keep the view clear in front of eye-level cameras
const eyeCams = S.views.filter((v) => v[1][1] < 4).map((v) => [[v[1][0], v[1][2]], [v[1][0] + (v[2][0] - v[1][0]) * 0.7, v[1][2] + (v[2][2] - v[1][2]) * 0.7]]);
const inView = (x, z) => eyeCams.some(([a, b]) => distToSeg(x, z, a, b) < 6 || Math.hypot(x - a[0], z - a[1]) < 12);
const free = (x, z, r = 3) => !inView(x, z) && !busy(x, z, r) && roadDist(x, z) > 2.6 + (r > 3 ? 2 : 0) && !(S.keepClear ?? []).some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
const add = (k, x, z, s = R(0.85, 1.2)) => place.get(k).push([x, height(x, z), z, R(0, Math.PI * 2), s]);
// street trees: both sides of every road, every ~14 m
for (const r of ROADS) { let acc = 7; for (let i = 0; i < r.line.length - 1; i++) { const [a, b] = [r.line[i], r.line[i + 1]]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += len; if (acc < 14) continue; acc = 0; const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len; for (const sd of [1, -1]) { const o = r.width / 2 + (r.walk === false ? 1.6 : 3.6); const x = a[0] + nx * o * sd, z = a[1] + nz * o * sd; if (!inView(x, z) && !busy(x, z, 2.5) && roadDist(x, z) > 1.2) add('lime', x, z, R(0.85, 1.05)); } } }
// inside the project: some trees in the open spaces (never on a building)
for (let i = 0; i < (S.innerTrees ?? 0); i++) { const x = R(B[0], B[1]), z = R(B[2], B[3]); if (free(x, z, 4)) add(rnd() < 0.5 ? 'oak' : 'lime', x, z, R(0.8, 1.1)); }
// a belt around the project and countryside further out
for (let i = 0; i < (S.beltTrees ?? 160); i++) { const a = R(0, Math.PI * 2); const cx = (B[0] + B[1]) / 2, cz = (B[2] + B[3]) / 2; const rx = (B[1] - B[0]) / 2 + R(6, 30), rz = (B[3] - B[2]) / 2 + R(6, 30); const x = cx + Math.cos(a) * rx, z = cz + Math.sin(a) * rz; if (free(x, z, 4)) add(rnd() < 0.25 ? 'cypress' : rnd() < 0.6 ? 'oak' : 'lime', x, z); }
for (let i = 0; i < (S.farTrees ?? 450); i++) { const a = R(0, Math.PI * 2), d = R(40, 300); const cx = (B[0] + B[1]) / 2, cz = (B[2] + B[3]) / 2; const x = cx + Math.cos(a) * ((B[1] - B[0]) / 2 + d), z = cz + Math.sin(a) * ((B[3] - B[2]) / 2 + d); if (free(x, z, 5) && siteDist(x, z) > 25 && fbm(x / 60, z / 60) > 0.42) add(rnd() < 0.25 ? 'cypress' : rnd() < 0.6 ? 'oak' : 'lime', x, z, R(0.8, 1.35)); }
for (const [x, z] of S.shrubs ?? []) add('shrub', x, z);
for (const [k, list] of place) {
  if (!list.length) continue;
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(new Float32Array(arr)).setBuffer(buffer);
  const T = [], Rq = [], Sc = [];
  for (const [x, y, z, r, s] of list) { T.push(x, y - 0.05, z); Rq.push(0, Math.sin(r / 2), 0, Math.cos(r / 2)); Sc.push(s, s * R(0.9, 1.1), s); }
  surround.addChild(doc.createNode(`Site_${k}`).setMesh(TREES[k]).setExtension('EXT_mesh_gpu_instancing', inst.createInstancedMesh().setAttribute('TRANSLATION', acc('VEC3', T)).setAttribute('ROTATION', acc('VEC4', Rq)).setAttribute('SCALE', acc('VEC3', Sc))));
}
log('trees ' + [...place].map(([k, l]) => `${k}:${l.length}`).join(' '));

/* ── street lights ── */
if (lamps.length) {
  const pole = new Geo(); pole.cyl(0, 0, 0, 0.09, 0.06, 7, 8); pole.box(-1.4, 6.9, -0.05, 0.05, 7.0, 0.05, 1);
  const head = new Geo(); head.box(-1.75, 6.78, -0.2, -1.05, 6.92, 0.2, 1);
  const me = doc.createMesh('StreetLight'); me.addPrimitive(pole.prim(await mat('Site_PoleMetal', null, { color: [0.2, 0.21, 0.22, 1], rough: 0.5, metal: 0.6 }))); me.addPrimitive(head.prim(await mat('Site_StreetLampGlass', null, { color: [1, 0.96, 0.85, 1], rough: 0.2, emissive: [0.15, 0.12, 0.08] })));
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(new Float32Array(arr)).setBuffer(buffer);
  const T = [], Rq = [], Sc = []; for (const [x, y, z, r] of lamps) { T.push(x, y, z); Rq.push(0, Math.sin(r / 2), 0, Math.cos(r / 2)); Sc.push(1, 1, 1); }
  surround.addChild(doc.createNode('Site_StreetLights').setMesh(me).setExtension('EXT_mesh_gpu_instancing', inst.createInstancedMesh().setAttribute('TRANSLATION', acc('VEC3', T)).setAttribute('ROTATION', acc('VEC4', Rq)).setAttribute('SCALE', acc('VEC3', Sc))));
}

/* ── neighbouring houses ── */
const houses = S.houses ?? [];
{
  const wallM = await mat('Site_HouseWall', 'render', { rough: 0.9 }), roofM = await mat('Site_HouseRoof', 'roof', { rough: 0.8 }), winM = await mat('Site_HouseGlass', null, { color: [0.16, 0.2, 0.24, 1], rough: 0.15, metal: 0.2 });
  for (const [hx, hz, rot] of houses) {
    const w = R(15, 22), d = R(11, 15), h = R(6, 7.2), gy = height(hx, hz);
    const body = new Geo(); body.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, 3, false);
    const roof = new Geo(); const o = 0.6, rh = 2.6; const e = [[-w / 2 - o, h, -d / 2 - o], [w / 2 + o, h, -d / 2 - o], [w / 2 + o, h, d / 2 + o], [-w / 2 - o, h, d / 2 + o]]; const r1 = [-w / 2 + d / 2, h + rh, 0], r2 = [w / 2 - d / 2, h + rh, 0];
    const tri = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const L = Math.hypot(...n); const ids = [a, b, c].map((q) => roof.v(...q, n[0] / L, n[1] / L, n[2] / L, (q[0] + q[2]) / 3, q[1] / 1.5)); roof.i.push(...ids); };
    tri(e[0], r1, r2); tri(e[0], r2, e[1]); tri(e[2], r2, r1); tri(e[2], r1, e[3]); tri(e[3], r1, e[0]); tri(e[1], r2, e[2]);
    const win = new Geo();
    for (const fl of [1.1, 4.2]) for (let x = -w / 2 + 1.8; x < w / 2 - 1.5; x += 3.2) { win.box(x, fl, d / 2, x + 1.6, fl + 1.6, d / 2 + 0.05, 1); win.box(x, fl, -d / 2 - 0.05, x + 1.6, fl + 1.6, -d / 2, 1); }
    const n = addMesh('Site_NeighbourHouse', [body.prim(wallM), roof.prim(roofM), win.prim(winM)]);
    n.setTranslation([hx, gy - 0.1, hz]).setRotation([0, Math.sin(rot / 2), 0, Math.cos(rot / 2)]);
  }
}


/* ── camera angles ── */
const VIEWS = S.views;
const camsRoot = doc.createNode('Cameras'); scene.addChild(camsRoot);
for (const [label, p, t, fov] of VIEWS) {
  // glTF cameras look down their local -Z: build the rotation from a look-at basis
  const f = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; const fl = Math.hypot(...f); const zx = -f[0] / fl, zy = -f[1] / fl, zz = -f[2] / fl;
  let xx = 1 * zz - 0 * zy, xy = 0, xz = 0 * zy - 1 * zx; // up × z
  { const up = [0, 1, 0]; xx = up[1] * zz - up[2] * zy; xy = up[2] * zx - up[0] * zz; xz = up[0] * zy - up[1] * zx; const l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l; if (l < 1e-6) { xx = 1; xy = 0; xz = 0; } }
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const m = [[xx, yx, zx], [xy, yy, zy], [xz, yz, zz]]; const tr = m[0][0] + m[1][1] + m[2][2]; let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]; }
  else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; q = [s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s, (m[2][1] - m[1][2]) / s]; }
  else if (m[1][1] > m[2][2]) { const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; q = [(m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s, (m[0][2] - m[2][0]) / s]; }
  else { const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; q = [(m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4, (m[1][0] - m[0][1]) / s]; }
  const cam = doc.createCamera(label).setType('perspective').setYFov((fov * Math.PI) / 180).setZNear(0.1).setZFar(3000).setAspectRatio(16 / 9);
  camsRoot.addChild(doc.createNode(`Cam_${label}`).setCamera(cam).setTranslation(p).setRotation(q).setExtras({ label, target: t }));
}
scene.setExtras({ ...(scene.getExtras() || {}), surroundings: 'Onyx Renders site context v1 (' + SITE + ')', defaultView: VIEWS[0][0] });

await doc.transform(dedup(), prune({ keepLeaves: true }));
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, doc);
log(`written ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
