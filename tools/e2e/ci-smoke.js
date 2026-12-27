// CI smoke test (roadmap week 27 "End-to-end tests: login, import, status change, lead").
// Runs against the website (BASE, default :3000) + backend in memory mode (API, default :4000).
const { chromium } = require('playwright');
const ExcelJS = require('exceljs');
const os = require('os');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const SHOTS = process.env.SHOTS || '';
(async () => {
  let fails = 0;
  const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1360, height: 860 } });
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  const shot = (n) => SHOTS && p.screenshot({ path: path.join(SHOTS, `ci-${n}.png`) });
  try {
    /* 1 · login through the real form */
    await p.goto(`${BASE}/login?next=/admin`, { waitUntil: 'domcontentloaded', timeout: 180000 }); // the sign-in page streams a film → never network-idle
    await p.waitForSelector('input[type=email]');
    await p.fill('input[type=email]', 'admin@onyxrenders.com');
    await p.fill('input[type=password]', 'Onyx@Admin2026');
    await p.click('button[type=submit]');
    await p.waitForURL(/\/admin/, { timeout: 60000 });
    await p.waitForSelector('[data-overview-stats]');
    check('login → admin panel', true);
    const token = await p.evaluate(() => sessionStorage.getItem('onyx.session'));
    const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Origin: BASE };

    /* 2 · status change in the units table */
    await p.goto(`${BASE}/admin/units`, { waitUntil: 'networkidle' });
    await p.fill('[data-units-search]', 'A.2.0');
    await p.waitForFunction(() => document.querySelectorAll('[data-unit-row]').length === 8);
    const code = await p.getAttribute('[data-unit-row]:first-child', 'data-unit-row');
    const before = (await (await fetch(`${API}/api/units`)).json()).find((u) => u.code === code).status;
    const next = before === 'sold' ? 'available' : 'sold';
    await p.selectOption(`[aria-label="Status of ${code}"]`, next);
    await p.click('[data-save]');
    await p.waitForSelector('[data-save-bar] >> text=Saved 1 unit');
    check('status change reaches the public API', (await (await fetch(`${API}/api/units`)).json()).find((u) => u.code === code).status === next);
    await shot('units');

    /* 3 · Excel import: preview → confirm */
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Units');
    ws.addRow(['code', 'building', 'floor', 'rooms', 'area', 'status', 'orientation', 'terrace', 'price']);
    ws.addRow(['A.1.01', 'A', 1, 2, 77, 'available', 'S', 0, 22200000]);
    const file = path.join(os.tmpdir(), 'ci-import.xlsx');
    await wb.xlsx.writeFile(file);
    await p.goto(`${BASE}/admin/import`, { waitUntil: 'networkidle' });
    await p.setInputFiles('[data-file-input]', file);
    await p.click('[data-check]');
    await p.waitForSelector('[data-preview-table]');
    await p.click('[data-confirm]');
    await p.waitForSelector('text=Import finished');
    const a101 = (await (await fetch(`${API}/api/units`)).json()).find((u) => u.code === 'A.1.01');
    check('import updates the unit', a101.price === 22200000 && a101.area === 77);
    await shot('import');

    /* 4 · a buyer sends a lead → it is in the inbox → status changed */
    const slug = (await (await fetch(`${API}/api/admin/projects`, { headers: H })).json()).projects[0].slug;
    const sent = await fetch(`${API}/api/projects/${slug}/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ name: 'CI Buyer', phone: '0300 1234567', email: 'ci@buyer.pk', message: 'Smoke test', ts: Date.now() - 5000, website: '' }) });
    check('public lead form accepted', sent.status === 201, String(sent.status));
    await p.goto(`${BASE}/admin/leads`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-lead="CI Buyer"]');
    await p.selectOption('[data-lead="CI Buyer"] [data-lead-status]', 'CONTACTED');
    let status = '';
    for (let i = 0; i < 20 && status !== 'CONTACTED'; i++) {
      await p.waitForTimeout(250);
      status = (await (await fetch(`${API}/api/admin/leads?q=ci%20buyer`, { headers: H })).json()).leads[0]?.status;
    }
    check('lead status changed in the inbox', status === 'CONTACTED', status);
    await shot('leads');
  } catch (e) {
    check('no crash', false, e.message);
    await shot('crash');
  }
  check('no page errors', errors.length === 0, errors.join(' | '));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
