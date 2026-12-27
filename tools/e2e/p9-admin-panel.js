// P7 admin panel (roadmap weeks 23–24): layout + roles, invites end to end, project settings, structure editor,
// audit log, units table + inline editing, Excel import (preview → confirm) + export, unit types.
// Needs website (3000) + backend (4000, memory mode). SHOTS=<folder> saves screenshots.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const ExcelJS = require(process.env.EXCELJS || path.join(__dirname, '../../backend/node_modules/exceljs'));
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const SHOTS = process.env.SHOTS || '';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const shot = (pg, n) => SHOTS && pg.screenshot({ path: path.join(SHOTS, `p9-${n}.png`) });
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: 'admin@onyxrenders.com', password: 'Onyx@Admin2026' }) })).json();
  check('admin login', !!login.token);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());

  /* ── admin layout ── */
  await p.goto(`${BASE}/admin`, { waitUntil: 'networkidle', timeout: 180000 });
  await p.waitForSelector('[data-overview-stats]');
  const navText = await p.locator('[data-admin-shell] nav[aria-label="Admin"]').first().innerText();
  check('sidebar shows super-admin menu', ['Units', 'Unit types', 'Import & export', 'Project settings', 'Structure', 'Organisations', 'Audit log', 'Team & invites'].every((x) => navText.includes(x)));
  await p.waitForFunction(() => document.querySelector('[data-overview-stats]')?.textContent?.includes('480'));
  check('overview shows unit counts', (await p.locator('[data-overview-stats]').innerText()).includes('480'));
  await shot(p, '01-overview');

  /* ── units table ── */
  await p.click('nav[aria-label="Admin"] >> text=Units');
  await p.waitForSelector('[data-unit-row]');
  check('units table: first page of 50', (await p.locator('[data-unit-row]').count()) === 50);
  check('pagination text', (await p.locator('[data-pagination]').innerText()).includes('of 480'));
  await p.fill('[data-units-search]', 'C.7.0');
  await p.waitForFunction(() => [...document.querySelectorAll('[data-unit-row]')].every((r) => r.getAttribute('data-unit-row').startsWith('C.7.0')) && document.querySelectorAll('[data-unit-row]').length === 8);
  check('search filters rows', (await p.locator('[data-unit-row]').count()) === 8);
  await p.click('[data-sort="price"]');
  await p.waitForTimeout(500);
  const prices = await p.$$eval('[data-unit-row] input[aria-label^="Price"]', (els) => els.map((e) => Number(e.value)).filter(Boolean));
  check('sort by price (high first)', prices.join() === [...prices].sort((a, b) => b - a).join(), prices.join(','));
  // inline edits
  await p.selectOption('[aria-label="Status of C.7.01"]', 'sold');
  await p.fill('[aria-label="Price of C.7.02"]', '0');
  check('invalid price is flagged', (await p.getAttribute('[aria-label="Price of C.7.02"]', 'aria-invalid')) === 'true');
  check('save disabled while invalid', await p.locator('[data-save]').isDisabled());
  await p.fill('[aria-label="Price of C.7.02"]', '1234000');
  await p.fill('[aria-label="Area of C.7.02"]', '77.5');
  await p.check('[aria-label="Select C.7.07"]'); await p.check('[aria-label="Select C.7.08"]');
  await p.click('[data-bulk-status="reserved"]');
  await shot(p, '02-units-editing');
  check('save bar counts 4 changes', (await p.locator('[data-save-bar]').innerText()).includes('4 unsaved'));
  await p.click('[data-save]');
  await p.waitForSelector('[data-save-bar] >> text=Saved 4 units');
  const pub = await (await fetch(`${API}/api/units`)).json();
  const u = (c) => pub.find((x) => x.code === c);
  check('public units show the edits', u('C.7.01').status === 'sold' && u('C.7.02').price === 1234000 && u('C.7.02').area === 77.5 && u('C.7.07').status === 'reserved' && u('C.7.08').status === 'reserved');
  await shot(p, '03-units-saved');
  // export from the table
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-export]')]);
  const exportFile = path.join(os.tmpdir(), 'p9-export.xlsx');
  await dl.saveAs(exportFile);
  check('Excel export downloads', /units-\d{4}-\d{2}-\d{2}\.xlsx$/.test(dl.suggestedFilename()), dl.suggestedFilename());

  /* ── Excel import: edit the export → preview → confirm ── */
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(exportFile);
  const ws = wb.worksheets[0];
  const header = ws.getRow(1).values.slice(1);
  const col = (n) => header.indexOf(n) + 1;
  check('export has 480 rows + header', ws.rowCount === 481);
  ws.getRow(2).getCell(col('price')).value = 999000;
  ws.addRow(['F.1.01', 'F', 1, 3, 101, 'available', 'SE', 8, 31000000, 'T3']);
  const editedFile = path.join(os.tmpdir(), 'p9-edited.xlsx'); await wb.xlsx.writeFile(editedFile);
  await p.click('nav[aria-label="Admin"] >> text=Import & export');
  await p.setInputFiles('[data-file-input]', editedFile);
  await p.click('[data-check]');
  await p.waitForSelector('[data-import-errors]');
  check('unknown section reported with row number', (await p.locator('[data-import-errors]').innerText()).includes('unknown building "F"'));
  await shot(p, '04-import-errors');
  const [rep] = await Promise.all([p.waitForEvent('download'), p.click('[data-error-report]')]);
  check('error report downloads as CSV', rep.suggestedFilename().endsWith('.csv'));
  await p.check('[data-create-sections]');
  await p.click('[data-check]');
  await p.waitForSelector('[data-preview-table]');
  const prevText = await p.locator('[data-preview]').innerText();
  check('preview: 1 new, 1 updated, new section F', /1\s*New units/.test(prevText) && /1\s*Updated/.test(prevText) && prevText.includes('New sections will be created: F'), prevText.slice(0, 120).replace(/\n/g, ' '));
  await shot(p, '05-import-preview');
  check('preview saved nothing', !(await (await fetch(`${API}/api/units`)).json()).some((x) => x.code === 'F.1.01'));
  await p.click('[data-confirm]');
  await p.waitForSelector('text=Import finished');
  const after = await (await fetch(`${API}/api/units`)).json();
  check('import confirmed: new unit + updated price', after.some((x) => x.code === 'F.1.01' && x.type === 'T3') && after.find((x) => x.code === 'A.1.01').price === 999000);
  await shot(p, '06-import-done');

  /* ── unit types ── */
  await p.click('nav[aria-label="Admin"] >> text=Unit types');
  await p.waitForSelector('[data-type="T2"]');
  await p.click('[data-add-type]');
  await p.fill('#t-code', 'PH'); await p.fill('#t-name', 'Penthouse'); await p.fill('#t-rooms', '5'); await p.fill('#t-bath', '4'); await p.fill('#t-area', '320');
  const plan = path.join(__dirname, '../../web/public/floor-plans/magnolia/unit-a.webp');
  if (fs.existsSync(plan)) await p.setInputFiles('[data-plan-input]', plan);
  await p.waitForTimeout(600);
  await shot(p, '07-type-editor');
  await p.click('[data-save-type]');
  await p.waitForSelector('[data-type="PH"]');
  check('unit type added with its plan', (await p.locator('[data-type="PH"]').innerText()).includes(fs.existsSync(plan) ? '1 plan' : '0 plans'));
  await shot(p, '08-unit-types');

  /* ── project settings ── */
  await p.click('nav[aria-label="Admin"] >> text=Project settings');
  await p.waitForSelector('[data-settings]');
  await p.fill('#c-mail', 'not-an-email');
  await p.click('[data-save]');
  await p.waitForSelector('text=Enter a valid e-mail address');
  check('settings validation shown', true);
  await p.fill('#c-mail', 'sales@onyx.pk'); await p.fill('#c-phone', '+92 300 1234567'); await p.fill('#c-addr', 'Gulberg III, Lahore');
  await p.selectOption('[data-currency]', 'USD');
  await p.click('[data-lang="ur"]');
  await p.click('[data-switch]');
  await shot(p, '09-settings');
  await p.click('[data-save]');
  await p.waitForSelector('text=Settings saved');
  check('show-price off hides prices on the public site', (await (await fetch(`${API}/api/units`)).json()).every((x) => x.price === null));
  await p.click('[data-switch]'); await p.click('[data-save]'); await p.waitForSelector('text=Settings saved');

  /* ── structure editor ── */
  await p.click('nav[aria-label="Admin"] >> text=Structure');
  await p.waitForSelector('[data-section="A"]');
  check('section with units cannot be removed', await p.locator('[aria-label="Remove section A"]').isDisabled());
  await p.click('[data-add-section]');
  await p.waitForSelector('[data-section="G"]');
  await p.click('[data-add-floor]');
  await p.click('[aria-label="Move G up"]');
  await shot(p, '10-structure');
  await p.click('[data-save]');
  await p.waitForSelector('text=Structure saved');
  const st = await (await fetch(`${API}/api/admin/projects/ar-project/structure`, { headers: { Authorization: `Bearer ${login.token}` } })).json();
  const names = st.sections.map((s) => s.name);
  const gF = st.sections.find((s) => s.name === 'G'), lastF = st.sections[st.sections.length - 1];
  check('structure saved in the new order', names.indexOf('G') === names.length - 2 && gF.floors.length === lastF.floors.length + 1, names.join(','));

  /* ── team invite → accept in a fresh browser ── */
  await p.click('nav[aria-label="Admin"] >> text=Team & invites');
  await p.fill('[data-member-form="invite"] input[type=email]', 'agent.sara@onyx.pk');
  await p.locator('[data-member-form="invite"] label', { hasText: 'Sales agent' }).click();
  await p.click('[data-member-form="invite"] button[type=submit]');
  await p.waitForSelector('[data-invite-link]');
  const link = await p.inputValue('[data-invite-link]');
  check('invite link created', /\/invite\/[A-Za-z0-9_-]{40,}$/.test(link));
  await p.waitForSelector('[data-invite="agent.sara@onyx.pk"]');
  await shot(p, '11-team-invite');
  const guest = await b.newContext({ viewport: { width: 1280, height: 860 } });
  const g = await guest.newPage();
  await g.goto(link.replace(/^https?:\/\/[^/]+/, BASE), { waitUntil: 'networkidle' });
  await g.waitForSelector('[data-accept-invite]');
  await g.fill('#inv-name', 'Sara Agent'); await g.fill('#inv-pass', 'agent-password-1');
  await shot(g, '12-accept-invite');
  await g.click('[data-accept-invite] button[type=submit]');
  await g.waitForURL(/\/admin$/);
  await g.waitForSelector('[data-overview-stats]');
  const agentNav = await g.locator('nav[aria-label="Admin"]').first().innerText();
  check('agent signed in; menu limited by role', agentNav.includes('Units') && agentNav.includes('Leads') && !agentNav.includes('Unit types') && !agentNav.includes('Audit log'));
  await g.goto(`${BASE}/admin/units`, { waitUntil: 'networkidle' });
  await g.waitForSelector('[data-unit-row]');
  check('agent sees units read-only', (await g.locator('[data-unit-row] input').count()) === 0);
  await g.goto(`${BASE}/admin/audit`, { waitUntil: 'networkidle' });
  check('agent gets a clear message on admin-only pages', await g.locator("text=This page isn't available for your role").isVisible());
  await guest.close();

  /* ── organisations ── */
  await p.click('nav[aria-label="Admin"] >> text=Organisations');
  await p.fill('#o-name', 'Bahria Homes'); await p.fill('#o-mail', 'owner@bahria.pk');
  await p.click('[data-create-org]');
  await p.waitForSelector('[data-org="bahria-homes"]');
  check('organisation created + first-admin invite', (await p.locator('[data-org="bahria-homes"]').innerText()).includes('1 pending') && (await p.locator('[data-invite-link]').count()) === 1);
  await shot(p, '13-organisations');

  /* ── audit log ── */
  await p.click('nav[aria-label="Admin"] >> text=Audit log');
  await p.waitForSelector('[data-audit-entry]');
  const audit = await p.locator('[data-audit]').innerText();
  check('audit log: unit edit with before → after', /C\.7\.01 status: \w+ → sold/.test(audit));
  for (const s of ['Excel import', 'Penthouse', 'Project settings', 'Structure edited', 'Invite sent', 'Invite accepted', 'Organisation created']) check(`audit log: ${s}`, audit.includes(s));
  await p.selectOption('[data-audit-action]', 'units.import');
  await p.waitForFunction(() => [...document.querySelectorAll('[data-audit-entry]')].every((e) => e.getAttribute('data-audit-entry') === 'units.import'));
  check('audit filter by action', (await p.locator('[data-audit-entry]').count()) >= 1);
  await p.selectOption('[data-audit-action]', '');
  await p.waitForTimeout(500);
  await shot(p, '14-audit');

  /* ── mobile: top bar + drawer ── */
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const mp = await m.newPage();
  await mp.goto(`${BASE}/admin/units`, { waitUntil: 'networkidle' });
  await mp.waitForSelector('[data-unit-row]');
  await shot(mp, '15-mobile-units');
  await mp.click('[data-admin-menu]');
  await mp.waitForSelector('[role=dialog][aria-label="Admin menu"]');
  await mp.waitForTimeout(700);
  await shot(mp, '16-mobile-menu');
  check('mobile drawer menu opens', await mp.locator('[role=dialog][aria-label="Admin menu"] >> text=Structure').isVisible());
  await m.close();

  check('no page errors', errors.length === 0, errors.join(' | '));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
