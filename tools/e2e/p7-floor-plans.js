// P7: a project's GLB + its floor plans (PDF / images) uploaded in the editor, shown on the 3D page.
// Needs website (3000) + backend (4000) in memory mode. PLAN_ASSETS=<folder with a .glb, Unit_A-floor-plan.png, Unit_B-floor-plan.png, Plan_A-construction.pdf>
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const A = process.env.PLAN_ASSETS || '/tmp/planassets';
const SHOTS = process.env.SHOTS || '';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL || 'admin@onyxrenders.com', password: process.env.ADMIN_PASSWORD || 'Onyx@Admin2026' }) })).json();
  check('admin login', !!login.token);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  await ctx.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));

  await p.goto(`${BASE}/projects/aurelia`, { waitUntil: 'networkidle', timeout: 180000 });
  await p.waitForSelector('[data-plans-section]', { timeout: 60000 });
  const glb = fs.readdirSync(A).find((f) => f.endsWith('.glb'));
  await p.setInputFiles('[data-model-input]', path.join(A, glb));
  await p.waitForSelector('[data-live-model]', { timeout: 180000 });
  check('GLB uploaded', true, glb);

  await p.setInputFiles('[data-plan-input]', ['Unit_A-floor-plan.png', 'Unit_B-floor-plan.png', 'Plan_A-construction.pdf'].map((f) => path.join(A, f)));
  await p.waitForFunction(() => document.querySelectorAll('[data-plan-row]').length === 3, null, { timeout: 120000 });
  const rows = await p.$$eval('[data-plan-row]', (r) => r.map((x) => x.getAttribute('data-plan-row')));
  check('3 plans uploaded, names from the file names', rows.join('|') === 'Unit A Floor Plan|Unit B Floor Plan|Plan A Construction', rows.join('|'));
  const tags = await p.$$eval('[data-plan-for]', (r) => r.map((x) => x.value));
  check('plan letter read from the file name → "For units"', tags.join('|') === 'A|B|A', tags.join('|'));
  // rename + retag one plan
  const title = p.locator('[data-plan-row="Unit B Floor Plan"] input[aria-label="Plan name"]');
  await title.fill('Plan B — 2 bed'); await title.blur();
  await p.waitForSelector('[data-plan-row="Plan B — 2 bed"]', { timeout: 10000 });
  check('plan renamed', true);
  if (SHOTS) { await p.locator('[data-plans-section]').scrollIntoViewIfNeeded(); await p.locator('[data-media-panel]').screenshot({ path: path.join(SHOTS, 'p7-editor-plans.png') }); }

  const SLUG = process.env.SLUG || 'aurelia-residences';
  const media = await (await fetch(`${API}/api/projects/${SLUG}/media`, { headers: { Authorization: `Bearer ${login.token}` } })).json();
  check('public media lists the plans in order', media.plans.map((x) => x.title).join('|') === 'Unit A Floor Plan|Plan B — 2 bed|Plan A Construction');
  const pdf = await fetch(media.plans[2].url);
  check('PDF served for the in-page viewer (no frame block)', pdf.status === 200 && pdf.headers.get('content-type') === 'application/pdf' && !pdf.headers.get('x-frame-options'));

  await p.goto(`${BASE}/3d-model`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-model-page="project"]', { timeout: 60000 });
  await p.waitForSelector('[data-plans-button]', { timeout: 60000 });
  check('3D page: "Floor plans · 3" button', (await p.textContent('[data-plans-button]')).includes('3'));
  await p.$eval('[data-plans-button]', (el) => el.click());
  await p.waitForSelector('[data-plans-drawer] [data-plan-thumbs="3"]');
  await p.waitForTimeout(20000);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p7-3d-plans.png') });
  await p.$eval('[data-plan-open="Unit A Floor Plan"]', (el) => el.click());
  await p.waitForSelector('[data-plan-viewer] img');
  await p.waitForFunction(() => document.querySelector('[data-plan-viewer] img')?.naturalWidth > 0);
  check('image plan opens full screen', true);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p7-plan-viewer.png') });
  await p.keyboard.press('Escape');
  await p.$eval('[data-plan-open="Plan A Construction"]', (el) => el.click());
  check('PDF plan opens in the page viewer', await p.waitForSelector('[data-plan-viewer] iframe').then(() => true).catch(() => false));
  await p.keyboard.press('Escape');
  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
