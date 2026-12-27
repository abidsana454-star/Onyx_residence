// P10 day 1 (07-May-2027): Compare units — pick up to 3 units, side-by-side table, best value marked, link to share.
// Run: NODE_PATH=tools/e2e/node_modules SHOTS=/tmp/shots node tools/e2e/p16-compare.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const SHOTS = process.env.SHOTS || '/tmp/shots';
(async () => {
  let fails = 0;
  const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  require('fs').mkdirSync(SHOTS, { recursive: true });
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: 'admin@onyxrenders.com', password: 'Onyx@Admin2026' }) })).json();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ctx.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${BASE}/floor-plans`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForSelector('[data-unit-card]', { timeout: 120000 });
  const cmp = (i) => p.locator('[data-unit-card]').nth(i).locator('[data-compare-toggle]');
  check('every unit card has a Compare button', (await p.locator('[data-unit-card] [data-compare-toggle]').count()) === (await p.locator('[data-unit-card]').count()));
  for (const i of [0, 1, 2]) { await cmp(i).click(); await p.waitForTimeout(150); }
  check('tray shows 3 picked units', (await p.locator('[data-compare-tray] span.rounded-full').count()) >= 3);
  await cmp(3).click(); await p.waitForTimeout(200);
  check('a 4th unit is refused ("Up to 3")', (await p.evaluate(() => JSON.parse(localStorage.getItem('onyx.compare')).length)) === 3 && (await p.locator('[data-compare-tray] [role=status]').isVisible()));
  await p.screenshot({ path: `${SHOTS}/p16-tray.jpg`, type: 'jpeg', quality: 75 });
  await p.click('[data-compare-open]');
  await p.waitForURL('**/compare?u=*'); await p.waitForSelector('[data-compare-table]', { timeout: 60000 });
  check('table: 3 units side by side', (await p.locator('[data-compare-col]').count()) === 3);
  check('table: 12 rows (project → status)', (await p.locator('[data-compare-row]').count()) === 12);
  check('best value is marked', (await p.locator('[data-best]').count()) > 0);
  await p.screenshot({ path: `${SHOTS}/p16-compare.jpg`, type: 'jpeg', quality: 80 });
  check('tray hidden on the compare page', (await p.locator('[data-compare-tray]').count()) === 0);
  await p.click('[data-compare-share]'); await p.waitForTimeout(300);
  const link = await p.evaluate(() => navigator.clipboard.readText());
  check('copy link', /\/compare\?u=.+,.+,.+/.test(link), link);
  const codes = await p.locator('[data-compare-col]').evaluateAll((els) => els.map((e) => e.getAttribute('data-compare-col')));
  await p.locator('[data-compare-col]').first().locator('button[aria-label^=Remove]').click(); await p.waitForTimeout(300);
  check('remove a unit → 2 columns', (await p.locator('[data-compare-col]').count()) === 2);
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-compare-page]', { timeout: 60000 }); await p.waitForTimeout(2000);
  // the URL still has 3 → a shared link shows what was sent
  check('shared link opens the same 3 units', (await p.locator('[data-compare-col]').count()) === 3);
  // someone else opens the link
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  await ctx2.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const m = await ctx2.newPage();
  await m.goto(link, { waitUntil: 'domcontentloaded', timeout: 120000 }); await m.waitForSelector('[data-compare-table]', { timeout: 60000 });
  const codes2 = await m.locator('[data-compare-col]').evaluateAll((els) => els.map((e) => e.getAttribute('data-compare-col')));
  check('link on another phone shows the same units', JSON.stringify(codes2) === JSON.stringify(codes), codes2.join(','));
  check('phone: table scrolls sideways, labels stay', await m.evaluate(() => { const t = document.querySelector('[data-compare-table]'); return t.parentElement.scrollWidth > t.parentElement.clientWidth; }));
  await m.screenshot({ path: `${SHOTS}/p16-phone.jpg`, type: 'jpeg', quality: 75 });
  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
