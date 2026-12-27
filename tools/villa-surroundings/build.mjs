// Onyx Villa — real-world setting for the client's GLB.
// Adds around the untouched villa: terrain (lawn falling to the lower garden level), a street with kerbs, pavements,
// markings and street lights, a driveway with gate pillars, a front wall, hedges, ~600 trees, neighbouring houses,
// and named camera angles (glTF cameras). The white site pad gets lawn where it is open and stone where its sides show.
//   node build.mjs <villa.glb> <out.glb>
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshGPUInstancing } from '@gltf-transform/extensions';
import { meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const [inp, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
const root = doc.getRoot();
const scene = root.listScenes()[0];
const buffer = root.listBuffers()[0];
const T0 = Date.now(); const log = (s) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);

/* ── site facts (measured from the model) ── */
const PAD = { x0: -13.9, x1: 47.2, z0: -64.8, z1: 1.0 };
const LOW_X = 29.4; // east strip of the pad is the lower garden level (y = -4)
const ROAD_X = -27, ROAD_W = 7.5, WALK = 2.2;
const DRIVE_Z = -26.9, DRIVE_W = 5.2;
let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const R = (a, b) => a + rnd() * (b - a);

/* ── terrain height ── */
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z); const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }; const tx = x - xi, tz = z - zi; const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz); return (h(xi, zi) * (1 - sx) + h(xi + 1, zi) * sx) * (1 - sz) + (h(xi, zi + 1) * (1 - sx) + h(xi + 1, zi + 1) * sx) * sz; }
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.15;
const padDist = (x, z) => Math.hypot(Math.max(PAD.x0 - x, 0, x - PAD.x1), Math.max(PAD.z0 - z, 0, z - PAD.z1));
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function height(x, z) {
  // near the plot: upper level (0) on the street side, falling to the lower garden level (-4) on the east
  let y = x < 24 ? 0 : x < LOW_X ? -4 * smooth(24, LOW_X, x) : -4;
  // the street stays level
  const nearRoad = Math.abs(x - ROAD_X) < ROAD_W / 2 + WALK + 4;
  // gentle hills further away (never near the plot or the road)
  const far = smooth(45, 180, padDist(x, z)) * (nearRoad ? 0 : 1);
  y += far * ((fbm(x / 90, z / 90) - 0.45) * 26 + smooth(150, 320, padDist(x, z)) * 10);
  // west of the street the ground is level with it
  if (x < -14) y = Math.min(y, 0) * smooth(-40, -60, x) + (x < -40 ? far * ((fbm(x / 90, z / 90) - 0.45) * 20) : 0);
  return y;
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

/* ── 1. the white site pad: lawn where open, stone where its sides show ── */
{
  // palette colour of a primitive at a uv
  const pal = new Map();
  async function palette(m) {
    if (pal.has(m)) return pal.get(m);
    const t = m.getBaseColorTexture(); let v = null;
    if (t) { const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }); v = { data, w: info.width, h: info.height, f: m.getBaseColorFactor() }; }
    pal.set(m, v); return v;
  }
  const white = (pv, u, w) => { if (!pv) return false; const x = Math.min(pv.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * pv.w))), y = Math.min(pv.h - 1, Math.max(0, Math.floor((w - Math.floor(w)) * pv.h))); const k = (y * pv.w + x) * 3; return pv.data[k] * pv.f[0] > 215 && pv.data[k + 1] * pv.f[1] > 215 && pv.data[k + 2] * pv.f[2] > 215; };
  const C = 0.25, NX = Math.ceil((PAD.x1 - PAD.x0) / C), NZ = Math.ceil((PAD.z1 - PAD.z0) / C);
  const topY = new Float32Array(NX * NZ).fill(-99), topWhite = new Uint8Array(NX * NZ), covered = new Uint8Array(NX * NZ);
  const stone = new Geo(); let moved = 0;
  const t = [0, 0, 0], tu = [0, 0];
  for (const node of root.listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue; const W = node.getWorldMatrix();
    const tr = (q) => [W[0] * q[0] + W[4] * q[1] + W[8] * q[2] + W[12], W[1] * q[0] + W[5] * q[1] + W[9] * q[2] + W[13], W[2] * q[0] + W[6] * q[1] + W[10] * q[2] + W[14]];
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices(); if (!pos || !idx) continue;
      const m = prim.getMaterial(); const mname = m?.getName() ?? '';
      const plant = /leaf|branch|palm|stem|trunk|areca|licuala|plant|tree|grass/i.test(mname);
      const pv = m ? await palette(m) : null;
      const keep = []; const arr = idx.getArray();
      for (let i = 0; i < arr.length; i += 3) {
        const V = [0, 1, 2].map((k) => { pos.getElement(arr[i + k], t); return tr(t); });
        const a = [V[1][0] - V[0][0], V[1][1] - V[0][1], V[1][2] - V[0][2]], b = [V[2][0] - V[0][0], V[2][1] - V[0][1], V[2][2] - V[0][2]];
        const cr = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const L = Math.hypot(...cr) || 1; const ny = cr[1] / L;
        const cy = (V[0][1] + V[1][1] + V[2][1]) / 3; const maxY = Math.max(V[0][1], V[1][1], V[2][1]), minY = Math.min(V[0][1], V[1][1], V[2][1]);
        let isWhite = false;
        if (uv && pv) { const us = [0, 1, 2].map((k) => { uv.getElement(arr[i + k], tu); return [tu[0], tu[1]]; }); isWhite = white(pv, (us[0][0] + us[1][0] + us[2][0]) / 3, (us[0][1] + us[1][1] + us[2][1]) / 3); }
        // vertical white faces below ground level → stone retaining wall / plinth side
        if (isWhite && Math.abs(ny) < 0.2 && maxY <= 0.05 && L / 2 > 0.01) {
          const nx = cr[0] / L, nz = cr[2] / L; const horiz = Math.abs(nx) > Math.abs(nz);
          const ids = V.map((q) => stone.v(q[0], q[1], q[2], nx, ny, nz, (horiz ? q[2] : q[0]) / 3, q[1] / 3)); stone.i.push(...ids); moved++; continue;
        }
        keep.push(arr[i], arr[i + 1], arr[i + 2]);
        // rasterise: what is the top surface at each ground cell, and is something built above it?
        const xs = V.map((q) => q[0]), zs = V.map((q) => q[2]);
        const ia = Math.max(0, Math.floor((Math.min(...xs) - PAD.x0) / C)), ib = Math.min(NX - 1, Math.floor((Math.max(...xs) - PAD.x0) / C));
        const ja = Math.max(0, Math.floor((Math.min(...zs) - PAD.z0) / C)), jb = Math.min(NZ - 1, Math.floor((Math.max(...zs) - PAD.z0) / C));
        if (ia > ib || ja > jb) continue;
        const up = ny > 0.7 && cy < 0.6 && cy > -4.7; const roof = minY > 2.6 && !plant;
        if (!up && !roof) continue;
        const d = (V[1][2] - V[2][2]) * (V[0][0] - V[2][0]) + (V[2][0] - V[1][0]) * (V[0][2] - V[2][2]); if (Math.abs(d) < 1e-9) continue;
        for (let ix = ia; ix <= ib; ix++) for (let jz = ja; jz <= jb; jz++) {
          const px = PAD.x0 + (ix + 0.5) * C, pz = PAD.z0 + (jz + 0.5) * C;
          const l1 = ((V[1][2] - V[2][2]) * (px - V[2][0]) + (V[2][0] - V[1][0]) * (pz - V[2][2])) / d, l2 = ((V[2][2] - V[0][2]) * (px - V[2][0]) + (V[0][0] - V[2][0]) * (pz - V[2][2])) / d, l3 = 1 - l1 - l2;
          if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
          const k = jz * NX + ix;
          if (roof) { covered[k] = 1; continue; }
          const y = l1 * V[0][1] + l2 * V[1][1] + l3 * V[2][1];
          if (y > topY[k] + 0.004) { topY[k] = y; topWhite[k] = isWhite ? 1 : 0; }
        }
      }
      if (keep.length !== arr.length) prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(buffer));
    }
  }
  // lawn overlay: runs of open white cells on the upper (0) and lower (-4) levels
  const lawnGeo = new Geo(); let cells = 0;
  for (let jz = 0; jz < NZ; jz++) {
    let ix = 0;
    while (ix < NX) {
      const k = jz * NX + ix; const ok = (k2) => topWhite[k2] && !covered[k2] && (Math.abs(topY[k2]) < 0.06 || Math.abs(topY[k2] + 4) < 0.06);
      if (!ok(k)) { ix++; continue; }
      const y = topY[k]; let e = ix; while (e + 1 < NX && ok(jz * NX + e + 1) && Math.abs(topY[jz * NX + e + 1] - y) < 0.02) e++;
      const x0 = PAD.x0 + ix * C, x1 = PAD.x0 + (e + 1) * C, z0 = PAD.z0 + jz * C, z1 = z0 + C;
      const a = lawnGeo.v(x0, y + 0.012, z0, 0, 1, 0, x0 / 2.5, z0 / 2.5), b = lawnGeo.v(x1, y + 0.012, z0, 0, 1, 0, x1 / 2.5, z0 / 2.5), c = lawnGeo.v(x1, y + 0.012, z1, 0, 1, 0, x1 / 2.5, z1 / 2.5), dd = lawnGeo.v(x0, y + 0.012, z1, 0, 1, 0, x0 / 2.5, z1 / 2.5);
      lawnGeo.i.push(a, dd, c, a, c, b); cells += e - ix + 1; ix = e + 1;
    }
  }
  log(`pad: ${moved} side faces → stone, ${(cells * C * C).toFixed(0)} m² open pad → lawn`);
  const lawnM = await mat('Site_Lawn', 'lawn', { rough: 1 });
  addMesh('Site_PadLawn', [lawnGeo.prim(lawnM)]);
  if (stone.i.length) addMesh('Site_PadStone', [stone.prim(await mat('Site_StoneWall', 'stone', { rough: 0.9 }))]);
}

