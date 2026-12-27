/**
 * Mask pipeline (roadmap week 25 — "masks created from admin without a developer"), runs in the browser:
 *
 *   ID image  → one flat colour per unit (the "ID pass" from the 3D team) → one outline per colour
 *   mask files → one black/white (or transparent) PNG per unit, named by its code → one outline per file
 *
 * Steps: read pixels → group by colour → keep the biggest connected piece of each colour → trace its outline
 * (Moore neighbour) → simplify (Douglas–Peucker) → points in % of the image, the same format the website uses.
 * Pure functions on ImageData-like input, so they can be tested without a browser.
 */
export type Pixels = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };
export type Region = { id: string; color: string; pixels: number; points: [number, number][]; code: string | null; source: string };

const hex = (r: number, g: number, b: number) => `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;

/** Unit code from a file name or legend cell: "A.1.01", "a-1-01", "A_01_001.png" → "A.1.01". */
export function codeFromName(raw: string): string | null {
  const m = raw.toUpperCase().match(/(?:^|[^A-Z0-9])([A-Z0-9]{1,4}?)[.\-_ ](\d{1,2})[.\-_ ](\d{2,3})(?![0-9])/) ?? raw.toUpperCase().match(/^([A-Z0-9]{1,4}?)[.\-_ ](\d{1,2})[.\-_ ](\d{2,3})/);
  if (!m) return null;
  return `${m[1]}.${Number(m[2])}.${m[3].length === 3 && m[3].startsWith("0") ? m[3].slice(1) : m[3]}`;
}

/** Legend CSV ("#FF0000,A.1.01" per line, or "255,0,0,A.1.01") → colour → code. */
export function parseLegend(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split(/[,;\t]/).map((c) => c.trim()).filter(Boolean);
    if (cells.length < 2) continue;
    let color: string | null = null;
    let code: string | null = null;
    if (/^#?[0-9a-f]{6}$/i.test(cells[0])) {
      color = `#${cells[0].replace("#", "").toUpperCase()}`;
      code = codeFromName(cells[1]) ?? cells[1].toUpperCase();
    } else if (cells.length >= 4 && cells.slice(0, 3).every((c) => /^\d{1,3}$/.test(c))) {
      color = hex(+cells[0], +cells[1], +cells[2]);
      code = codeFromName(cells[3]) ?? cells[3].toUpperCase();
    }
    if (color && code) out.set(color, code);
  }
  return out;
}

