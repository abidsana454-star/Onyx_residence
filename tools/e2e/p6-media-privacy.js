// P6 (new features): big-file upload, project 3D model with clickable units + plans, interior 360° tour, company privacy.
// Needs website (3000) + backend (4000) running in memory mode. Test files: TEST_ASSETS=<folder with onyx-test-tower.glb, lounge.jpg, kitchen.jpg>
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const ASSETS = process.env.TEST_ASSETS || path.join(__dirname, 'assets');
const SHOTS = process.env.SHOTS || '';
const EMAIL = process.env.ADMIN_EMAIL || 'admin@onyxrenders.com';
const PASS = process.env.ADMIN_PASSWORD || 'Onyx@Admin2026';

(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const shot = async (p, name) => SHOTS && p.screenshot({ path: path.join(SHOTS, name) });
  const post = async (url, body, token) => fetch(API + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

  const login = await (await post('/api/auth/login', { email: EMAIL, password: PASS })).json();
  check('admin login', !!login.token);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  await ctx.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));

  /* ---------- 1. big file upload: 3D model ---------- */
  await p.goto(`${BASE}/projects/aurelia`, { waitUntil: 'networkidle', timeout: 180000 });
  await p.waitForSelector('[data-media-panel]', { timeout: 60000 });
  await p.setInputFiles('[data-model-input]', path.join(ASSETS, 'onyx-test-tower.glb'));
  const sawProgress = await p.waitForSelector('[data-upload-progress]', { timeout: 15000 }).then(() => true).catch(() => false);
  check('upload shows a progress bar (parts, speed, time left)', sawProgress);
  if (sawProgress && SHOTS) await p.locator('[data-media-panel]').screenshot({ path: path.join(SHOTS, 'p6-upload-progress.png') });
  await p.waitForSelector('[data-live-model]', { timeout: 180000 });
  const match = await p.getAttribute('[data-unit-match]', 'data-unit-match');
  check('model uploaded (26 MB, 4 parts) and its units matched to the unit list', /^[1-9]\d*\//.test(match || ''), match);

  /* ---------- 2. interior 360° rooms + door arrow ---------- */
  await p.setInputFiles('[data-pano-input]', [path.join(ASSETS, 'lounge.jpg'), path.join(ASSETS, 'kitchen.jpg')]);
  await p.waitForFunction(() => document.querySelectorAll('[data-room-row]').length === 2, null, { timeout: 60000 });
  check('two 360° rooms uploaded, names from the file names', (await p.$$eval('[data-room-row]', (r) => r.map((x) => x.getAttribute('data-room-row')))).join(',') === 'Lounge,Kitchen');
  await p.locator('[data-media-panel]').scrollIntoViewIfNeeded();
  if (SHOTS) await p.locator('[data-media-panel]').screenshot({ path: path.join(SHOTS, 'p6-media-panel.png') });
  await p.click('[data-room-row="Lounge"] button[title="Place arrows to other rooms"]');
  await p.waitForSelector('[data-doors-editor] [data-pano-viewer] canvas');
  await p.waitForTimeout(1500);
  const box = await p.locator('[data-doors-editor] [data-pano-viewer]').boundingBox();
  await p.mouse.click(box.x + box.width * 0.75, box.y + box.height * 0.5);
  await p.waitForSelector('[data-door-pending]');
  await p.click('[data-door-pending] button:has-text("Kitchen")');
  await shot(p, 'p6-doors-editor.png');
  await p.click('[data-doors-save]');
  await p.waitForSelector('[data-doors-editor]', { state: 'detached' });
  await p.waitForFunction(() => document.querySelector('[data-room-row="Lounge"] button[title="Place arrows to other rooms"]')?.textContent?.trim() === '1');
  check('door arrow Lounge → Kitchen saved', true);

  /* ---------- 3. project 3D model: click a unit → plan; floor cut ---------- */
  await p.goto(`${BASE}/3d-model`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-model-page="project"]', { timeout: 30000 });
  await p.waitForFunction(() => Number(document.querySelector('[data-linked]')?.getAttribute('data-linked')) > 0, null, { timeout: 120000 });
  check('3D page shows the uploaded model with clickable units', Number(await p.getAttribute('[data-linked]', 'data-linked')) > 0, await p.getAttribute('[data-linked]', 'data-linked'));
  // clicking an object in the model picks that unit (any click on the building)
  await p.click('[data-floor="1"]');
  await p.waitForTimeout(500);
  const cv = await p.locator('[data-model-page] canvas').boundingBox();
  let clicked = null;
  outer: for (let fy = 0.5; fy <= 0.85; fy += 0.05) {
    for (const fx of [0.35, 0.45, 0.55, 0.65]) {
      await p.mouse.click(cv.x + cv.width * fx, cv.y + cv.height * fy);
      await p.waitForTimeout(400);
      clicked = await p.evaluate(() => document.querySelector('[data-model-unit]')?.getAttribute('data-model-unit') ?? null);
      if (clicked) break outer;
    }
  }
  check('clicking the building picks the unit under the mouse', /^A-1-0\d$/.test(clicked || ''), clicked);
  // choosing a unit in the Units list highlights it in 3D and opens its card with the plan
  await p.click('[data-floor="1"]');
  await p.locator('aside[aria-label="Units"] >> text=A.1.01').first().click();
  const picked = await p.waitForSelector('[data-model-unit="A-1-01"] [data-model-plan]', { timeout: 5000 }).then(() => 'A-1-01').catch(() => null);
  check('unit chosen in the list opens in the 3D card', picked === 'A-1-01', picked);
  check('the card shows the unit floor plan', (await p.$$('[data-model-plan] svg')).length > 0);
  check('the card offers the interior tour', (await p.$$('[data-model-unit] [data-interior-button]')).length === 1);
  await shot(p, 'p6-model-unit.png');
  await p.click('[data-floor="2"]');
  await p.waitForTimeout(600);
  await shot(p, 'p6-model-floor2.png');
  check('floor picker lists floors 1–4', (await p.$$eval('[data-floor]', (b) => b.map((x) => x.getAttribute('data-floor')))).join(',') === '1,2,3,4');

  /* ---------- 4. unit page: interior tour ---------- */
  await p.goto(`${BASE}/units/a-1-01`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-interior-button]', { timeout: 30000 });
  await p.click('[data-interior-button]');
  await p.waitForSelector('[data-interior-tour] [data-pano-viewer] canvas');
  await p.waitForTimeout(1500);
  check('tour opens in the Lounge', (await p.getAttribute('[data-interior-tour] [data-pano-viewer]', 'data-room')) === 'Lounge');
  await shot(p, 'p6-interior-lounge.png');
  // turn towards the door arrow, then walk through it
  const door = p.locator('[data-door="Kitchen"]');
  for (let i = 0; i < 12 && !(await door.isVisible()); i++) {
    const vb = await p.locator('[data-interior-tour] [data-pano-viewer]').boundingBox();
    await p.mouse.move(vb.x + vb.width * 0.6, vb.y + vb.height / 2);
    await p.mouse.down();
    await p.mouse.move(vb.x + vb.width * 0.4, vb.y + vb.height / 2, { steps: 5 });
    await p.mouse.up();
  }
  check('door arrow is visible in the picture', await door.isVisible());
  await door.click();
  await p.waitForFunction(() => document.querySelector('[data-interior-tour] [data-pano-viewer]')?.getAttribute('data-room') === 'Kitchen');
  check('walking through the arrow opens the Kitchen', true);
  await p.waitForTimeout(1200);
  await shot(p, 'p6-interior-kitchen.png');
  await p.keyboard.press('Escape');

  /* ---------- 5. privacy: company links ---------- */
  const stamp = Date.now().toString(36);
  const company = `Test Builders ${stamp}`;
  const reg = await (await post('/api/auth/register', { name: 'Owner', company, email: `owner-${stamp}@test.dev`, password: 'Strong#Pass123' })).json();
  const img = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
  await post('/api/admin/projects', { name: `Sky Villas ${stamp}`, image: img, floors: 3, visibility: 'PUBLIC', hotspots: [{ building: 'A', x: 30, y: 40 }] }, reg.token);
  await post('/api/admin/projects', { name: `Secret Plot ${stamp}`, image: img, floors: 3, visibility: 'PRIVATE', hotspots: [{ building: 'A', x: 50, y: 40 }] }, reg.token);
  const orgSlug = (await (await fetch(API + '/api/admin/org', { headers: { Authorization: `Bearer ${reg.token}` } })).json()).org.slug;

  const guest = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await guest.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const g = await guest.newPage();
  const lists = [];
  g.on('response', async (r) => { if (/\/api\/projects(\?|$)/.test(r.url())) lists.push(await r.json().catch(() => null)); });
  await g.goto(`${BASE}/c/${orgSlug}`);
  await g.waitForURL(/\/masterplan/, { timeout: 30000 });
  await g.waitForLoadState('networkidle');
  const names = (lists.at(-1)?.projects ?? []).map((x) => x.name);
  check('company link shows only that company\'s PUBLIC project', names.length === 1 && names[0] === `Sky Villas ${stamp}`, names.join(', '));
  check('…and never the private project or other companies', !names.some((n) => /Secret|Onyx/.test(n)));
  await g.goto(`${BASE}/c/no-such-company-${stamp}`);
  await g.waitForSelector('[data-company-link="missing"]');
  check('unknown company link → "Link not found"', true);
  const priv = await fetch(`${API}/api/projects/${encodeURIComponent(`secret-plot-${stamp}`)}/media`);
  check('private project media hidden from guests (404)', priv.status === 404);

  const owner = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await owner.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  await owner.addInitScript((t) => sessionStorage.setItem('onyx.session', t), reg.token);
  const o = await owner.newPage();
  await o.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
  await o.waitForSelector('[data-public-link]', { timeout: 30000 });
  check('owner sees their public link', (await o.textContent('[data-public-link]')).includes(`/c/${orgSlug}`));
  check('private project has a Private badge', (await o.$$('[data-private-badge]')).length === 1);
  const ownNames = await o.$$eval('main h2', (h) => h.map((x) => x.textContent));
  check('owner sees only their own company\'s projects (no Onyx demo)', ownNames.length === 2 && !ownNames.some((n) => /Masterplan|Onyx/.test(n || '')), ownNames.join(' | '));
  await shot(o, 'p6-public-link.png');

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
