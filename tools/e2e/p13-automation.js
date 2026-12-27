// P9 weeks 30–31 in the browser: picture sizes (WebP/AVIF on upload, srcset on the website), background jobs
// (list, progress, run again), storage cleanup (report → trash → restore), mask pipeline (ID images of all frames +
// legend → one click → QA report), PDF unit sheets (template, one unit, batch download) and data sync (CSV link →
// preview → sync now → units changed).
// Needs website (3000) + backend (4000, memory mode). Run p10-assets-leads.js first so the masterplan has views + frames.
// SHOTS=<folder> saves screenshots.
const { chromium } = require('playwright');
const http = require('http');
const path = require('path');
const sharp = require(path.join(__dirname, '../../backend/node_modules/sharp'));
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const SHOTS = process.env.SHOTS || '';

(async () => {
  let fails = 0;
  const seen = (loc, timeout = 10000) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false);
  const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; return ok; };
  const shot = (pg, n) => SHOTS && pg.screenshot({ path: path.join(SHOTS, `p13-${n}.png`), fullPage: true });
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: 'admin@onyxrenders.com', password: 'Onyx@Admin2026' }) })).json();
  const H = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json', Origin: BASE };
  const get = async (p) => (await fetch(API + p, { headers: H })).json();
  const projects = (await get('/api/admin/projects')).projects;
  const P = projects.find((x) => x.slug !== 'magnolia-trace') ?? projects[0];
  const views = (await get(`/api/admin/projects/${P.id}/views`)).views;
  const view = views.find((v) => v.frames.day.length) ?? views[0];
  if (!view) { console.log('FAIL  no camera view — run p10-assets-leads.js first'); process.exit(1); }
  const units = (await get(`/api/admin/projects/${P.id}/units?pageSize=50`)).items;

  // a tiny "Google Sheet" (CSV) on localhost for the data sync
  const csv = `code,status,price\n${units[0].code},sold,\n${units[1].code},reserved,7654321\nZZ.9.99,sold,\n`;
  const sheet = http.createServer((_q, r) => { r.writeHead(200, { 'Content-Type': 'text/csv' }); r.end(csv); }).listen(8095);

  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript((t) => { try { sessionStorage.setItem('onyx.session', t); } catch { /* */ } }, login.token);
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.evaluate((id) => localStorage.setItem('onyx.admin.project', id), P.id);

  /* ── nav ── */
  await p.goto(`${BASE}/admin/jobs`, { waitUntil: 'networkidle', timeout: 180000 });
  for (const l of ['Background jobs', 'Picture sizes', 'PDF unit sheets', 'Data sync', 'Storage cleanup', 'Mask pipeline']) check(`menu: ${l}`, await seen(p.locator(`nav a:has-text("${l}")`).first()));

  /* ── week 30: picture sizes ── */
  await p.goto(`${BASE}/admin/images`, { waitUntil: 'networkidle', timeout: 120000 });
  await p.waitForSelector('[data-images-page]', { timeout: 60000 });
  await p.click('button:has-text("Make missing sizes")');
  check('sizes queued', await seen(p.locator('text=/queued|already have/').first()));
  let ready = 0;
  for (let i = 0; i < 60 && !ready; i++) { await p.waitForTimeout(2000); ready = Number(await p.locator('[data-images-stat="Ready"] p').nth(1).textContent()); }
  check('pictures got WebP + AVIF sizes', ready > 0, `${ready} ready`);
  check('saving shown', /\d+%/.test(await p.locator('[data-images-stat="Saving"]').textContent()));
  check('size badges (AVIF)', await seen(p.locator('text=/AVIF ·/').first(), 15000));
  await shot(p, 'images');
  // the website uses them
  const site = await ctx.newPage();
  await site.goto(`${BASE}/admin/preview`, { waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
  const fr = (await get(`/api/projects/${P.slug}/views`).catch(() => null)) ?? null;
  const pub = await (await fetch(`${API}/api/sites/${P.slug}`, { headers: { Origin: BASE } })).json().catch(() => ({}));
  const anySizes = JSON.stringify(pub).includes('"avifSrcset"') || JSON.stringify(fr ?? {}).includes('"avifSrcset"');
  check('public frames carry srcset', anySizes);
  await site.close();
  // a size link is cached for a year
  const one = JSON.stringify(pub).match(/"src":"([^"]+\/v\/[^"]+)"/);
  if (one) {
    const r = await fetch(one[1].replace(/\\u0026/g, '&'));
    check('size link: immutable cache', (r.headers.get('cache-control') || '').includes('immutable'), r.headers.get('cache-control'));
  }

  /* ── week 30: jobs ── */
  await p.goto(`${BASE}/admin/jobs`, { waitUntil: 'networkidle' });
  check('jobs list shows finished picture jobs', await seen(p.locator('[data-job="done"]').first()));
  check('job counts', Number(await p.locator('[data-job-counts] button').nth(2).locator('p').nth(1).textContent()) > 0);
  await shot(p, 'jobs');

  /* ── week 31: mask pipeline ── */
  const colours = ['#e6194b', '#3cb44b', '#4363d8'];
  const legend = colours.map((c, i) => `${c},${units[i].code}`).join('\n') + '\n#f58231,NOPE.1.01\n';
  const idImg = async (blocks) => sharp({ create: { width: 320, height: 180, channels: 3, background: '#000000' } })
    .composite(await Promise.all(blocks.map(async ([c, x]) => ({ input: await sharp({ create: { width: 50, height: 50, channels: 3, background: c } }).png().toBuffer(), left: x, top: 60 })))).png().toBuffer();
  const fs = require('fs');
  const tmp = fs.mkdtempSync('/tmp/p13-');
  fs.writeFileSync(`${tmp}/ID_001.png`, await idImg([[colours[0], 20], [colours[1], 100], ['#f58231', 200]]));
  fs.writeFileSync(`${tmp}/ID_002.png`, await idImg([[colours[0], 20], [colours[2], 150]]));
  fs.writeFileSync(`${tmp}/legend.csv`, legend);
  await p.goto(`${BASE}/admin/mask-pipeline`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-mask-pipeline]', { timeout: 60000 });
  await p.selectOption('select[aria-label="Camera view"]', view.id);
  await p.setInputFiles('[data-idpass-input]', [`${tmp}/ID_001.png`, `${tmp}/ID_002.png`]);
  check('2 ID images saved', await seen(p.locator('text=2 ID image(s) saved').first()));
  await p.setInputFiles('input[accept=".csv,.txt"]', `${tmp}/legend.csv`);
  check('legend read', await seen(p.locator('text=legend.csv · 4 lines').first()));
  await p.click('[data-mask-build]');
  check('masks built', await seen(p.locator('text=/Masks built: \\d+ outlines/').first(), 30000));
  check('QA: unknown code shown', await seen(p.locator('[data-qa-frame="1"] >> text=NOPE.1.01').first()));
  const masks1 = (await get(`/api/admin/projects/${P.id}/views/${view.id}/masks?frame=0`)).masks;
  check('frame 1 has 2 outlines', masks1.length === 2, `${masks1.length}`);
  await shot(p, 'mask-pipeline');

  /* ── week 31: PDF sheets ── */
  await p.goto(`${BASE}/admin/pdf-sheets`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-pdf-page]', { timeout: 60000 });
  await p.selectOption('select >> nth=1', 'minimal').catch(() => {});
  await p.fill('input[maxlength="200"]', 'Prices and availability can change.');
  await p.click('button:has-text("Save")');
  check('template saved', await seen(p.locator('text=Template saved.').first()));
  const pdf1 = await fetch(`${API}/api/admin/projects/${P.id}/pdf/unit/${encodeURIComponent(units[0].code)}`, { headers: H });
  check('one-unit PDF', pdf1.status === 200 && (await pdf1.arrayBuffer()).byteLength > 1000);
  await p.click('[data-pdf-batch]');
  check('batch ready', await seen(p.locator('[data-pdf-download]'), 60000));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-pdf-download]')]);
  const file = await dl.path();
  check('batch PDF downloaded', fs.readFileSync(file).subarray(0, 4).toString() === '%PDF', dl.suggestedFilename());
  await shot(p, 'pdf');

  /* ── week 31: data sync ── */
  await p.goto(`${BASE}/admin/data-sync`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-sync-page]', { timeout: 60000 });
  await p.fill('[data-sync-url]', 'http://localhost:8095/units.csv');
  await p.check('[data-sync-enabled]');
  await p.click('button:has-text("Save")');
  check('sync settings saved', await seen(p.locator('text=/Saved — it will check/').first()));
  await p.click('[data-sync-test]');
  check('preview: 2 changes', await seen(p.locator('[data-sync-preview] >> text=2').first()) && (await p.locator('[data-sync-preview]').textContent()).includes('ZZ.9.99'));
  const before = (await get(`/api/admin/projects/${P.id}/units?pageSize=50`)).items.find((u) => u.code === units[0].code).status;
  check('preview changed nothing', before === units[0].status);
  await p.click('[data-sync-run]');
  check('sync done', await seen(p.locator('text=/Sync done: 2 unit/').first(), 30000));
  const after = (await get(`/api/admin/projects/${P.id}/units?pageSize=50`)).items;
  check('unit now sold', after.find((u) => u.code === units[0].code).status === 'sold');
  check('price updated', after.find((u) => u.code === units[1].code).price === 7654321);
  await shot(p, 'data-sync');

  /* ── week 30: storage cleanup ── */
  await p.goto(`${BASE}/admin/storage`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-cleanup-page]', { timeout: 60000 });
  await shot(p, 'storage');
  const items = p.locator('[data-cleanup-item]');
  const n = await items.count();
  if (n) {
    await items.first().check();
    await p.click('[data-cleanup-go]');
    check('moved to trash', await seen(p.locator('text=/Moved 1 file/').first(), 20000));
    check('trash lists it', await seen(p.locator('[data-trash-list] li').first()));
    await p.locator('[data-trash-list] button:has-text("Restore")').first().click();
    check('restored', await seen(p.locator('text=/^Restored /').first()));
  } else check('nothing unused (ok on a fresh store)', true);

  /* ── privacy: Magnolia's admin sees none of this ── */
  const bad = await fetch(`${API}/api/admin/projects/${P.id}/sync`, { headers: { ...H, Authorization: 'Bearer nope' } });
  check('no token → refused', bad.status === 401);

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  sheet.close();
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