/** Douglas–Peucker on a closed outline. */
function simplify(pts: [number, number][], eps: number): [number, number][] {
  if (pts.length < 8) return pts;
  const keep = new Uint8Array(pts.length);
  const stack: [number, number][] = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let far = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > far) {
        far = d;
        idx = i;
      }
    }
    if (far > eps && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Outline of the pixels where label[i] === id, starting at its first pixel in reading order (Moore neighbour tracing, Jacob's stop). */
function trace(label: Int32Array, w: number, h: number, id: number, start: number): [number, number][] {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && label[y * w + x] === id;
  // neighbours clockwise, starting west
  const DX = [-1, -1, 0, 1, 1, 1, 0, -1];
  const DY = [0, -1, -1, -1, 0, 1, 1, 1];
  const sx = start % w, sy = (start / w) | 0;
  const out: [number, number][] = [[sx, sy]];
  let px = sx, py = sy;
  let back = 0; // the backtrack pixel is west of the start (outside, because the start is first in reading order)
  const startBack = 0;
  const limit = 8 * w * h + 16;
  for (let steps = 0; steps < limit; steps++) {
    let found = -1;
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8;
      if (inside(px + DX[d], py + DY[d])) {
        found = d;
        break;
      }
    }
    if (found < 0) break; // a single pixel
    const prev = (found + 7) % 8; // last outside neighbour checked
    const bx = px + DX[prev], by = py + DY[prev];
    px += DX[found];
    py += DY[found];
    // direction of the new backtrack pixel as seen from the new current pixel
    const ddx = bx - px, ddy = by - py;
    back = DX.findIndex((v, i) => v === ddx && DY[i] === ddy);
    if (back < 0) back = (found + 4) % 8;
    if (px === sx && py === sy && back === startBack) break;
    if (px === sx && py === sy && out.length > 2 && steps > 4 * (w + h) * 4) break;
    if (!(px === sx && py === sy)) out.push([px, py]);
  }
  return out;
}

/**
 * Regions of a picture: `colorOf(i)` gives each pixel a key (or -1 = background). The biggest connected piece of each
 * key becomes one region. minPixels drops anti-aliasing noise and specks.
 */
function regions(px: Pixels, colorOf: (i: number) => number, keyName: (k: number) => string, minPixels: number, source: string): Region[] {
  const { width: w, height: h } = px;
  const n = w * h;
  const key = new Int32Array(n);
  for (let i = 0; i < n; i++) key[i] = colorOf(i);
  // connected components (4-neighbour) per key
  const label = new Int32Array(n).fill(-1);
  const sizes: number[] = [], starts: number[] = [], keys: number[] = [];
  const queue = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (key[i] < 0 || label[i] >= 0) continue;
    const id = sizes.length, k = key[i];
    let head = 0, tail = 0, size = 0, first = i;
    queue[tail++] = i;
    label[i] = id;
    while (head < tail) {
      const p = queue[head++];
      size++;
      if (p < first) first = p;
      const x = p % w;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w];
      for (const q of nb) {
        if (q >= 0 && q < n && label[q] < 0 && key[q] === k) {
          label[q] = id;
          queue[tail++] = q;
        }
      }
    }
    sizes.push(size);
    starts.push(first);
    keys.push(k);
  }
  // biggest component per key
  const best = new Map<number, number>();
  sizes.forEach((s, id) => {
    const cur = best.get(keys[id]);
    if (s >= minPixels && (cur === undefined || s > sizes[cur])) best.set(keys[id], id);
  });
  const eps = Math.max(0.8, Math.min(w, h) / 900);
  return [...best.entries()]
    .map(([k, id], i) => {
      const outline = simplify(trace(label, w, h, id, starts[id]), eps);
      return {
        id: `r${i + 1}`, color: keyName(k), pixels: sizes[id], code: null, source,
        points: outline.map(([x, y]) => [Math.round(((x + 0.5) / w) * 100000) / 1000, Math.round(((y + 0.5) / h) * 100000) / 1000] as [number, number]),
      };
    })
    .filter((r) => r.points.length >= 3)
    .sort((a, b) => b.pixels - a.pixels);
}

/** ID image → one region per flat colour (black, white and transparent are background). */
export function regionsFromIdImage(px: Pixels, opts: { minShare?: number; legend?: Map<string, string> } = {}): Region[] {
  const d = px.data;
  const minPixels = Math.max(12, Math.round(px.width * px.height * (opts.minShare ?? 0.0002)));
  const out = regions(
    px,
    (i) => {
      const o = i * 4, r = d[o], g = d[o + 1], b = d[o + 2], a = d[o + 3];
      if (a < 200) return -1;
      if (r + g + b < 24 || r + g + b > 740) return -1; // near black / near white = background, lines
      return (r << 16) | (g << 8) | b;
    },
    (k) => hex((k >> 16) & 255, (k >> 8) & 255, k & 255),
    minPixels,
    "id-image"
  );
  if (opts.legend) for (const r of out) r.code = opts.legend.get(r.color) ?? null;
  return out;
}

/** Mask file (one unit): white-on-black or opaque-on-transparent → the unit's outline, code from the file name. */
export function regionFromMaskFile(px: Pixels, fileName: string): Region | null {
  const d = px.data;
  let transparent = false;
  for (let i = 3; i < d.length; i += 4 * 97) if (d[i] < 128) transparent = true;
  const [r] = regions(
    px,
    (i) => {
      const o = i * 4;
      return transparent ? (d[o + 3] >= 128 ? 1 : -1) : d[o] + d[o + 1] + d[o + 2] > 384 ? 1 : -1;
    },
    () => "#FFFFFF",
    16,
    fileName
  );
  return r ? { ...r, id: fileName, code: codeFromName(fileName) } : null;
}

/** Point-in-polygon (for clicking a region in the preview). */
export function inside(pts: [number, number][], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Read an image file into pixels (scaled down to max 2048 px — outlines are in %, so detail is kept). */
export async function readPixels(file: File | Blob, max = 2048): Promise<Pixels & { naturalWidth: number; naturalHeight: number }> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false; // keep ID colours flat
  ctx.drawImage(bmp, 0, 0, w, h);
  const out = { width: w, height: h, data: ctx.getImageData(0, 0, w, h).data, naturalWidth: bmp.width, naturalHeight: bmp.height };
  bmp.close();
  return out;
}
