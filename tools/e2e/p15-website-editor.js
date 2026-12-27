// Admin → Website → Home page: owner changes the hero heading + a price, the public page shows it, then back to original.
// Run: NODE_PATH=tools/e2e/node_modules SHOTS=/tmp/shots node tools/e2e/p15-website-editor.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const SHOTS = process.env.SHOTS || '/tmp/shots';
(async () => {
  let fails = 0;
  const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  require('fs').mkdirSync(SHOTS, { recursive: true });
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: 'admin@onyxrenders.com', password: 'Onyx@Admin2026' }) })).json();
  check('owner can sign in', !!login.token);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/admin/website`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForSelector('[data-website-form]', { timeout: 120000 });
  check('editor lists the 5 groups', (await p.locator('[data-website-group]').count()) === 5);
  check('menu has Website → Home page', await p.locator('a[href="/admin/website"]').count() > 0);
  await p.fill('#w-v6-nightHero-headline-0', 'Your home, rendered');
  await p.fill('#w-v6-pricing-calculator-interior', '40000');
  await p.screenshot({ path: `${SHOTS}/p15-editor.jpg`, quality: 70, type: 'jpeg' });
  await p.click('[data-website-save]');
  await p.waitForSelector('text=Saved.', { timeout: 15000 });
  check('saved', true);
  const vals = (await (await fetch(API + '/api/site-content')).json()).values;
  check('API has the new heading + price', vals['v6.nightHero.headline.0'] === 'Your home, rendered' && vals['v6.pricing.calculator.interior'] === 40000);
  await new Promise((r) => setTimeout(r, 1000));
  const site = await ctx.newPage();
  await site.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await site.waitForTimeout(3000);
  const h1 = await site.textContent('h1');
  check('website shows the new heading', h1.includes('Your home, rendered'), h1);
  check('calculator uses the new price', (await site.textContent('[data-calc="interior"]')).includes('40,000'));
  // back to the original
  const r = await fetch(API + '/api/admin/site-content', { method: 'PUT', headers: { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ values: {} }) });
  check('reset to original', r.status === 200);
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
