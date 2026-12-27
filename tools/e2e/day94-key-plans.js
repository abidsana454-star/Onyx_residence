// Day 94: key plans & compass — 5 test units: right cell on the floor key plan, right section on the site key plan,
// compass arrow = the unit's orientation
// usage: node day94-key-plans.js [screenshotDir]
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
const UNITS = ['a-1-01', 'a-1-04', 'c-1-03', 't-20-01', 'pa-3-02'];
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const units = await (await fetch((process.env.API || 'http://localhost:4000') + '/api/units').catch(() => null))?.json().catch(() => null);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  for (const u of UNITS) {
    await p.goto(`${BASE}/units/${u}`, { waitUntil: 'networkidle', timeout: 120000 });
    const code = (await p.textContent('nav[aria-label=Breadcrumb] span.font-semibold')).trim();
    const building = code.split('.')[0];
    const floorHi = await p.getAttribute('[data-floor-key]', 'data-highlight');
    const onCells = await p.$$eval('[data-floor-key] [data-on=true]', (els) => els.map((e) => e.getAttribute('data-cell')));
    const sameFloor = await p.$$eval('[data-floor-key] [data-cell]', (els) => els.map((e) => e.getAttribute('data-cell')));
    check(`${code}: floor key plan highlights this unit only`, floorHi === code && onCells.length === 1 && onCells[0] === code, `on=[${onCells}] of [${sameFloor}]`);
    check(`${code}: floor key plan shows only this floor's units`, sameFloor.every((c) => c.split('.').slice(0, 2).join('.') === code.split('.').slice(0, 2).join('.')), `[${sameFloor}]`);
    const siteOn = await p.$$eval('[data-site-key] [data-on=true]', (els) => els.map((e) => e.getAttribute('data-section')));
    check(`${code}: site key plan highlights section ${building} only`, siteOn.length === 1 && siteOn[0] === building, `on=[${siteOn}]`);
    const facing = await p.getAttribute('[data-compass]', 'data-facing');
    const factOri = (await p.locator('[data-spec-table] th:has-text("Orientation") + td').textContent()).trim();
    const api = units?.find?.((x) => x.code === code)?.orientation;
    check(`${code}: compass faces the unit's orientation`, facing === factOri && (!api || api === facing), `compass ${facing}, facts ${factOri}${api ? `, API ${api}` : ''}`);
    const rot = await p.$eval('[data-facing-arrow]', (g) => g.getAttribute('transform'));
    const deg = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 }[facing];
    check(`${code}: arrow drawn at ${deg}°`, rot === `rotate(${deg})`, rot);
    await p.locator('[data-floor-key]').scrollIntoViewIfNeeded();
    const box = await p.locator('section[aria-labelledby=key-h]').boundingBox();
    await p.screenshot({ path: `${S}/day94-key-${u}.png`, clip: box });
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
