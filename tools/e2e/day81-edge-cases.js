const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  let fails = 0;
  const check = (name, ok, info) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info ?? ''}`); if (!ok) fails++; };
  const q = () => new URL(p.url()).search;
  await p.goto((process.env.BASE || 'http://localhost:3000') + '/masterplan', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(7000);
  await p.selectOption('select[aria-label="Floor"]', '2'); await p.waitForTimeout(300);
  const len0 = await p.evaluate(() => history.length);
  await p.locator('input[type=search]').pressSequentially('b.2', { delay: 80 }); await p.waitForTimeout(400);
  const len1 = await p.evaluate(() => history.length);
  check('Typing 3 letters adds no history entries', len1 === len0, `${len0} → ${len1}`);
  const active = await p.locator('header nav a[aria-current="page"]').first().getAttribute('href');
  check('Active tab still highlighted with query in link', (active || '').startsWith('/masterplan?'), active);
  // 👁 (day 86: locate on the masterplan) from the floor plans page keeps the filters, Back returns with them
  await p.click('header nav a[href^="/floor-plans"]'); await p.waitForTimeout(2500);
  await p.locator('button[aria-label^="Show"]').first().click(); await p.waitForTimeout(2500);
  check('👁 opens the masterplan with filters', p.url().includes('/masterplan') && q().includes('floor=2') && q().includes('q=b.2'), p.url());
  await p.goBack(); await p.waitForTimeout(1500);
  check('Back returns to floor plans with filters', p.url().includes('/floor-plans') && q().includes('floor=2') && (await p.locator('select[aria-label="Floor"]').inputValue()) === '2', p.url());
  // building chip from URL survives reload
  await p.goto((process.env.BASE || 'http://localhost:3000') + '/masterplan?b=B&rooms=2', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(7000);
  const txt = (await p.locator('h2 + div span').first().textContent()).trim();
  check('Link with building + rooms opens filtered', q().includes('b=B') && /Building B/.test(await p.textContent('body')), `${q()} · ${txt}`);
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await b.close();
})();
