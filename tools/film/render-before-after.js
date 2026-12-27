// Before / after pictures from the 3D model, same camera: empty plot · clay study model · finished with its setting.
// Needs website (3000) + backend (4000).  node render-before-after.js <outDir>
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.join(__dirname, '../e2e/node_modules/playwright'));
const out = process.argv[2] || '/tmp/ba';
const VIEW = { p: [96, 30, 2], t: [50, 1.5, -62], fov: 38 };
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const tok = (await (await fetch('http://localhost:4000/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' }, body: JSON.stringify({ email: process.env.EMAIL || 'admin@onyxrenders.com', password: process.env.PASSWORD || 'Onyx@Admin2026' }) })).json()).token;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1600, height: 965 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((t) => { try { sessionStorage.setItem('onyx.session', t); localStorage.removeItem('aurelia.activeProject'); } catch {} }, tok);
  const p = await ctx.newPage();
  await p.goto('http://localhost:3000/3d-model?film=1', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForSelector('[data-camera-views]', { timeout: 400000 });
  await p.waitForTimeout(8000);
  await p.evaluate(() => { window.__onyxViewer.manual = true; });
  for (const m of ['full', 'empty', 'clay']) {
    const url = await p.evaluate(({ m, v }) => { window.__onyxViewer.mode(m); return window.__onyxViewer.shot(v.p, v.t, v.fov, 0.9); }, { m, v: VIEW });
    fs.writeFileSync(path.join(out, `${m}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(m);
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
