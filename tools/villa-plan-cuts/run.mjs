import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from '/home/claude/w20/onyx-residence/tools/e2e/node_modules/playwright/index.mjs';
const THREE = '/home/claude/w20/onyx-residence/web/node_modules/three';
const model = process.argv[2]; const cuts = JSON.parse(process.argv[3] || '[]');
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/model.glb') return fs.createReadStream(model).pipe(r.writeHead(200, { 'content-type': 'model/gltf-binary' }));
  if (u.startsWith('/three/')) { const f = path.join(THREE, u.slice(7)); if (fs.existsSync(f)) return fs.createReadStream(f).pipe(r.writeHead(200, { 'content-type': 'text/javascript' })); return r.writeHead(404).end(); }
  fs.createReadStream('/home/claude/plancut/page.html').pipe(r.writeHead(200, { 'content-type': 'text/html' })); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 3000, height: 3000 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('C', m.text()));
await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.ready === true, null, { timeout: 600000 });
const info = await p.evaluate(() => ({ info: window.info, bins: window.bins, H: window.H }));
fs.writeFileSync('/home/claude/plancut/levels.json', JSON.stringify(info));
console.log(JSON.stringify(info.info));
for (const [name, y] of cuts) { await p.evaluate((y) => window.cut(y), y); await p.locator('#c').screenshot({ path: `/home/claude/plancut/${name}.png` }); console.log('cut', name, y); }
await b.close(); srv.close();
