// Day 85: favourites survive refresh (and sign-in), favourites page, header counter
// usage: node day85-favorites.js <customProjectId> [screenshotDir]
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const [PID, S = '.'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('aurelia.favorites') || '[]').length);
  const counter = async () => Number(await p.locator('header [data-fav-count]').getAttribute('data-fav-count'));
  const heart = (i) => p.locator('[data-unit-card]').nth(i).locator('button').nth(1);

  await p.goto(BASE + '/floor-plans', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-unit-card]', { timeout: 60000 });
  await heart(0).click(); await heart(1).click(); await p.waitForTimeout(300);
  check('Header counter counts saved units', (await counter()) === 2, String(await counter()));
  await p.evaluate((pid) => localStorage.setItem('aurelia.activeProject', JSON.stringify(pid)), PID);
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-unit-card]', { timeout: 60000 });
  await heart(0).click(); await p.waitForTimeout(300);
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-unit-card]', { timeout: 60000 }); await p.waitForTimeout(1500);
  check('Favourites survive page refresh', (await saved()) === 3 && (await counter()) === 3, `${await saved()} saved, counter ${await counter()}`);

  await p.click('header a[href="/favorites"]'); await p.waitForURL('**/favorites'); await p.waitForTimeout(2500);
  const groups = await p.locator('[data-fav-group]').count(); const cards = await p.locator('[data-fav-group] [data-unit-card]').count();
  check('Favourites page lists all saved units, grouped by project', groups === 2 && cards === 3, `${groups} groups, ${cards} cards`);
  await p.screenshot({ path: `${S}/day85-favorites-page.png` });

  // a second tab follows changes
  const p2 = await ctx.newPage(); await p2.goto(BASE + '/favorites', { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(3500);
  await p.locator('[data-fav-group] [data-unit-card]').first().locator('button').nth(1).click(); await p.waitForTimeout(800);
  check('Remove on the page updates the counter', (await counter()) === 2 && (await p.locator('[data-fav-group] [data-unit-card]').count()) === 2);
  check('Other tab follows (same browser)', (await p2.locator('[data-fav-group] [data-unit-card]').count()) === 2, String(await p2.locator('[data-fav-group] [data-unit-card]').count()));
  await p2.close();

  // sign in as another company: their project list differs, favourites must NOT be deleted
  await p.goto(BASE + '/signup', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3000);
  await p.fill('#su-name', 'Sara Malik'); await p.fill('#su-company', 'Malik Estates'); await p.fill('#su-email', `sara${Date.now()}@malik.pk`); await p.fill('#su-password', 'MalikSecret01');
  await p.click('button[type=submit]'); await p.waitForURL('**/projects/new'); await p.waitForTimeout(4000);
  check('Sign-in as another company keeps every favourite', (await saved()) === 2, `${await saved()} saved`);
  await p.goto(BASE + '/favorites', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3500);
  const note = (await p.textContent('body')).includes('not shown right now');
  check('Hidden favourites are explained, not lost', note);

  p.on('dialog', (d) => d.accept());
  await p.click('button:has-text("Clear all")'); await p.waitForTimeout(600);
  check('Clear all → empty state', (await saved()) === 0 && (await p.locator('[role=status]').textContent()).includes('No favourites yet'));
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await b.close();
})();
