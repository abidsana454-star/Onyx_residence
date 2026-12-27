// Hero film from the 3D model: a slow camera fly-in around the masterplan villa (our demo project, with its setting).
// Needs website (3000) + backend (4000). Drives the viewer's ?film hook frame by frame and saves JPEG frames;
// then: ffmpeg -framerate 24 -i out/%04d.jpg -c:v libx264 -preset veryfast -crf 24 -pix_fmt yuv420p -movflags +faststart hero.mp4
//   node render-hero.js <outDir> [frames=240] [width=1600] [height=900] [only=comma list of frame numbers]
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.join(__dirname, '../e2e/node_modules/playwright'));
const [out = '/tmp/film', N = '240', W = '1600', H = '900', only = ''] = process.argv.slice(2);
const n = Number(N);
const C = [50, 1.5, -60]; // plot centre
const ease = (t) => t * t * (3 - 2 * t);
function cam(k) {
  const t = ease(k / (n - 1));
  const a = Math.PI * (0.92 - 0.62 * t); // from south-west round to south-east
  const r = 118 - 58 * t, h = 58 - 40 * t;
  const p = [C[0] + Math.cos(a) * r, h, C[2] + Math.sin(a) * r];
  const tg = [C[0] + 6 * t, C[1] + 2 * t, C[2] + 6 * t];
  return { p, t: tg, fov: 42 - 6 * t };
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const tok = (await (await fetch('http://localhost:4000/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' }, body: JSON.stringify({ email: process.env.EMAIL || 'admin@onyxrenders.com', password: process.env.PASSWORD || 'Onyx@Admin2026' }) })).json()).token;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: Number(W), height: Number(H) }, deviceScaleFactor: 1 });
  await ctx.addInitScript((t) => { try { sessionStorage.setItem('onyx.session', t); localStorage.removeItem('aurelia.activeProject'); } catch {} }, tok);
  const p = await ctx.newPage();
  await p.goto('http://localhost:3000/3d-model?film=1', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForSelector('[data-camera-views]', { timeout: 400000 });
  await p.waitForTimeout(8000); // sky light + textures
  // full-window canvas: hide the page chrome around the viewer
  await p.evaluate(() => { window.__onyxViewer.manual = true; const c = document.querySelector('canvas'); c.style.position = 'fixed'; c.style.inset = '0'; c.style.zIndex = '9999'; window.dispatchEvent(new Event('resize')); });
  await p.waitForTimeout(1500);
  const list = only ? only.split(',').map(Number) : [...Array(n).keys()];
  for (const k of list) {
    const c = cam(k);
    const url = await p.evaluate(({ p, t, fov }) => window.__onyxViewer.shot(p, t, fov, 0.92), c);
    fs.writeFileSync(path.join(out, `${String(k).padStart(4, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    if (k % 24 === 0) process.stdout.write(`${k} `);
  }
  console.log('done');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
