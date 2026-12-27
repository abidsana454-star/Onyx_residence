// M1 day 119: Content QA page — automatic checks per unit + person ticks + CSV export.
// Website (3000) + backend (4000) running. Uses the demo login unless ADMIN_EMAIL / ADMIN_PASSWORD are set.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const SHOTS = process.env.SHOTS || '';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL || 'admin@onyxrenders.com', password: process.env.ADMIN_PASSWORD || 'Onyx@Admin2026' }) })).json();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  await ctx.addInitScript((t) => sessionStorage.setItem('onyx.session', t), login.token);
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${BASE}/admin/qa`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForSelector('[data-qa-table]', { timeout: 60000 });
  const rows = await p.$$eval('[data-qa-row]', (r) => r.length);
  const total = Number((await p.textContent('[data-stat="checked"] p:nth-child(3)')).split('/')[1]);
  check('every unit of the project is listed', rows > 0 && rows === total, `${rows} rows`);
  const stat = async (k) => (await p.textContent(`[data-stat="${k}"] p:nth-child(2)`)).trim();
  check('data / mask / plan counts shown', [await stat('data'), await stat('mask'), await stat('plan')].every((v) => /^\d+$/.test(v)), `data ${await stat('data')}, mask ${await stat('mask')}, plan ${await stat('plan')}`);
  // the CAD plan for A-3 (if present) is detected
  const a3 = await p.$('[data-qa-row^="A.3."]');
  const hasA3 = (await fetch(`${BASE}/floor-plans/A-3.svg`).catch(() => ({ ok: false }))).ok;
  if (a3 && hasA3) check('unit on a floor with a CAD plan is matched to A-3.svg', /A-3\.svg/.test(await a3.textContent()), (await a3.textContent()).slice(0, 120));
  // tick one unit, reload: tick is remembered
  const first = await p.getAttribute('[data-qa-row]', 'data-qa-row');
  await p.check(`[data-qa-tick="${first}"]`);
  check('ticking raises the checked %', (await stat('checked')) !== '0%', await stat('checked'));
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('[data-qa-table]');
  check('ticks are remembered after reload', await p.isChecked(`[data-qa-tick="${first}"]`));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'm1-content-qa.png') });
  // filters
  await p.click('[data-qa-filter="unchecked"]');
  check('“Not checked” hides the ticked unit', !(await p.$(`[data-qa-row="${first}"]`)));
  await p.click('[data-qa-filter="all"]');
  // export
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-qa-export]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8').split('\n');
  check('CSV export has a row per unit with the person tick', csv.length === total + 1 && csv.some((l) => l.startsWith(`"${first}"`) && l.includes('"yes"')), `${csv.length - 1} rows`);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
