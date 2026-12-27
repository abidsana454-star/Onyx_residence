// Day 97: info panel — title, area, section, floor, unit number, status, spec table; price shows / hides from the
// project setting (NEXT_PUBLIC_SHOW_PRICES). Run once against a normal server and once against one built with
// NEXT_PUBLIC_SHOW_PRICES=0:   node day97-info-panel.js            (BASE=http://localhost:3000, expects prices)
//                              HIDDEN=1 BASE=http://localhost:3101 node day97-info-panel.js   (expects no prices)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const HIDDEN = process.env.HIDDEN === '1';
const S = process.argv[2] || '.';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  for (const u of ['a-1-01', 't-20-01', 'v-01']) {
    await p.goto(`${BASE}/units/${u}`, { waitUntil: 'networkidle', timeout: 180000 });
    const panel = p.locator('[data-info-panel]');
    const h1 = (await panel.locator('h1').textContent()).trim();
    check(`${u}: title`, /^(Apartment|Villa) [A-Z]+\.\d+(\.\d+)?$/.test(h1), h1);
    const rows = Object.fromEntries(await p.$$eval('[data-spec-table] tr', (trs) => trs.map((tr) => [tr.querySelector('th').textContent.trim(), tr.querySelector('td').textContent.trim()])));
    for (const k of ['Unit number', 'Section', 'Floor', 'Indoor area', 'Status']) check(`${u}: spec table has "${k}"`, !!rows[k], rows[k]);
    check(`${u}: status pill + status row agree`, (await panel.textContent()).toLowerCase().includes(rows['Status'].toLowerCase()));
    const priceState = await p.getAttribute('[data-price]', 'data-price');
    const panelText = await panel.textContent();
    const similarText = (await p.locator('[data-similar]').textContent().catch(() => '')) || '';
    const desc = await p.getAttribute('meta[name=description]', 'content');
    const ld = await p.$eval('script[type="application/ld+json"]', (s) => s.textContent);
    if (HIDDEN) {
      check(`${u}: price hidden by the project setting`, priceState === 'hidden' && !/PKR|Crore|\$/.test(panelText.replace(/at \d+ PKR\/USD/, '')) && /Price on request|Sold/.test(panelText), priceState);
      check(`${u}: no price in similar units, Google description or structured data`, !/PKR|Crore/.test(similarText) && !/PKR|Crore/.test(desc) && !ld.includes('"offers"'));
      check(`${u}: no "Price per sq ft" row`, !rows['Price per sq ft']);
    } else {
      check(`${u}: price shown`, priceState === 'shown' || /Sold/.test(panelText), priceState);
      if (priceState === 'shown') check(`${u}: price per sq ft row`, !!rows['Price per sq ft'], rows['Price per sq ft']);
    }
    await panel.screenshot({ path: `${S}/day97-info-${HIDDEN ? 'hidden' : 'shown'}-${u}.png` });
  }
  if (HIDDEN) {
    const og = Buffer.from(await (await fetch(`${BASE}/units/t-20-01/opengraph-image`)).arrayBuffer());
    require('fs').writeFileSync(`${S}/day97-og-hidden.png`, og);
    check('share image still builds with prices hidden', og.length > 10000);
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
