// Day 99: copy-link toast; "Back to all units" returns to the list with the filters it had
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(`${BASE}/units/a-1-01`, { waitUntil: 'networkidle', timeout: 180000 });
  await p.click('[data-share-copy]'); await p.waitForTimeout(400);
  check('Toast appears after Copy link', (await p.getAttribute('[data-toast]', 'data-toast')) === 'shown' && (await p.textContent('[data-toast]')).includes('Link copied'));
  await p.screenshot({ path: `${S}/day99-toast.png` });
  check('Clipboard has the page link', (await p.evaluate(() => navigator.clipboard.readText())).endsWith('/units/a-1-01'));
  await p.waitForTimeout(2200);
  check('Toast hides again', (await p.getAttribute('[data-toast]', 'data-toast')) === 'hidden');
  check('Opened directly: Back goes to /units', (await p.getAttribute('[data-back-to-units]', 'data-href')) === '/units');

  // from a filtered list → unit page → back
  for (const [list, card] of [['/villa-plans?b=A&f=5', 'A.5.01'], ['/floor-plans?b=B&f=2', 'B.2.02'], ['/masterplan?rooms=2&status=available', null]]) {
    await p.goto(`${BASE}${list}`, { waitUntil: 'networkidle', timeout: 180000 }); await p.waitForTimeout(1500);
    const link = card ? p.locator(`[aria-label="Open the page of ${card}"]`).first() : p.locator('[aria-label^="Open the page of"]').first();
    const code = (await link.getAttribute('aria-label')).replace('Open the page of ', '');
    await link.click(); await p.waitForURL(/\/units\//, { timeout: 60000 }); await p.waitForTimeout(800);
    const href = await p.getAttribute('[data-back-to-units]', 'data-href');
    check(`${code}: Back link points to ${list}`, href === list, href);
    await p.click('nav [data-back-to-units]'); await p.waitForURL((u) => u.pathname + u.search === list, { timeout: 60000 }).catch(() => {});
    const now = await p.evaluate(() => location.pathname + location.search);
    check(`${code}: Back returns to the same list + filters`, now === list, now);
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
