// Day 82: infinite scroll with 500+ units — "Showing X of Y", skeletons, smoothness
const { chromium } = require('playwright');
const [PID, S, shot, BASE = (process.env.BASE || 'http://localhost:3000') + ''] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  await ctx.addInitScript((pid) => {
    localStorage.setItem('aurelia.activeProject', JSON.stringify(pid));
    window.__long = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true });
  }, PID);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(BASE + '/floor-plans', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-unit-card]', { timeout: 60000 });
  await p.waitForTimeout(3000);
  const showing = async () => ((await p.textContent('[data-unit-scroll]')).match(/Showing \d+ of \d+/) || ['(none)'])[0];
  const cards = () => p.locator('[data-unit-card]').count();
  console.log('start:', await cards(), 'cards ·', await showing());
  await p.evaluate(() => (window.__long = []));
  const list = p.locator('[data-unit-scroll]').first();
  const t0 = Date.now();
  let steps = 0;
  for (let i = 0; i < 80; i++) {
    await list.evaluate((el) => el.scrollBy(0, 1200));
    steps++;
    await p.waitForTimeout(100);
    if ((await cards()) >= 500 && (await list.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 5))) break;
  }
  const long = await p.evaluate(() => window.__long);
  console.log(`scrolled to the end: ${Date.now() - t0} ms, ${steps} steps · cards: ${await cards()} · ${await showing()}`);
  console.log('long tasks while scrolling (>50 ms):', long.length ? long.join(', ') + ' ms' : 'none');
  console.log('end text:', ((await p.textContent('[data-unit-scroll]')).match(/That's all \d+ units/) || ['(none)'])[0]);

  await p.evaluate(() => (window.__long = []));
  const before = await list.evaluate((el) => el.scrollTop);
  await p.locator('[data-unit-card]').last().locator('button').nth(1).click();
  await p.waitForTimeout(400);
  const after = await list.evaluate((el) => el.scrollTop);
  const favLong = await p.evaluate(() => window.__long);
  console.log(`heart on the last card: long tasks ${JSON.stringify(favLong)} · scroll position kept: ${before === after} (${before} -> ${after})`);

  if (shot) {
    await list.evaluate((el) => el.scrollTo(0, 0));
    await p.selectOption('select[aria-label="Floor"]', '');
    await p.waitForTimeout(600);
    await list.evaluate((el) => el.scrollTo(0, 3800));
    await p.screenshot({ path: `${S}/${shot}.png`, clip: { x: 0, y: 64, width: 420, height: 836 } });
  }
  await b.close();
})();
