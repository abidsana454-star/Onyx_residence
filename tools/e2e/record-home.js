// Records a preview film of the home page (opening → three films → every section) to OUT (webm). Music is added afterwards.
// Needs website (3000) + backend (4000). Usage: OUT=/tmp/rec node tools/e2e/record-home.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = process.env.OUT || '/tmp/rec';
const W = 1280, H = 720;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  // warm the page (compile + cache frames) so the recording starts clean
  const warm = await b.newPage({ viewport: { width: W, height: H } });
  await warm.goto(BASE, { waitUntil: 'networkidle', timeout: 180000 });
  await warm.waitForTimeout(6000); await warm.close();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: OUT, size: { width: W, height: H } } });
  const p = await ctx.newPage();
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4200); // intro curtain
  await p.waitForTimeout(1500); // headline
  // smooth scroll helper (real time)
  const glide = (to, ms, linear = false) => p.evaluate(([to, ms, linear]) => new Promise((res) => {
    const from = scrollY, t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / ms); const e = linear ? k : k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; scrollTo(0, from + (to - from) * e); k < 1 ? requestAnimationFrame(step) : res(); };
    requestAnimationFrame(step);
  }), [to, ms, linear]);
  const sec = async (id, hold = 2200, ms = 1800, off = 0) => { const y = await p.evaluate(([id, off]) => document.getElementById(id).getBoundingClientRect().top + scrollY + off, [id, off]); await glide(y, ms); await p.waitForTimeout(hold); };
  // opening sketch, then the three films play by themselves; switch the living room to day and back
  await p.mouse.move(5, 5); await p.waitForTimeout(6500);
  await p.click('[data-hero-daynight=day]'); await p.waitForTimeout(3000);
  await p.click('[data-hero-daynight=night]');
  await p.waitForFunction(() => document.querySelector('[data-night-hero]')?.dataset.film === '2', null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(4500);
  // studio statement + render mosaic
  await sec('work', 2500, 1800);
  await sec('work', 1200, 1600, 420);
  await p.mouse.move(560, 520, { steps: 10 }); await p.waitForTimeout(1000);
  await p.mouse.move(820, 520, { steps: 10 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-hero-tile="1"]').click()); await p.waitForTimeout(8500); // slideshow
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  await p.mouse.move(5, 5);
  await sec('trust', 2400);
  await sec('trust', 2400, 1600, 560);
  const fw = await p.evaluate(() => { const el = document.getElementById('interiors'); return { top: el.offsetTop, h: el.offsetHeight - innerHeight }; });
  await glide(fw.top, 1500); await p.waitForTimeout(1500);
  await glide(fw.top + fw.h, 5000, true); await p.waitForTimeout(2000);
  // 360° room: drag around, switch to day
  await sec('tour', 2500, 1600);
  await p.mouse.move(640, 420); await p.mouse.down(); await p.mouse.move(380, 400, { steps: 40 }); await p.mouse.up(); await p.waitForTimeout(1200);
  await p.click('[data-daynight=day]'); await p.waitForTimeout(2500);
  await p.mouse.move(640, 420); await p.mouse.down(); await p.mouse.move(900, 430, { steps: 40 }); await p.mouse.up(); await p.waitForTimeout(1800);
  await p.mouse.move(5, 5);
  await sec('process', 9000, 1800, 40); // drawing → model → render
  await sec('services', 7500, 1500, 380); // preview walks through the services by itself
  await p.mouse.move(5, 5);
  await sec('inside', 1500);
  await sec('inside', 600, 1200, 420);
  for (const x of [250, 600, 950]) { await p.mouse.move(x, 600, { steps: 8 }); await p.waitForTimeout(1000); }
  await p.mouse.move(5, 5);
  await sec('how', 2500);
  await sec('pricing', 2200);
  await p.click('[data-currency=USD]'); await p.waitForTimeout(1800); await p.click('[data-currency=PKR]'); await p.waitForTimeout(1500);
  // price calculator
  await p.evaluate(() => document.querySelector('[data-price-calculator]').scrollIntoView({ behavior: 'smooth', block: 'center' })); await p.waitForTimeout(1800);
  for (const sel of ['[data-calc="exterior"] [data-calc-plus]', '[data-calc="exterior"] [data-calc-plus]', '[data-calc="pano"] [data-calc-plus]', '[data-calc-toggle="model"]']) { await p.click(sel); await p.waitForTimeout(700); }
  await p.waitForTimeout(1500);
  await p.click('[data-calc-send]'); await p.waitForTimeout(2500);
  await p.waitForTimeout(1000);
  const bottom = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await glide(bottom, 2200); await p.waitForTimeout(3000);
  const v = p.video(); await ctx.close(); console.log('VIDEO', await v.path());
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
