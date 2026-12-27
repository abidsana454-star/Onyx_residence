// Roadmap week 25 "200 frames upload reliably": 200 renders through the Camera views page (website :3000 + backend :4000).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const os = require('os');
(async () => {
  const BASE = 'http://localhost:3000', API = 'http://localhost:4000';
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: 'admin@onyxrenders.com', password: 'Onyx@Admin2026' }) })).json();
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const p = await ctx.newPage(); p.on('dialog', (d) => d.accept());
  await p.goto(`${BASE}/admin/views`, { waitUntil: 'networkidle', timeout: 180000 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f200-'));
  const b64 = await p.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 960, height: 540 }); const g = c.getContext('2d'); const out = []; for (let i = 0; i < 200; i++) { g.fillStyle = `hsl(${i * 1.8} 50% 45%)`; g.fillRect(0, 0, 960, 540); g.fillStyle = '#fff'; g.font = '60px sans-serif'; g.fillText(String(i + 1), 40, 100); out.push(c.toDataURL('image/jpeg', 0.8).split(',')[1]); } return out; });
  const files = b64.map((d, i) => { const f = path.join(dir, `turn_${String(i + 1).padStart(3, '0')}.jpg`); fs.writeFileSync(f, Buffer.from(d, 'base64')); return f; });
  await p.fill('#v-label', 'Turntable 200'); await p.click('[data-new-view] button[type=submit]');
  await p.waitForSelector('[data-view="turntable-200"]');
  const t0 = Date.now();
  await p.setInputFiles('[data-frames-input]', files);
  await p.waitForSelector('text=200 day frames added', { timeout: 600000 });
  const pid = (await (await fetch(`${API}/api/admin/projects`, { headers: { Authorization: `Bearer ${login.token}` } })).json()).projects[0].id;
  const views = await (await fetch(`${API}/api/admin/projects/${pid}/views`, { headers: { Authorization: `Bearer ${login.token}` } })).json();
  const v = views.views.find((x) => x.key === 'turntable-200');
  const order = v.frameFiles.day.map((f) => f.name).every((n, i) => n === `turn_${String(i + 1).padStart(3, '0')}.jpg`);
  console.log('frames', v.frames.day.length, 'in order', order, 'seconds', Math.round((Date.now() - t0) / 1000));
  if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'p11-200-frames.png') });
  const ok = v.frames.day.length === 200 && order;
  console.log(ok ? 'PASS  200 frames uploaded, in order\n\nALL PASSED' : 'FAIL  200 frames');
  if (!ok) process.exitCode = 1;
  await b.close(); fs.rmSync(dir, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
