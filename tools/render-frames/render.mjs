/**
 * Onyx Renders turntable renderer: GLB → N beauty frames + N floor-ID frames (PNG).
 *
 *   node tools/render-frames/render.mjs <model.glb> <outDir> [--frames 36] [--floors 0] [--width 1920] [--height 1080] [--elev 0.42] [--dist 1.05] [--ground 1] [--groundy 0.06] [--grass 1] [--y0 0.02]
 *
 * --floors 0 = auto (building height / 3.1 m).
 * Needs Playwright + Chromium (npx playwright install chromium). Runs headless with SwiftShader WebGL.
 * Output: <outDir>/frame_000.png … and <outDir>/id_000.png …, plus meta.json.
 * Then run the mask pipeline:  python3 tools/masks/build_masks.py <outDir> <public frames dir>
 */
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const [, , modelArg, outArg, ...rest] = process.argv;
if (!modelArg || !outArg) {
  console.error("usage: node render.mjs <model.glb> <outDir> [--frames 36] [--floors 0] [--width 1920] [--height 1080]");
  process.exit(1);
}
const opt = (k, d) => {
  const i = rest.indexOf(`--${k}`);
  return i >= 0 ? Number(rest[i + 1]) : d;
};
const FRAMES = opt("frames", 36), WIDTH = opt("width", 1920), HEIGHT = opt("height", 1080);
// camera: --elev (radians above horizon), --dist (1 = fits the whole model)
const ELEV = opt("elev", 0.42), DIST = opt("dist", 1.05);
// --ground 0 = no endless ground plane (use when the model has its own plot / site)
const GROUND = opt("ground", 1) !== 0;
// --groundy: ground height as a fraction of the model height (e.g. 0.06 = level with a raised plot); --grass 1 = green lawn colour
const GROUNDY = rest.includes("--groundy") ? opt("groundy", 0) : null;
const GRASS = opt("grass", 0) === 1;
// --look night|morning (lighting preset; morning = daylight + real shadows), --sun <radians> (sun direction, morning look)
const sv = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : d; };
const LOOK = sv("look", "night"), SUN = Number(sv("sun", 2.3));
// --mirror 1: mirror-glass facade on the loaded model (reflects sky / horizon / jungle)
const MIRROR = opt("mirror", 0) === 1;
// --scene estate (aliases: park, tower5): 5 short demo blocks round a tower, lake ring with a gap for the exit road,
//   garage with parked cars, dense pine jungle — context only (not clickable). Used for the Onyx Tower frames.
// --scene city: plaza, roads, short demo buildings on 4 sides, lake and trees around a tower (context only, not clickable)
// --scene velmy --blocks 3: add VELMY-style apartment blocks + pine forest around the model (each block's floors become clickable)
const SCENE = sv("scene", ""), BLOCKS = opt("blocks", 3), CODES = (sv("codes", "PA,PB,PC,PD,PE")).split(",");
let FLOORS = opt("floors", 0);
const model = path.resolve(modelArg), out = path.resolve(outArg);
fs.mkdirSync(out, { recursive: true });

// tiny static server: renderer page + the model
const server = http.createServer((req, res) => {
  if (req.url === "/model.glb") return fs.createReadStream(model).pipe(res.writeHead(200, { "content-type": "model/gltf-binary" }));
  fs.createReadStream(path.join(here, "renderer.html")).pipe(res.writeHead(200, { "content-type": "text/html" }));
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForFunction(() => window.onyxReady === true);
const info = await page.evaluate(() => window.onyx.load("/model.glb"));
const { min, max } = info.bbox;
const height = max[1] - min[1];
// guess units: SketchUp exports in inches → 1 m ≈ 39.37 units when the model is huge
const unitsPerM = height > 400 ? 39.37 : height > 40 ? 1 : 1;
if (!FLOORS) FLOORS = Math.max(1, Math.round(height / unitsPerM / 3.1));
// floor bands: skip a small plinth at the bottom, use the central 80 % of the footprint (ignores trees / landscape at the edges)
const y0 = min[1] + height * opt("y0", 0.02); // --y0: fraction of the height where floor 1 starts (raise it to skip a site plot / lawn)
const floorH = (height * 0.96) / FLOORS;
const sx = max[0] - min[0], sz = max[2] - min[2];
const foot0 = [min[0] + sx * 0.1, min[2] + sz * 0.1], foot1 = [max[0] - sx * 0.1, max[2] - sz * 0.1];
let blocks = [];
if (SCENE) {
  // ground must exist at the right height before the scene is laid out
  await page.evaluate((a) => window.onyx.render({ ...a, mode: 0, width: 16, height: 16 }), { az: 0, elev: ELEV, distK: DIST, ground: GROUND, groundY: GROUNDY == null ? null : min[1] + height * GROUNDY, look: LOOK, floors: 1, y0: 0, floorH: 1, foot0: [0, 0], foot1: [0, 0] });
  blocks = await page.evaluate(([k, n]) => window.onyx.addScene(k, n), [SCENE, BLOCKS]);
  console.log(`scene: ${blocks.length} blocks`, blocks.map((b) => b.floors).join("/"), "floors");
}
console.log(`model: ${info.draws} draws, height ${height.toFixed(0)} units (~${(height / unitsPerM).toFixed(1)} m), floors ${FLOORS}`);

const save = (file, dataUrl) => fs.writeFileSync(path.join(out, file), Buffer.from(dataUrl.split(",")[1], "base64"));
for (let i = 0; i < FRAMES; i++) {
  const az = (i / FRAMES) * Math.PI * 2;
  const common = { width: WIDTH, height: HEIGHT, az, elev: ELEV, distK: DIST, ground: GROUND, groundY: GROUNDY == null ? null : min[1] + height * GROUNDY, groundColor: GRASS ? [0.50, 0.66, 0.36, 1] : null, look: LOOK, sunAz: SUN, mirror: MIRROR, floors: FLOORS, y0, floorH, foot0, foot1 };
  save(`frame_${String(i).padStart(3, "0")}.png`, await page.evaluate((a) => window.onyx.render({ ...a, mode: 0 }), common));
  save(`id_${String(i).padStart(3, "0")}.png`, await page.evaluate((a) => window.onyx.render({ ...a, mode: 1 }), common));
  process.stdout.write(`\rframe ${i + 1}/${FRAMES}`);
}
const buildings = [{ id: 0, floors: FLOORS }, ...blocks.map((b, i) => ({ id: b.id, code: CODES[i], floors: b.floors }))];
fs.writeFileSync(path.join(out, "meta.json"), JSON.stringify({ frames: FRAMES, width: WIDTH, height: HEIGHT, floors: Math.max(...buildings.map((b) => b.floors)), idStep: 8, buildStep: 40, buildings }, null, 2));
console.log("\ndone →", out);
await browser.close();
server.close();
