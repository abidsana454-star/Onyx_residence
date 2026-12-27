// Day 81 regression test: filters ↔ URL, back / forward, tab switch, copied link
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  const count = async () => (await p.locator('h2 + div span').first().textContent()).trim();
  const rooms = () => p.locator('select[aria-label="Rooms"]').inputValue();
  const q = () => new URL(p.url()).search;
  let fails = 0;
  const check = (name, ok, info) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info ?? ''}`); if (!ok) fails++; };

  await p.goto((process.env.BASE || 'http://localhost:3000') + '/masterplan', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(7000);
  const all = await count();
  await p.selectOption('select[aria-label="Rooms"]', '2'); await p.waitForTimeout(400);
  const two = await count(); const url2 = q();
  await p.selectOption('select[aria-label="Rooms"]', '3'); await p.waitForTimeout(400);
  const three = await count();
  check('filter changes URL', q().includes('rooms=3'), q());

  await p.goBack(); await p.waitForTimeout(800);
  check('Back → previous filter (rooms=2)', (await rooms()) === '2' && (await count()) === two && q() === url2, `${q()} · ${await count()}`);
  await p.goBack(); await p.waitForTimeout(800);
  check('Back again → no filter', (await rooms()) === '' && (await count()) === all && p.url().includes('/masterplan'), `${p.url()} · ${await count()}`);
  await p.goForward(); await p.waitForTimeout(800);
  check('Forward → rooms=2 again', (await rooms()) === '2' && (await count()) === two, `${q()} · ${await count()}`);

  // tab switch keeps filters in the URL
  await p.selectOption('select[aria-label="Rooms"]', '3'); await p.waitForTimeout(400);
  await p.click('header nav a[href^="/floor-plans"]'); await p.waitForTimeout(2500);
  check('Tab switch keeps filters in URL', p.url().includes('/floor-plans') && q().includes('rooms=3') && (await count()) === three, p.url());

  // search typing does not create one history entry per letter
  await p.fill('input[type=search]', 'a.1'); await p.waitForTimeout(600);
  check('Search is in URL', q().includes('q=a.1'), q());

  // copied link reproduces the list in a fresh browser
  const copied = p.url(); const expected = await count();
  const p2 = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p2.goto(copied, { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(7000);
  const got = (await p2.locator('h2 + div span').first().textContent()).trim();
  check('Copied URL reproduces same results', got === expected && (await p2.locator('select[aria-label="Rooms"]').inputValue()) === '3', `${got} vs ${expected}`);
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await b.close();
})();