/* ── 2. terrain around the plot (with a hole for the pad) ── */
{
  const xs = new Set([PAD.x0, PAD.x1, LOW_X]), zs = new Set([PAD.z0, PAD.z1]);
  for (let x = -340; x <= 360; x += x > -60 && x < 100 ? 4 : 12) xs.add(Math.round(x * 100) / 100);
  for (let z = -380; z <= 320; z += z > -110 && z < 50 ? 4 : 12) zs.add(Math.round(z * 100) / 100);
  const X = [...xs].sort((a, b) => a - b), Z = [...zs].sort((a, b) => a - b);
  const g = new Geo(); const id = new Map();
  const vid = (i, j) => { const k = i * 100000 + j; if (id.has(k)) return id.get(k); const x = X[i], z = Z[j]; const y = height(x, z) - (x > PAD.x0 - 0.01 && x < PAD.x1 + 0.01 && z > PAD.z0 - 0.01 && z < PAD.z1 + 0.01 ? 0.02 : 0);
    const n = fbm(x / 23, z / 23), dry = smooth(60, 240, padDist(x, z)); const col = [0.84 + n * 0.24 + dry * 0.16, 0.8 + n * 0.16 + dry * 0.02, 0.74 + n * 0.12 - dry * 0.06];
    const v = g.v(x, y, z, 0, 1, 0, x / 3, z / 3, col); id.set(k, v); return v; };
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
    const cx = (X[i] + X[i + 1]) / 2, cz = (Z[j] + Z[j + 1]) / 2;
    if (cx > PAD.x0 && cx < PAD.x1 && cz > PAD.z0 && cz < PAD.z1) continue;
    const a = vid(i, j), b = vid(i + 1, j), c = vid(i + 1, j + 1), d = vid(i, j + 1); g.i.push(a, d, c, a, c, b);
  }
  // normals from the surface
  const n = new Float32Array(g.p.length);
  for (let k = 0; k < g.i.length; k += 3) { const [a, b, c] = [g.i[k], g.i[k + 1], g.i[k + 2]].map((q) => q * 3); const u = [g.p[b] - g.p[a], g.p[b + 1] - g.p[a + 1], g.p[b + 2] - g.p[a + 2]], v = [g.p[c] - g.p[a], g.p[c + 1] - g.p[a + 1], g.p[c + 2] - g.p[a + 2]]; const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) { n[q] += cr[0]; n[q + 1] += cr[1]; n[q + 2] += cr[2]; } }
  for (let k = 0; k < n.length; k += 3) { const L = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; const s = n[k + 1] < 0 ? -1 : 1; g.n[k] = (n[k] / L) * s; g.n[k + 1] = (n[k + 1] / L) * s; g.n[k + 2] = (n[k + 2] / L) * s; }
  addMesh('Site_Terrain', [g.prim(await mat('Site_Grass', 'lawn', { rough: 1 }), { color: true })]);
  log(`terrain ${g.i.length / 3} tris`);
}

