// Day 88: hovering a card highlights its floor polygon and vice versa
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('onyx.mpView.v2', 'villa'));
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };

  // list → facade
  await p.goto(BASE + '/masterplan?section=PB', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('g[data-floor]', { timeout: 60000 }); await p.waitForTimeout(1500);
  const card = p.locator('[data-unit-card^="PB.3."]').first();
  const code = await card.getAttribute('data-unit-card');
  await card.hover(); await p.waitForTimeout(300);
  const lit = await p.locator('g[data-hover-sync]').evaluateAll((els) => els.map((e) => e.getAttribute('data-building') + ':' + e.getAttribute('data-floor')));
  check(`Card ${code} hovered → its floor outlined on the render`, lit.length > 0 && lit.every((k) => k === 'PB:3'), lit.join(','));
  await p.screenshot({ path: `${S}/day88-card-to-facade.png` });
  await p.mouse.move(1000, 880); await p.waitForTimeout(300);
  check('Mouse leaves the card → outline gone', (await p.locator('g[data-hover-sync]').count()) === 0);

  // facade → list
  const shape = p.locator('g[data-building="PB"][data-floor="5"] polygon').first();
  const box = await shape.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 }); await p.waitForTimeout(300);
  const cards = await p.locator('[data-hover-sync][data-unit-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-unit-card')));
  check('Floor PB · 5 hovered on the render → its cards highlighted in the list', cards.length > 0 && cards.every((c) => c.startsWith('PB.5.')), cards.join(', '));
  await p.screenshot({ path: `${S}/day88-facade-to-card.png` });
  await p.mouse.move(700, 880); await p.waitForTimeout(400);
  check('Mouse leaves the floor → cards back to normal', (await p.locator('[data-hover-sync][data-unit-card]').count()) === 0);

  // far-away card scrolls into view (no filter: the PE cards are far down the list)
  await p.goto(BASE + '/masterplan', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('g[data-floor]', { timeout: 60000 }); await p.waitForTimeout(1500);
  const pe = p.locator('g[data-building="PE"] polygon').first();
  const pb = await pe.boundingBox();
  const floorPE = await p.locator('g[data-building="PE"]').first().getAttribute('data-floor');
  await p.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2, { steps: 4 }); await p.waitForTimeout(1300);
  const inView = await p.evaluate((f) => {
    const sc = document.querySelector('[data-unit-scroll]'); const el = sc.querySelector(`[data-hover-sync][data-unit-card^="PE.${f}."]`);
    if (!el) return 'not rendered';
    const a = el.getBoundingClientRect(), r = sc.getBoundingClientRect(); return a.top >= r.top - 2 && a.bottom <= r.bottom + 2 ? 'visible' : 'off-screen';
  }, floorPE);
  check(`Hover PE · ${floorPE} → list scrolls to its card`, inView === 'visible', inView);

  // rapid hovering over many cards stays light (only flipped cards re-render)
  await ctx.addInitScript(() => {});
  await p.evaluate(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: 'longtask' }); });
  const list = await p.locator('[data-unit-card]').all();
  for (const c of list.slice(0, 25)) await c.hover();
  const long = await p.evaluate(() => window.__long);
  console.log(`INFO  25 quick card hovers: long tasks ${long.length ? long.join(', ') + ' ms' : 'none'} (dev build)`);
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await b.close();
})();
