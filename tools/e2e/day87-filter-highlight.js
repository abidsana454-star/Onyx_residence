// Day 87: units matching the filters are highlighted on the render, the rest dimmed
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('onyx.mpView.v2', 'villa'));
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  await p.goto(BASE + '/masterplan', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('g[data-floor]', { timeout: 60000 }); await p.waitForTimeout(1500);
  check('No filter → nothing dimmed', (await p.locator('svg[data-filter-dim]').count()) === 0 && (await p.locator('g[data-match]').count()) === 0);

  // filter: section PB only → only PB floors bright
  await p.goto(BASE + '/masterplan?section=PB', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('g[data-floor]', { timeout: 60000 }); await p.waitForTimeout(1500);
  const bright = await p.locator('g[data-match]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('data-building')))]);
  const dimmed = await p.locator('svg[data-filter-dim]').count();
  check('Section PB → only PB floors highlighted, rest dimmed', dimmed === 1 && bright.length === 1 && bright[0] === 'PB', `highlighted buildings: ${bright.join(',')}`);
  const note = (await p.locator('[data-match-note]').textContent()).trim();
  check('Note says how many units match', /\d+ matching units highlighted/.test(note), note);
  await p.screenshot({ path: `${S}/day87-section-PB.png` });

  // rotate: highlight follows every frame
  let allOk = true;
  for (let i = 0; i < 6; i++) {
    await p.click('button[aria-label="Rotate right"]'); await p.waitForTimeout(150);
    const bs = await p.locator('g[data-match]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('data-building')))]);
    if (bs.some((x) => x !== 'PB')) allOk = false;
  }
  check('Highlight stays correct while rotating', allOk);

  // change filter from the list → render updates live (rooms on top of section)
  const before = await p.locator('g[data-match]').count();
  await p.selectOption('select[aria-label="Floor"]', '7'); await p.waitForTimeout(500);
  const fl = await p.locator('g[data-match]').evaluateAll((els) => els.map((e) => e.getAttribute('data-building') + ':' + e.getAttribute('data-floor')));
  check('Adding "Floor 7" narrows the highlight live', fl.length >= 0 && fl.every((k) => k === 'PB:7') && fl.length < before, `${before} → ${fl.length} shapes (${[...new Set(fl)].join(',') || 'PB has no floor 7 in this frame'})`);
  await p.selectOption('select[aria-label="Floor"]', ''); await p.waitForTimeout(300);

  // a filter nothing matches in this render
  await p.goto(BASE + '/masterplan?section=A', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('g[data-floor]', { timeout: 60000 }); await p.waitForTimeout(1500);
  check('No match in this view → everything dimmed + note', (await p.locator('g[data-match]').count()) === 0 && /No unit in this view/.test(await p.locator('[data-match-note]').textContent()));

  // reset → dim removed
  await p.click('button:has-text("Reset all")'); await p.waitForTimeout(500);
  check('Reset all → render back to normal', (await p.locator('svg[data-filter-dim]').count()) === 0);

  // status filter: only floors with available units
  await p.goto(BASE + '/masterplan?status=sold&section=PA', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('g[data-floor]', { timeout: 60000 }); await p.waitForTimeout(1500);
  await p.screenshot({ path: `${S}/day87-sold-PA.png` });
  check('Status + section combine (sold in PA)', (await p.locator('g[data-match]').evaluateAll((els) => els.every((e) => e.getAttribute('data-building') === 'PA'))));
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await b.close();
})();
