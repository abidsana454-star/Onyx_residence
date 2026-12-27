// Home page (client request Dec 2026, "pro level" like interactive archviz sites): cinematic hero with drifting
// demo renders + numbers, the apartment filter over the render, and the features section that switches pictures.
// Desktop + phone. Demo renders only — no client files on the public page.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch();
  for (const [name, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const srcs = []; p.on('request', (r) => r.resourceType() === 'image' && srcs.push(r.url()));
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 180000 });
    await p.waitForTimeout(2500);
    const hero = await p.evaluate(() => {
      const img = document.querySelector('[data-cinematic-hero] img');
      return { loaded: !!img && img.complete && img.naturalWidth > 0, drift: img ? getComputedStyle(img).animationName : '', h1: document.querySelector('[data-cinematic-hero] h1')?.textContent.trim(), stats: document.querySelectorAll('[data-hero-stats] > div').length, slides: document.querySelectorAll('[data-cinematic-hero] [role=tab]').length };
    });
    check(`${name}: hero picture loaded and drifting`, hero.loaded && hero.drift.includes('heroDrift'), hero.drift);
    check(`${name}: title + 3 numbers + slide markers`, !!hero.h1 && hero.stats === 3 && hero.slides === 3, JSON.stringify(hero));
    check(`${name}: no client files on the public home page`, !srcs.some((u) => /\/projects\/magnolia\/|\/renders\/villa\/(gallery|arrival|dining|foyer)/.test(u)), srcs.filter((u) => /\/projects\/magnolia\/|\/renders\/villa\/(gallery|arrival|dining|foyer)/.test(u)).slice(0, 3).join(' '));
    // apartments
    await p.evaluate(() => document.getElementById('apartments')?.scrollIntoView());
    await p.waitForTimeout(800);
    const before = Number((await p.locator('[data-picker-count]').textContent()).match(/\d+/)[0]);
    await p.click('[data-rooms="2"]');
    const after = Number((await p.locator('[data-picker-count]').textContent()).match(/\d+/)[0]);
    check(`${name}: rooms filter narrows the list`, after > 0 && after < before, `${before} → ${after}`);
    await p.locator('[data-picker-unit]').first().click();
    check(`${name}: picked home shows its card`, await p.locator('[data-picker-card]').isVisible());
    // features
    await p.evaluate(() => document.getElementById('features')?.scrollIntoView());
    await p.waitForTimeout(600);
    await p.locator('[data-feature]').nth(3).click();
    await p.waitForTimeout(400);
    check(`${name}: feature switches the picture + card`, (await p.locator('[data-feature-card]').textContent()).includes('04 /'), await p.locator('[data-feature-card]').textContent());
    check(`${name}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