/* ── 3. street, pavements, kerbs, markings, driveway, gate, front wall ── */
const ZS = -330, ZE = 300;
{
  const L = ROAD_X - ROAD_W / 2, Rr = ROAD_X + ROAD_W / 2;
  const asphalt = new Geo(); asphalt.rect(L, ZS, Rr, ZE, 0.03, 5, 40);
  const walks = new Geo(); walks.rect(Rr + 0.25, ZS, Rr + 0.25 + WALK, ZE, 0.15, 2.4, 40); walks.rect(L - 0.25 - WALK, ZS, L - 0.25, ZE, 0.15, 2.4, 40);
  const kerbs = new Geo(); kerbs.box(L - 0.25, 0, ZS, L, 0.15, ZE, 2); kerbs.box(Rr, 0, ZS, Rr + 0.25, 0.15, ZE, 2);
  const marks = new Geo();
  for (let z = ZS; z < ZE; z += 9) marks.rect(ROAD_X - 0.075, z, ROAD_X + 0.075, z + 3, 0.036, 1);
  marks.rect(L + 0.25, ZS, L + 0.37, ZE, 0.036, 1, 20); marks.rect(Rr - 0.37, ZS, Rr - 0.25, ZE, 0.036, 1, 20);
  // driveway: from the pavement over the verge and into the plot, up to the house
  const drive = new Geo(); drive.rect(Rr + 0.25 + WALK, DRIVE_Z - DRIVE_W / 2, PAD.x0, DRIVE_Z + DRIVE_W / 2, 0.06, 2.2); drive.rect(PAD.x0, DRIVE_Z - DRIVE_W / 2, 0.6, DRIVE_Z + DRIVE_W / 2, 0.05, 2.2);
  drive.rect(Rr + 0.25, DRIVE_Z - DRIVE_W / 2, Rr + 0.25 + WALK, DRIVE_Z + DRIVE_W / 2, 0.16, 2.2); // across the pavement
  const stoneM = await mat('Site_Stone', 'stone', { rough: 0.9 });
  const wall = new Geo();
  const g1 = DRIVE_Z - DRIVE_W / 2 - 0.7, g2 = DRIVE_Z + DRIVE_W / 2 + 0.7;
  wall.box(PAD.x0 - 0.45, 0, PAD.z0, PAD.x0 - 0.05, 0.85, g1, 1.6); wall.box(PAD.x0 - 0.45, 0, g2, PAD.x0 - 0.05, 0.85, PAD.z1, 1.6);
  for (const z of [g1, g2]) { wall.box(PAD.x0 - 0.65, 0, z - 0.35, PAD.x0 + 0.15, 2.1, z + 0.35, 1.2); wall.box(PAD.x0 - 0.75, 2.1, z - 0.45, PAD.x0 + 0.25, 2.22, z + 0.45, 1.2); }
  const capM = await mat('Site_Coping', null, { color: [0.86, 0.84, 0.8, 1], rough: 0.7 });
  const cap = new Geo(); cap.box(PAD.x0 - 0.5, 0.85, PAD.z0, PAD.x0, 0.93, g1, 1); cap.box(PAD.x0 - 0.5, 0.85, g2, PAD.x0, 0.93, PAD.z1, 1);
  const glass = new Geo(); for (const z of [g1, g2]) glass.box(PAD.x0 - 0.4, 2.22, z - 0.18, PAD.x0 - 0.1, 2.6, z + 0.18, 1);
  addMesh('Site_Street', [
    asphalt.prim(await mat('Site_Asphalt', 'asphalt', { rough: 0.92 })),
    walks.prim(await mat('Site_Pavement', 'sidewalk', { rough: 0.85 })),
    kerbs.prim(await mat('Site_Kerb', 'sidewalk', { rough: 0.8, color: [0.85, 0.85, 0.85, 1] })),
    marks.prim(await mat('Site_RoadPaint', null, { color: [0.93, 0.93, 0.9, 1], rough: 0.6 })),
  ]);
  addMesh('Site_Driveway', [drive.prim(await mat('Site_Pavers', 'pavers', { rough: 0.85 }))]);
  addMesh('Site_FrontWall', [wall.prim(stoneM), cap.prim(capM), glass.prim(await mat('Site_LampGlass', null, { color: [1, 0.97, 0.88, 1], rough: 0.2, emissive: [0.25, 0.2, 0.12] }))]);
}

