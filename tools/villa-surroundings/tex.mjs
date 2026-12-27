// Procedural, tileable textures for the villa surroundings (no outside assets needed).
import sharp from 'sharp';
import fs from 'node:fs';
const N = 1024;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// periodic value noise
function noise(size, cells, s = 1) {
  seed = s * 9973 + 1; const g = Array.from({ length: cells * cells }, rnd);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = (x / size) * cells, fy = (y / size) * cells; const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0; const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const at = (a, b) => g[((b % cells) * cells) + (a % cells)];
    const v = (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
    out[y * size + x] = v;
  }
  return out;
}
const fbm = (size, base, oct, s) => { const o = new Float32Array(size * size); let a = 1, tot = 0; for (let i = 0; i < oct; i++) { const n = noise(size, base << i, s + i); for (let k = 0; k < o.length; k++) o[k] += n[k] * a; tot += a; a *= 0.5; } for (let k = 0; k < o.length; k++) o[k] /= tot; return o; };
const save = async (name, rgb, size = N, q = 82) => { if (process.env.SKIP && fs.existsSync(`tex/${name}.webp`)) return; await sharp(Buffer.from(rgb), { raw: { width: size, height: size, channels: rgb.length / (size * size) } }).webp({ quality: q, alphaQuality: 90 }).toFile(`tex/${name}.webp`); console.log(name); };
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v) => Math.max(0, Math.min(255, v));

if (!process.env.SKIP) {
// lawn: blades = high-frequency noise, patches = low frequency
{ const lo = fbm(N, 4, 4, 1), hi = fbm(N, 64, 3, 5), blade = noise(N, 256, 9); const px = new Uint8Array(N * N * 3);
  for (let i = 0; i < N * N; i++) { const t = lo[i] * 0.6 + hi[i] * 0.4; const b = blade[i];
    px[i*3] = clamp(mix(78, 116, t) + (b - .5) * 34); px[i*3+1] = clamp(mix(100, 134, t) + (b - .5) * 38); px[i*3+2] = clamp(mix(54, 72, t) + (b - .5) * 18); }
  await save('lawn', px); }
// rough meadow (far terrain)
{ const lo = fbm(N, 3, 5, 21), hi = fbm(N, 48, 3, 25); const px = new Uint8Array(N * N * 3);
  for (let i = 0; i < N * N; i++) { const t = lo[i], h = hi[i]; px[i*3] = clamp(mix(70, 128, t) + (h-.5)*40); px[i*3+1] = clamp(mix(96, 132, t) + (h-.5)*36); px[i*3+2] = clamp(mix(46, 70, t) + (h-.5)*20); }
  await save('meadow', px); }
// asphalt: grey with aggregate speckles
{ const lo = fbm(N, 6, 4, 31), sp = noise(N, 512, 33), sp2 = noise(N, 300, 34); const px = new Uint8Array(N * N * 3);
  for (let i = 0; i < N * N; i++) { let v = mix(52, 72, lo[i]) + (sp[i] - .5) * 40 + (sp2[i] > .93 ? 30 : 0); px[i*3] = clamp(v); px[i*3+1] = clamp(v + 1); px[i*3+2] = clamp(v + 4); }
  await save('asphalt', px); }
// pavers (driveway): 4x8 running-bond bricks, warm grey
{ const lo = fbm(N, 8, 3, 41), sp = noise(N, 400, 43); const px = new Uint8Array(N * N * 3); const rows = 8, cols = 4; seed = 77; const tint = Array.from({ length: 64 }, () => rnd());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; const r = Math.floor(y / (N / rows)); const off = (r % 2) * (N / cols / 2); const xx = (x + off) % N; const c = Math.floor(xx / (N / cols));
    const ey = (y % (N / rows)), ex = (xx % (N / cols)); const joint = ey < 5 || ex < 5; const t = tint[(r * cols + c) % 64];
    const base = joint ? 92 : mix(150, 188, t) + (lo[i] - .5) * 30 + (sp[i] - .5) * 18; px[i*3] = clamp(base + 8); px[i*3+1] = clamp(base + 2); px[i*3+2] = clamp(base - 8); }
  await save('pavers', px); }
// sidewalk: large square slabs, light concrete
{ const lo = fbm(N, 8, 3, 51), sp = noise(N, 400, 53); const px = new Uint8Array(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; const joint = (y % 512) < 4 || (x % 512) < 4; const v = joint ? 120 : 176 + (lo[i] - .5) * 26 + (sp[i] - .5) * 14; px[i*3] = clamp(v); px[i*3+1] = clamp(v); px[i*3+2] = clamp(v - 3); }
  await save('sidewalk', px); }
