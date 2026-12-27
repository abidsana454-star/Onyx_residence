// Home hero: new building photo, animated smog bottom-left/right, ONYX RESIDENCES clearly readable (centre kept clear)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch();
  for (const [name, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 180000 });
    await p.waitForTimeout(3000);
    const hero = await p.evaluate(() => {
      const img = document.querySelector('[data-hero] img');
      return { src: img?.currentSrc || '', loaded: !!img && img.complete && img.naturalWidth > 0, h1: document.querySelector('[data-hero] h1')?.innerText.replace(/\s+/g, ' ').trim() };
    });
    check(`${name}: hero photo loaded`, hero.loaded && /onyx-hero/.test(hero.src), hero.src);
    check(`${name}: title reads ONYX RESIDENCES`, hero.h1 === 'ONYX RESIDENCES', hero.h1);
    // smog = soft sprites moved by CSS only (GPU) — check where they are and that they move
    const smog = async () => p.$$eval('[data-smog] [data-puff]', (all) => {
      const els = all.filter((e) => getComputedStyle(e).display !== 'none');
      const W = innerWidth;
      const h1 = document.querySelector('[data-hero] h1').getBoundingClientRect();
      const cx = W / 2, cy = h1.top + h1.height / 2;
      return els.map((e) => {
        const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
        return { side: e.getAttribute('data-puff'), left: r.left / W, right: r.right / W, covers: r.left < cx && r.right > cx && r.top < cy && r.bottom > cy, t: cs.transform, o: Number(cs.opacity), anim: e.getAnimations().length };
      });
    });
    const a = await smog(); await p.waitForTimeout(1500); const c = await smog();
    const L = a.filter((x) => x.side === 'l'), R = a.filter((x) => x.side === 'r');
    check(`${name}: smog bottom-left and bottom-right`, L.length >= 3 && R.length >= 3 && L.every((x) => x.right < 0.5) && R.every((x) => x.left > 0.5), `L ${L.length} R ${R.length}`);
    check(`${name}: centre stays clear for the title`, a.every((x) => !x.covers), a.filter((x) => x.covers).length + ' puffs over the centre');
    check(`${name}: smog is moving (CSS animation, no JS per frame)`, a.every((x) => x.anim > 0) && a.some((x, i) => x.t !== c[i].t), `${a.filter((x, i) => x.t !== c[i].t).length} moved`);
    check(`${name}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
