// Day 92: zoomable floor plan — buttons, Ctrl+scroll, drag, double-click, fullscreen; pinch on a phone + frame times
// usage: node day92-plan-zoom.js [screenshotDir]
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(`${BASE}/units/a-1-01`, { waitUntil: 'networkidle', timeout: 120000 });
  const box = p.locator('[data-plan-viewer] [role=application]').first();
  const zoom = async () => Number(await box.getAttribute('data-zoom'));
  const tf = () => p.locator('[data-plan-viewer] [role=application] > div').first().evaluate((el) => el.style.transform);
  await p.click('button[aria-label="Zoom in"]'); await p.waitForTimeout(250);
  check('+ button zooms in (140%)', (await p.textContent('[data-zoom-label]')).trim() === '140%' && (await zoom()) > 1.3, await p.textContent('[data-zoom-label]'));
  await p.click('button[aria-label="Reset zoom"]'); await p.waitForTimeout(250);
  check('Reset goes back to 100%', (await zoom()) === 1);
  const r = await box.boundingBox();
  await p.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.4);
  await p.keyboard.down('Control'); await p.mouse.wheel(0, -400); await p.keyboard.up('Control'); await p.waitForTimeout(300);
  check('Ctrl + scroll zooms at the cursor', (await zoom()) > 1.5, String(await zoom()));
  await p.mouse.wheel(0, 300); await p.waitForTimeout(300);
  check('Plain scroll does not hijack the page (zoom unchanged)', (await zoom()) > 1.5);
  const before = await tf();
  const r2 = await box.boundingBox(); // the plain scroll above moved the page
  await p.mouse.move(r2.x + r2.width / 2, r2.y + r2.height / 2); await p.mouse.down(); await p.mouse.move(r2.x + r2.width / 2 + 120, r2.y + r2.height / 2 + 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200);
  check('Drag pans the zoomed plan', (await tf()) !== before, `${before} → ${await tf()}`);
  await p.click('button[aria-label="Reset zoom"]'); await p.waitForTimeout(200);
  const r3 = await box.boundingBox();
  await p.mouse.dblclick(r3.x + r3.width * 0.5, r3.y + r3.height * 0.3); await p.waitForTimeout(300);
  check('Double-click zooms in there', (await zoom()) >= 2.4, String(await zoom()));
  await p.screenshot({ path: `${S}/day92-zoomed.png` });
  await p.click('[data-fullscreen-toggle]'); await p.waitForTimeout(600);
  check('Fullscreen opens', (await p.getAttribute('[data-plan-viewer]', 'data-fullscreen')) === 'true');
  await p.screenshot({ path: `${S}/day92-fullscreen.png` });
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  check('Esc closes fullscreen', (await p.getAttribute('[data-plan-viewer]', 'data-fullscreen')) === 'false');

  // phone: pinch with two fingers (CDP touch events) and measure frame times while pinching
  const m = await b.newContext({ ...devices['iPhone 13'] }); await m.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const mp = await m.newPage(); await mp.goto(`${BASE}/units/t-20-01`, { waitUntil: 'networkidle', timeout: 120000 });
  // on phones the info panel comes first — bring the plan on screen before touching it
  await mp.locator('[data-plan-viewer] [role=application]').first().scrollIntoViewIfNeeded(); await mp.waitForTimeout(400);
  const mb = await mp.locator('[data-plan-viewer] [role=application]').first().boundingBox();
  const cdp = await m.newCDPSession(mp);
  await mp.evaluate(() => { window.__ft = []; let last = performance.now(); const tick = (t) => { window.__ft.push(t - last); last = t; if (window.__ft.length < 400) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const cx = mb.x + mb.width / 2, cy = mb.y + mb.height / 2;
  const pts = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(30) });
  for (let d = 30; d <= 120; d += 3) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) }); await mp.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await mp.waitForTimeout(400);
  const mz = Number(await mp.locator('[data-plan-viewer] [role=application]').first().getAttribute('data-zoom'));
  check('Phone: two-finger pinch zooms the plan', mz > 2.5, `zoom ${mz}`);
  const ft = await mp.evaluate(() => window.__ft.slice(2).sort((a, b) => a - b));
  const p95 = ft[Math.floor(ft.length * 0.95)] || 0;
  check('Phone: smooth while pinching (95% of frames ≤ 34 ms)', p95 <= 34, `p95 frame ${p95.toFixed(1)} ms over ${ft.length} frames`);
  await mp.screenshot({ path: `${S}/day92-phone-pinch.png` });
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