// stone wall (retaining wall / plinth sides): irregular ashlar
{ const lo = fbm(N, 6, 4, 61), hi = fbm(N, 40, 3, 63); const px = new Uint8Array(N * N * 3); const rows = 6; seed = 91; const w = Array.from({ length: rows }, () => Array.from({ length: 6 }, () => 0.6 + rnd() * 0.8)); const tn = Array.from({ length: 64 }, rnd);
  for (let y = 0; y < N; y++) { const r = Math.floor(y / (N / rows)); const ws = w[r]; const sum = ws.reduce((a, b) => a + b); let acc = 0; const edges = ws.map((v) => (acc += v / sum)); for (let x = 0; x < N; x++) { const i = y * N + x; const u = x / N; let c = edges.findIndex((e) => u < e); if (c < 0) c = ws.length - 1;
      const prev = c ? edges[c - 1] : 0; const joint = (y % (N / rows)) < 6 || Math.abs(u - prev) * N < 5; const t = tn[(r * 8 + c) % 64];
      const v = joint ? 88 : mix(150, 196, t) + (lo[i] - .5) * 36 + (hi[i] - .5) * 30; px[i*3] = clamp(v + 6); px[i*3+1] = clamp(v); px[i*3+2] = clamp(v - 12); } }
  await save('stone', px); }
}
// bark
{ const S = 512; const st = new Float32Array(S * S); const n1 = noise(S, 128, 71), n2 = fbm(S, 8, 3, 73);
  const streakN = noise(S, 64, 75); const px = new Uint8Array(S * S * 3); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; const streak = streakN[((y >> 3) * S + x) % (S * S)]; const v = 60 + n2[i] * 50 + (n1[i] - .5) * 40 + (streak - .5) * 30; px[i*3] = clamp(v + 12); px[i*3+1] = clamp(v); px[i*3+2] = clamp(v - 10); }
  await save('bark', px, S); }
// leaf cluster (alpha): many small leaves drawn as SVG
async function leaves(name, cols, count, shape, s) {
  seed = s; const S = 512; let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">`;
  for (let i = 0; i < count; i++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * S * 0.46; const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r * 0.92;
    const len = shape === 'needle' ? 18 + rnd() * 16 : 12 + rnd() * 14, wid = shape === 'needle' ? 2.2 : len * (0.42 + rnd() * 0.2); const rot = rnd() * 360;
    const shade = 1 - (r / (S * 0.5)) * 0.35 + (rnd() - .5) * 0.25; const c = cols[Math.floor(rnd() * cols.length)].map((v) => Math.round(Math.max(0, Math.min(255, v * shade))));
    svg += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(len / 2).toFixed(1)}" ry="${(wid / 2).toFixed(1)}" transform="rotate(${rot.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="rgb(${c.join(',')})"/>`; }
  svg += '</svg>'; await sharp(Buffer.from(svg)).webp({ quality: 85, alphaQuality: 100 }).toFile(`tex/${name}.webp`); console.log(name);
}
await leaves('leaves', [[78, 116, 50], [96, 134, 58], [116, 148, 66], [64, 100, 46], [128, 154, 72]], 2600, 'leaf', 3);
await leaves('leaves2', [[90, 122, 52], [118, 142, 60], [140, 150, 66], [80, 110, 48]], 2600, 'leaf', 11);
await leaves('needles', [[52, 86, 52], [66, 104, 62], [44, 74, 46]], 4200, 'needle', 17);
// neighbour house wall (render) + roof tiles
{ const lo = fbm(N / 2, 6, 3, 81); const S = N / 2; const px = new Uint8Array(S * S * 3); for (let i = 0; i < S * S; i++) { const v = 222 + (lo[i] - .5) * 18; px[i*3] = clamp(v + 2); px[i*3+1] = clamp(v - 1); px[i*3+2] = clamp(v - 8); } await save('render', px, S); }
{ const S = 512; const lo = fbm(S, 8, 3, 91); const px = new Uint8Array(S * S * 3); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; const row = Math.floor(y / 32); const off = (row % 2) * 16; const joint = (y % 32) < 3 || ((x + off) % 32) < 2; const v = joint ? 34 : 64 + (lo[i] - .5) * 24; px[i*3] = clamp(v); px[i*3+1] = clamp(v + 2); px[i*3+2] = clamp(v + 6); } await save('roof', px, S); }
