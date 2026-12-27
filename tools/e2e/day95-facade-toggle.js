// Day 95: Layouts / Facade toggle — facade shows this unit highlighted (render: its floor outline at the best angle;
// masterplan building: front elevation with the unit filled); #facade links open on the facade; back to layout
// usage: node day95-facade-toggle.js [screenshotDir]
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
const CASES = [['t-20-01', 'render'], ['t-3-02', 'render'], ['pa-3-02', 'render'], ['v-01', 'render'], ['c-1-03', 'elevation']];
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  for (const [u, kind] of CASES) {
    await p.goto(`${BASE}/units/${u}`, { waitUntil: 'networkidle', timeout: 120000 });
    check(`${u}: opens on Layout`, (await p.getAttribute('[data-view-toggle]', 'data-active')) === 'layout' && (await p.isVisible('[data-plan-viewer]')));
    await p.click('[data-tab=facade]'); await p.waitForTimeout(1500);
    const f = await p.getAttribute('[data-facade]', 'data-facade');
    check(`${u}: Facade shows the ${kind}`, f === kind && !(await p.isVisible('[data-plan-viewer]')), f);
    if (kind === 'render') {
      const n = await p.locator('[data-facade-floor]').count();
      const loaded = await p.$eval('[data-facade] img', (i) => i.complete && i.naturalWidth > 0);
      check(`${u}: render loaded with the unit's floor outlined`, n >= 1 && loaded, `${n} outline(s)`);
    } else {
      check(`${u}: elevation fills exactly this unit`, (await p.locator('[data-elev-cell=on]').count()) === 1);
    }
    check(`${u}: URL remembers #facade`, (await p.evaluate(() => location.hash)) === '#facade');
    const box = await p.locator('[data-view-toggle]').boundingBox();
    await p.screenshot({ path: `${S}/day95-facade-${u}.png`, clip: box });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    check(`${u}: shared #facade link opens on the facade`, (await p.getAttribute('[data-view-toggle]', 'data-active')) === 'facade');
    await p.click('[data-tab=layout]'); await p.waitForTimeout(300);
    check(`${u}: Layout brings the plan back`, (await p.isVisible('[data-plan-viewer]')) && (await p.evaluate(() => location.hash)) === '');
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
