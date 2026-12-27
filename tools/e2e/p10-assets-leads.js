// P7 weeks 25–27 in the browser: views manager (bulk frame upload, day/night, default, safe replace, cache), mask
// pipeline (ID image + colour list → fix code → save), plans + validation report, leads inbox (assign, note, export),
// branding preview, content per language (RTL), notifications, draft + private preview link, duplicate project.
// Needs website (3000) + backend (4000, memory mode). SHOTS=<folder> saves screenshots.
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const SHOTS = process.env.SHOTS || '';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'p10-'));

(async () => {
  let fails = 0;
  const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const shot = (pg, n) => SHOTS && pg.screenshot({ path: path.join(SHOTS, `p10-${n}.png`) });
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: 'admin@onyxrenders.com', password: 'Onyx@Admin2026' }) })).json();
  const H = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json', Origin: BASE };
  const apiGet = async (p) => (await fetch(API + p, { headers: H })).json();
  const projects = (await apiGet('/api/admin/projects')).projects;
  const P = projects[0];
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());

  // test images, drawn by the browser itself (no image library needed)
  await p.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 180000 }); // (the sign-in page streams a film, so it never goes network-idle)
  const draw = async (name, w, h, kind, i = 0) => {
    const data = await p.evaluate(({ w, h, kind, i }) => {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const g = c.getContext('2d');
      if (kind === 'frame') {
        const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, `hsl(${200 + i * 12} 40% 35%)`); grd.addColorStop(1, `hsl(${30 + i * 8} 50% 60%)`);
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        g.fillStyle = '#e8e2d6'; g.fillRect(w * 0.1, h * 0.35, w * 0.22, h * 0.45); g.fillRect(w * 0.4, h * 0.25, w * 0.22, h * 0.55); g.fillRect(w * 0.7, h * 0.4, w * 0.2, h * 0.4);
        g.fillStyle = '#fff'; g.font = `${Math.round(h / 10)}px sans-serif`; g.fillText(`frame ${i + 1}`, 12, h / 8);
      } else if (kind === 'id') {
        g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#FF0000'; g.fillRect(w * 0.1, h * 0.35, w * 0.22, h * 0.45);
        g.fillStyle = '#00FF00'; g.fillRect(w * 0.4, h * 0.25, w * 0.22, h * 0.55);
        g.fillStyle = '#0000FF'; g.fillRect(w * 0.7, h * 0.4, w * 0.2, h * 0.4);
      } else if (kind === 'plan') {
        g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#222'; g.lineWidth = 6; g.strokeRect(40, 40, w - 80, h - 80); g.beginPath(); g.moveTo(w / 2, 40); g.lineTo(w / 2, h - 200); g.stroke();
      } else {
        g.fillStyle = '#C9A227'; g.beginPath(); g.arc(w / 2, h / 2, w / 2.2, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `bold ${w / 3}px serif`; g.textAlign = 'center'; g.fillText('M', w / 2, h / 1.6);
      }
      return c.toDataURL('image/png').split(',')[1];
    }, { w, h, kind, i });
    const f = path.join(TMP, name);
    fs.writeFileSync(f, Buffer.from(data, 'base64'));
    return f;
  };
  const day = []; const night = [];
  for (let i = 0; i < 6; i++) day.push(await draw(`day_${String(i + 1).padStart(3, '0')}.png`, 640, 360, 'frame', i));
  for (let i = 0; i < 6; i++) night.push(await draw(`night_${String(i + 1).padStart(3, '0')}.png`, 640, 360, 'frame', i + 20));
  const wrong = await draw('wrong.png', 800, 600, 'frame', 3);
  const right = await draw('day_002_v2.png', 640, 360, 'frame', 9);
  const idImg = await draw('id-pass.png', 640, 360, 'id');
  const planA = await draw('T2.png', 1600, 1200, 'plan');
  const planB = await draw('A.1.01.png', 1400, 1000, 'plan');
  const logo = await draw('logo.png', 256, 256, 'logo');

  /* ── views manager ── */
  await p.goto(`${BASE}/admin/views`, { waitUntil: 'networkidle' });
  await p.fill('#v-label', 'Aerial test');
  await p.click('[data-new-view] button[type=submit]');
  await p.waitForSelector('[data-view="aerial-test"]');
  await p.setInputFiles('[data-frames-input]', day);
  await p.waitForSelector('text=6 day frames added', { timeout: 60000 });
  check('bulk upload: 6 day frames, in file-name order', (await p.locator('[data-frame]').count()) === 6);
  check('upload queue shows every file done', (await p.locator('[data-upload-item="done"]').count()) === 6);
  await p.click('[data-slot="night"]');
  await p.setInputFiles('[data-frames-input]', night);
  await p.waitForSelector('text=6 night frames added', { timeout: 60000 });
  await p.click('[data-slot="day"]');
  await shot(p, '01-views');
  // safe replace: wrong size refused, same size accepted
  await p.setInputFiles('[data-replace-input]', []).catch(() => {});
  await p.locator('[aria-label="Replace frame 2"]').click();
  await p.setInputFiles('[data-replace-input]', wrong);
  await p.waitForSelector('text=Export it at the same size');
  check('replace with a different size is refused', true);
  await p.locator('[aria-label="Replace frame 2"]').click();
  await p.setInputFiles('[data-replace-input]', right);
  await p.waitForSelector('text=Frame 2 replaced — masks kept', { timeout: 30000 });
  check('replace with the same size works', true);
  await p.click('[data-clear-cache]');
  await p.waitForSelector('text=Website cache cleared');
  check('clear cache', true);

  /* ── masks ── */
  await p.goto(`${BASE}/admin/masks`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-mask-preview] img');
  await p.click('summary:has-text("Colour list")');
  await p.fill('[data-legend]', '#FF0000, A.1.01\n#00FF00, A.1.02');
  await p.setInputFiles('[data-id-input]', idImg);
  await p.waitForSelector('text=Found 3 areas');
  check('pipeline finds 3 areas, 2 named from the colour list', (await p.locator('[data-polygon="A.1.01"]').count()) === 1 && (await p.locator('[data-polygon="A.1.02"]').count()) === 1);
  check('save blocked while an area has no unit', await p.locator('[data-save-masks]').isDisabled());
  await p.locator('[data-mask-preview] svg').click({ position: { x: 0.8 * (await p.locator('[data-mask-preview] svg').boundingBox()).width, y: 0.6 * (await p.locator('[data-mask-preview] svg').boundingBox()).height } });
  await p.locator('[data-region-code]:focus').fill('A.1.03');
  await shot(p, '02-masks');
  await p.click('[data-save-masks]');
  await p.waitForSelector('text=Saved 3 clickable unit areas');
  const pubViews = await (await fetch(`${API}/api/projects/${P.slug}/views`)).json();
  const v = pubViews.views.find((x) => x.key === 'aerial-test');
  check('public views: frames + 3 masks with unit codes', v && v.frames.day.length === 6 && v.frames.night.length === 6 && v.masks.length === 3 && v.masks.some((m) => m.code === 'A.1.03'));

  /* ── plans ── */
  await p.goto(`${BASE}/admin/plans`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-plans-report]');
  await p.setInputFiles('[data-plans-input]', planA);
  await p.waitForSelector('text=1 of 1 plans uploaded', { timeout: 30000 });
  await p.click('[data-plan-kind="key"]');
  await p.setInputFiles('[data-plans-input]', planB);
  await p.waitForSelector('text=1 of 1 key plans uploaded', { timeout: 30000 });
  await p.waitForFunction(() => document.querySelectorAll('[data-plan-row]').length === 2);
  const links = await p.$$eval('[data-plan-for]', (els) => els.map((e) => e.value));
  check('plans linked from their file names', links.includes('T2') && links.includes('A.1.01'), links.join(' | '));
  const report = await p.locator('[data-plans-report]').innerText();
  check('validation report shows plans + key plans', /1\s*floor plans/.test(report) && /1\s*key plans/.test(report));
  await shot(p, '03-plans');

  /* ── leads inbox ── */
  const agent = await (await fetch(`${API}/api/admin/users`, { method: 'POST', headers: H, body: JSON.stringify({ name: 'Agent Zara', email: `zara${Date.now()}@onyx.pk`, password: 'agent-password-1', role: 'SALES_AGENT' }) })).json();
  for (const n of ['Hamza Ali', 'Ayesha Noor']) await fetch(`${API}/api/projects/${P.slug}/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ name: n, phone: '0321 7654321', email: `${n.split(' ')[0].toLowerCase()}@mail.pk`, message: 'Is the 3-bed still available?', ts: Date.now() - 5000, website: '' }) });
  await p.goto(`${BASE}/admin/leads`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-lead="Hamza Ali"]');
  await p.fill('[data-lead-search]', 'ayesha');
  await p.waitForFunction(() => document.querySelectorAll('[data-lead]').length === 1);
  check('lead search', true);
  await p.fill('[data-lead-search]', '');
  await p.waitForFunction(() => document.querySelectorAll('[data-lead]').length >= 2);
  await p.waitForTimeout(400);
  await p.click('[data-lead="Hamza Ali"] td:first-child');
  await p.waitForSelector('[data-lead-drawer]');
  await p.selectOption('[data-drawer-assignee]', agent.user.id);
  await p.selectOption('[data-drawer-status]', 'CONTACTED');
  await p.fill('[data-note-form] textarea', 'Called — visit on Saturday 11:00');
  await p.click('[data-note-form] button[type=submit]');
  await p.waitForSelector('[data-notes] >> text=visit on Saturday');
  await shot(p, '04-lead-drawer');
  const lh = (await apiGet('/api/admin/leads?q=hamza')).leads[0];
  check('lead assigned, status changed, note saved', lh.assigneeName === 'Agent Zara' && lh.status === 'CONTACTED' && lh.noteCount === 1);
  await p.keyboard.press('Escape');
  const [csv] = await Promise.all([p.waitForEvent('download'), p.click('[data-export-csv]')]);
  check('lead export CSV', /^leads-\d{4}-\d{2}-\d{2}\.csv$/.test(csv.suggestedFilename()), csv.suggestedFilename());
  const [xlsx] = await Promise.all([p.waitForEvent('download'), p.click('[data-export-xlsx]')]);
  check('lead export Excel', xlsx.suggestedFilename().endsWith('.xlsx'));

  /* ── branding (live preview) ── */
  await p.goto(`${BASE}/admin/branding`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-branding-preview]');
  await p.fill('[data-color="primaryColor"]', '#1D3B2A');
  await p.setInputFiles('[data-file="logoUrl"]', logo);
  await p.waitForSelector('[data-branding-preview] img[alt="Logo"]');
  const headerBg = await p.$eval('[data-branding-preview] .bg-white > div', (e) => getComputedStyle(e).backgroundColor);
  check('preview follows the colour at once', headerBg === 'rgb(29, 59, 42)', headerBg);
  await p.selectOption('[data-font="heading"]', 'cormorant');
  await shot(p, '05-branding');
  await p.click('[data-save]');
  await p.waitForSelector('text=Branding saved');

  /* ── content per language ── */
  await fetch(`${API}/api/admin/projects/${P.id}/settings`, { method: 'PATCH', headers: H, body: JSON.stringify({ languages: ['en', 'ur'] }) });
  await p.goto(`${BASE}/admin/content`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-content-form]');
  await p.fill('#c-headline', 'Live above the city');
  await p.fill('#c-disclaimer', 'Renders are artist impressions.');
  await p.click('[data-lang-tab="ur"]');
  check('Urdu tab writes right-to-left', (await p.getAttribute('[data-content-form]', 'dir')) === 'rtl');
  await p.fill('#c-headline', 'شہر کے اوپر زندگی');
  await shot(p, '06-content');
  await p.click('[data-save]');
  await p.waitForSelector('text=Texts saved');

  /* ── notifications ── */
  await p.goto(`${BASE}/admin/notifications`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-member-list]');
  await p.locator('[data-member="admin@onyxrenders.com"]').check();
  await p.fill('[data-extra-emails]', 'sales@onyx.pk, not-an-email');
  await p.fill('[data-whatsapp]', '+92 300 1234567');
  await p.click('[data-save]');
  await p.waitForSelector('text=Not a valid e-mail');
  await p.fill('[data-extra-emails]', 'sales@onyx.pk');
  await p.click('[data-save]');
  await p.waitForSelector('text=Notification settings saved');
  await shot(p, '07-notifications');
  check('notifications saved', (await apiGet(`/api/admin/projects/${P.id}/notifications`)).notifications.emails[0] === 'sales@onyx.pk');

  /* ── draft + preview link + duplicate ── */
  await p.goto(`${BASE}/admin/settings`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-publishing]');
  await p.locator('[data-publishing] [data-switch]').click();
  await p.waitForSelector('text=Back to draft');
  check('draft hides the project from buyers', (await fetch(`${API}/api/projects/${P.slug}/profile`)).status === 404);
  await p.click('[data-make-preview]');
  await p.waitForSelector('[data-preview-link]');
  const link = await p.inputValue('[data-preview-link]');
  await shot(p, '08-publishing');
  const guest = await b.newContext({ viewport: { width: 1280, height: 860 } });
  const g = await guest.newPage();
  await g.goto(link, { waitUntil: 'networkidle' });
  await g.waitForSelector('[data-preview-page]');
  const gText = await g.locator('[data-preview-page]').innerText();
  check('preview link opens the draft with branding + texts', gText.includes('Private preview') && gText.includes('Live above the city') && gText.includes('Renders are artist impressions.'));
  await g.click('[data-preview-lang="ur"]');
  check('preview switches to Urdu (RTL)', (await g.getAttribute('[data-preview-page]', 'dir')) === 'rtl' && (await g.locator('h1').innerText()).includes('شہر'));
  await shot(g, '09-preview');
  await guest.close();
  await p.click('[data-duplicate]');
  await p.fill('[data-duplicate-form] input', 'Onyx Residences — Phase 2');
  await p.click('[data-duplicate-form] button[type=submit]');
  await p.waitForSelector('text=as a draft');
  check('duplicate project created', (await apiGet('/api/admin/projects')).projects.some((x) => x.name === 'Onyx Residences — Phase 2' && x.published === false));
  await p.locator('[data-publishing] [data-switch]').click();
  await p.waitForSelector('text=Published — buyers can see');

  /* ── audit ── */
  const log = (await apiGet('/api/admin/audit?limit=200')).entries.map((e) => e.action);
  for (const a of ['view.create', 'asset.replace', 'cache.clear', 'masks.update', 'lead.update', 'lead.note', 'leads.export', 'branding.update', 'content.update', 'notifications.update', 'project.unpublish', 'preview.link', 'project.duplicate', 'project.publish']) check(`audit: ${a}`, log.includes(a));

  check('no page errors', errors.length === 0, errors.join(' | '));
  await b.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
