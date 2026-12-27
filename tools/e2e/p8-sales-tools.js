// P8 sales tools for Magnolia Trace: prices & status admin, clickable homes in 3D, site-visit booking, brochure + compare.
// Needs website (3000) + backend (4000, memory mode). SHOTS=<folder> saves screenshots.
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const SHOTS = process.env.SHOTS || '';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const shot = (pg, n) => SHOTS && pg.screenshot({ path: path.join(SHOTS, `p8-${n}.png`) });
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL || 'admin@onyxrenders.com', password: process.env.ADMIN_PASSWORD || 'Onyx@Admin2026' }) })).json();
  check('admin login', !!login.token);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));

  /* 1 · prices & status */
  await p.goto(`${BASE}/admin/prices`, { waitUntil: 'networkidle', timeout: 180000 });
  await p.waitForSelector('[data-price-row="27"]');
  check('prices page lists 65 homes', (await p.locator('[data-price-row]').count()) === 65);
  await p.selectOption('[aria-label="Status of home 27"]', 'reserved');
  await p.fill('[aria-label="Price of home 27"]', '245000');
  await p.selectOption('[aria-label="Status of home 1"]', 'sold');
  await p.check('[aria-label="Select home 2"]'); await p.check('[aria-label="Select home 3"]');
  await p.locator('[data-bulk] button', { hasText: 'sold' }).click();
  await shot(p, 'prices-edit');
  await p.click('[data-save]');
  await p.waitForSelector('[data-save-bar] >> text=Saved 4 homes', { timeout: 10000 });
  const ov = (await (await fetch(`${API}/api/projects/magnolia-trace/unit-overrides`)).json()).overrides;
  check('saved in the backend', ov['G.1.27']?.status === 'reserved' && ov['G.1.27']?.price === 245000 && ov['A.1.01']?.status === 'sold' && ov['A.1.03']?.status === 'sold', JSON.stringify(ov['G.1.27']));
  await shot(p, 'prices-saved');

  /* app follows: masterplan colours */
  await p.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: 'Open Magnolia Trace' }).click();
  await p.waitForSelector('[data-magnolia-masterplan] [data-home="27"]');
  await p.waitForTimeout(800);
  const fill27 = await p.getAttribute('[data-home="27"] polygon', 'fill');
  const fill1 = await p.getAttribute('[data-home="1"] polygon', 'fill');
  check('masterplan: home 27 reserved, home 1 sold', fill27.includes('reserved') && fill1.includes('sold'), `${fill27} / ${fill1}`);

  /* 2 · clickable homes in 3D */
  await p.goto(`${BASE}/3d-model`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => /65 units clickable/.test(document.body.innerText), null, { timeout: 120000 });
  check('3D: "65 units clickable"', true);
  await p.waitForTimeout(15000);
  const c = await p.$('canvas'); const bb = await c.boundingBox(); let picked = null;
  for (const [fx, fy] of [[0.5, 0.45], [0.55, 0.5], [0.45, 0.5], [0.6, 0.55], [0.5, 0.6], [0.4, 0.4]]) {
    await p.mouse.click(bb.x + bb.width * fx, bb.y + bb.height * fy); await p.waitForTimeout(2500);
    picked = await p.evaluate(() => { const t = document.body.innerText.match(/\n([A-O]\.1\.\d\d)\n/); return t ? t[1] : null; });
    if (picked) break;
  }
  check('3D: clicking a building opens its home', !!picked, picked ?? '');
  await shot(p, '3d-pick');

  /* 3 · site visit booking (client page) */
  const pub = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await pub.goto(`${BASE}/magnolia-trace?home=27`, { waitUntil: 'networkidle' });
  await pub.waitForSelector('[data-unit-detail="27"]');
  check('client page: price shown for home 27', /\$245,000/.test(await pub.textContent('[data-unit-detail="27"]')));
  await pub.click('[data-book-visit]');
  const dlg = pub.locator('[role="dialog"][aria-label="Book a site visit"]');
  await dlg.locator('input[autocomplete="name"]').fill('Sara Khan');
  await dlg.locator('input[autocomplete="tel"]').fill('+1 318 555 0142');
  const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  await dlg.locator('[data-visit-date]').fill(day);
  await dlg.locator('[data-slot="12:00 – 15:00"]').click();
  await pub.waitForTimeout(2600); // anti-spam: forms sent faster than 2.5 s are refused
  await shot(pub, 'visit-form');
  await dlg.locator('[data-visit-submit]').click();
  await pub.waitForSelector('[data-visit-done]', { timeout: 10000 });
  check('visit request sent', true);
  await shot(pub, 'visit-done');
  const leads = await (await fetch(`${API}/api/admin/leads`, { headers: { Authorization: `Bearer ${login.token}`, Origin: BASE } })).json();
  const lead = (leads.leads ?? leads.items ?? leads).find?.((l) => l.source === 'site-visit');
  check('lead in the inbox: site-visit, home 27, time slot', !!lead && /SITE VISIT REQUEST/.test(lead.message) && /12:00 – 15:00/.test(lead.message) && lead.unitCode === 'G.1.27', lead ? `${lead.unitCode} · ${lead.message.slice(0, 90)}` : JSON.stringify(leads).slice(0, 120));
  await pub.keyboard.press('Escape');

  /* 4 · compare + brochure */
  await pub.click('[data-compare-toggle]');
  await pub.getByRole('button', { name: 'Next home' }).click();
  await pub.waitForSelector('[data-unit-detail="28"]');
  await pub.click('[data-compare-toggle]');
  await pub.click('[data-compare-open]');
  await pub.waitForSelector('[data-compare-table]');
  const cols = await pub.locator('[data-compare-table] thead th').count();
  check('compare: 2 homes side by side', cols === 3, `${cols - 1} homes`);
  await shot(pub, 'compare');
  await pub.goto(`${BASE}/magnolia-trace/brochure/27`, { waitUntil: 'networkidle' });
  await pub.waitForSelector('[data-brochure="27"] article');
  const txt = await pub.textContent('[data-brochure="27"] article');
  check('brochure: home 27, Plan B, price, total sq ft', /Home 27/.test(txt) && /Plan B/.test(txt) && /\$245,000/.test(txt) && /1,489 sq ft/.test(txt));
  await shot(pub, 'brochure');
  const pdf = await pub.pdf({ format: 'A4', printBackground: true, path: SHOTS ? path.join(SHOTS, 'p8-brochure-home-27.pdf') : undefined });
  check('brochure prints to a 1-page A4 PDF', pdf.length > 20000 && (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length === 1, `${Math.round(pdf.length / 1024)} KB`);

  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