/* ── 4. trees, shrubs, hedges (instanced) ── */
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
const free = (x, z, pad = 2) => padDist(x, z) > pad && Math.abs(x - ROAD_X) > ROAD_W / 2 + WALK + 0.9;
const houses = [[-52, -95, 0.1], [-54, -38, 0.0], [-50, 22, -0.08], [-56, 82, 0.05], [18, -118, 1.57], [24, 48, -1.5], [86, -20, 1.6]];
const nearHouse = (x, z) => houses.some(([hx, hz]) => Math.hypot(x - hx, z - hz) < 20);
const add = (k, x, z, s = R(0.85, 1.2)) => place.get(k).push([x, height(x, z), z, R(0, Math.PI * 2), s]);
// street trees on both verges
for (let z = ZS + 10; z < ZE - 10; z += 13) {
  if (Math.abs(z - DRIVE_Z) > 7 && (z < -24 || z > 2)) add('lime', ROAD_X + ROAD_W / 2 + WALK + 1.6, z + R(-1, 1), R(0.9, 1.1));
  add('lime', ROAD_X - ROAD_W / 2 - WALK - 1.6, z + R(-1, 1), R(0.9, 1.1));
}
// tree belts beside the plot (privacy) and behind it
for (let i = 0; i < 64; i++) { const side = rnd() < 0.68; const x = side ? R(PAD.x0 - 4, PAD.x1 + 8) : R(PAD.x0 + 18, PAD.x1 + 8); const z = side ? R(PAD.z0 - 16, PAD.z0 - 3) : R(PAD.z1 + 5, PAD.z1 + 18); if (free(x, z, 2.5)) add(rnd() < 0.3 ? 'cypress' : rnd() < 0.6 ? 'oak' : 'lime', x, z); }
for (let i = 0; i < 40; i++) { const x = R(PAD.x1 + 5, PAD.x1 + 40), z = R(PAD.z0 - 10, PAD.z1 + 10); if (free(x, z, 4)) add(rnd() < 0.5 ? 'oak' : 'lime', x, z); }
// shrubs along the outside of the plot
for (let z = PAD.z0 + 1; z < PAD.z1; z += 2.4) { if (Math.abs(z - DRIVE_Z) > DRIVE_W / 2 + 1.5) add('shrub', PAD.x0 - 1.4, z, R(0.8, 1.1)); }
for (let x = PAD.x0; x < PAD.x1; x += 2.6) { add('shrub', x, PAD.z0 - 1.5, R(0.9, 1.3)); add('shrub', x, PAD.z1 + 1.5, R(0.9, 1.3)); }
// countryside
for (let i = 0; i < 520; i++) { const a = R(0, Math.PI * 2), d = R(55, 300); const x = 16 + Math.cos(a) * d, z = -32 + Math.sin(a) * d; if (free(x, z, 30) && !nearHouse(x, z) && fbm(x / 60, z / 60) > 0.38) add(rnd() < 0.25 ? 'cypress' : rnd() < 0.6 ? 'oak' : 'lime', x, z, R(0.8, 1.35)); }
for (const [k, list] of place) {
  if (!list.length) continue;
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(new Float32Array(arr)).setBuffer(buffer);
  const T = [], Rq = [], S = [];
  for (const [x, y, z, r, s] of list) { T.push(x, y - 0.05, z); Rq.push(0, Math.sin(r / 2), 0, Math.cos(r / 2)); S.push(s, s * R(0.9, 1.1), s); }
  const node = doc.createNode(`Site_${k}`).setMesh(TREES[k]).setExtension('EXT_mesh_gpu_instancing', inst.createInstancedMesh().setAttribute('TRANSLATION', acc('VEC3', T)).setAttribute('ROTATION', acc('VEC4', Rq)).setAttribute('SCALE', acc('VEC3', S)));
  surround.addChild(node);
}
log('trees ' + [...place].map(([k, l]) => `${k}:${l.length}`).join(' '));

