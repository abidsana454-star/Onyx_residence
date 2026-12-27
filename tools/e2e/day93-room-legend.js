// Day 93: room legend — every number on the plan is in the legend and vice versa; areas add up to the unit
// usage: node day93-room-legend.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const UNITS = ['a-1-01', 'b-2-02', 't-20-01', 'pa-3-02', 'v-01', 'v-13'];
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  for (const u of UNITS) {
    const res = await p.goto(`${BASE}/units/${u}`, { waitUntil: 'networkidle', timeout: 120000 });
    if (res.status() !== 200) { check(`${u}: page exists`, false, String(res.status())); continue; }
    const plan = await p.$$eval('[data-plan-viewer] [data-room-badge]', (els) => els.map((e) => Number(e.getAttribute('data-room-badge'))).sort((a, b) => a - b));
    const legend = await p.$$eval('[data-legend-room]', (els) => els.map((e) => ({ no: Number(e.getAttribute('data-legend-room')), m2: Number(e.getAttribute('data-m2')), name: e.textContent })));
    const nos = legend.map((l) => l.no).sort((a, b) => a - b);
    check(`${u}: plan numbers = legend numbers`, plan.length > 0 && JSON.stringify(plan) === JSON.stringify(nos), `plan [${plan}] legend [${nos}]`);
    check(`${u}: numbered 1…n without gaps`, nos.every((n, i) => n === i + 1));
    if (!u.startsWith('v-')) {
      const indoor = Number(await p.getAttribute('[data-indoor-total]', 'data-indoor-total'));
      const rooms = legend.filter((l) => !/Terrace/.test(l.name)).reduce((s, l) => s + l.m2, 0);
      check(`${u}: room areas add up to the indoor area`, Math.abs(rooms - indoor) < 0.05, `${rooms.toFixed(1)} vs ${indoor} m²`);
      const card = await p.locator('[data-spec-table] th:has-text("Indoor area") + td').textContent();
      const tot = await p.locator('[data-indoor-total]').textContent();
      check(`${u}: legend total = "Indoor area" in the facts`, card.trim() === tot.trim(), `${card} / ${tot}`);
    } else {
      check(`${u}: villa legend has ground + first floor`, (await p.locator('[data-room-legend] p:has-text("Ground floor")').count()) === 1 && (await p.locator('[data-room-legend] p:has-text("First floor")').count()) === 1);
    }
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
