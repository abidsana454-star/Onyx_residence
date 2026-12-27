// Day 86: 👁 → locate on facade, for a unit in EVERY section
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
const VILLA = ['V', 'PA', 'PB', 'PC', 'PD', 'PE'];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  await p.goto(BASE + '/floor-plans', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-unit-card]', { timeout: 60000 });
  await p.click('button:has-text("More filters")');
  const sections = (await p.locator('#unit-filter-drawer p:text-is("Section") + div button').allTextContents()).map((s) => s.trim());
  console.log('sections:', sections.join(' '));
  for (const sec of sections) {
    await p.goto(`${BASE}/floor-plans?section=${sec}`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-unit-card]', { timeout: 60000 });
    const card = p.locator('[data-unit-card]').nth(1).or(p.locator('[data-unit-card]').first()).first();
    const code = await card.getAttribute('data-unit-card');
    await card.locator('button[aria-label^="Show"]').click();
    await p.waitForURL('**/masterplan**', { timeout: 20000 });
    const want = VILLA.includes(sec) ? 'Villa' : sec === 'T' ? 'Tower' : '3D Site';
    await p.waitForTimeout(want === '3D Site' ? 2500 : 3500);
    const tab = (await p.locator('[role=tab][aria-selected=true]').textContent().catch(() => '')).trim();
    let ok = tab === want, info = `tab ${tab}`;
    if (want !== '3D Site') {
      const poly = await p.locator(`g[data-selected][data-building="${sec}"]`).count();
      const row = await p.locator(`[data-unit-row="${code}"][aria-current]`).count();
      const deg = (await p.locator('text=/^\\d+°$/').first().textContent()).trim();
      ok = ok && poly > 0 && (sec === 'V' || row > 0); info += ` · floor shape on screen: ${poly > 0} · unit row highlighted: ${row > 0} · angle ${deg}`;
    } else {
      const panel = await p.locator(sec === "M" ? "text=/^Mansion$/" : `text="Building ${sec}"`).count();
      const chip = await p.locator(`text=/^${code.replace(/\./g, '\\.')} ·/`).count();
      ok = ok && panel > 0 && chip > 0; info += ` · building panel: ${panel > 0} · "Selected ${code}" chip: ${chip > 0}`;
    }
    check(`Section ${sec} — ${code}`, ok, info);
    if (sec === 'PC' || sec === 'T' || sec === 'C') await p.screenshot({ path: `${S}/day86-locate-${sec}.png` });
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await b.close();
})();