/* ── 5. street lights (instanced) ── */
{
  const pole = new Geo(); pole.cyl(0, 0, 0, 0.09, 0.06, 7, 8); pole.box(-1.4, 6.9, -0.05, 0.05, 7.0, 0.05, 1);
  const head = new Geo(); head.box(-1.75, 6.78, -0.2, -1.05, 6.92, 0.2, 1);
  const me = doc.createMesh('StreetLight'); me.addPrimitive(pole.prim(await mat('Site_PoleMetal', null, { color: [0.2, 0.21, 0.22, 1], rough: 0.5, metal: 0.6 }))); me.addPrimitive(head.prim(await mat('Site_StreetLampGlass', null, { color: [1, 0.96, 0.85, 1], rough: 0.2, emissive: [0.15, 0.12, 0.08] })));
  const T = [], Rq = [], S = [];
  for (let z = ZS + 20; z < ZE; z += 28) { if (Math.abs(z - DRIVE_Z) < 5) continue; T.push(ROAD_X + ROAD_W / 2 + 0.6, 0.15, z); Rq.push(0, 0, 0, 1); S.push(1, 1, 1); }
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(new Float32Array(arr)).setBuffer(buffer);
  surround.addChild(doc.createNode('Site_StreetLights').setMesh(me).setExtension('EXT_mesh_gpu_instancing', inst.createInstancedMesh().setAttribute('TRANSLATION', acc('VEC3', T)).setAttribute('ROTATION', acc('VEC4', Rq)).setAttribute('SCALE', acc('VEC3', S))));
}

/* ── 6. neighbouring houses (simple, so the villa stays the star) ── */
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

/* ── 7. camera angles ── */
const VIEWS = [
  ['Aerial', [-46, 40, 34], [16, -1, -30], 40],
  ['Street view', [-31.8, 1.7, -6], [0, 1.6, -27], 55],
  ['Entrance', [-11.5, 1.7, -21.5], [2, 1.6, -27], 60],
  ['Garden & pool', [66, 16, -12], [20, -2, -30], 45],
  ["Bird's eye", [16.6, 125, -31.4], [16.6, 0, -31.9], 40],
  ['From the back', [62, 22, -104], [18, 0, -32], 42],
];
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
scene.setExtras({ ...(scene.getExtras() || {}), surroundings: 'Onyx Renders site context v1', defaultView: 'Aerial' });

await doc.transform(dedup(), prune({ keepLeaves: true }));
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, doc);
log(`written ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
