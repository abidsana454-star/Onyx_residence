// Screenshots of every admin sidebar page (for the "Admin sidebar guide" PDF). OUT=<folder>
const { chromium } = require('playwright');
const path = require('path');
const BASE = 'http://localhost:3000', API = 'http://localhost:4000', OUT = process.env.OUT || '/tmp/sidebar';
const PAGES = ['/admin', '/admin/units', '/admin/unit-types', '/admin/import', '/admin/prices', '/admin/views', '/admin/masks', '/admin/mask-pipeline', '/admin/plans',
  '/admin/settings', '/admin/structure', '/admin/branding', '/admin/content', '/admin/notifications', '/admin/showcase', '/admin/domains', '/admin/embed', '/admin/usage',
  '/admin/jobs', '/admin/images', '/admin/pdf-sheets', '/admin/data-sync', '/admin/storage', '/admin/leads', '/admin/team', '/admin/projects-index', '/admin/organisations', '/admin/audit', '/admin/qa'];
(async () => {
  const login = async (email, password) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email, password }) })).json()).token;
  const tok = await login('admin@onyxrenders.com', 'Onyx@Admin2026');
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((t) => { try { sessionStorage.setItem('onyx.session', t); } catch { /* */ } }, tok);
  const p = await ctx.newPage();
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 180000 });
  const projects = (await (await fetch(API + '/api/admin/projects', { headers: { Authorization: `Bearer ${tok}` } })).json()).projects;
  const main = projects.find((x) => !x.slug.startsWith('magnolia'));
  await p.evaluate((id) => localStorage.setItem('onyx.admin.project', id), main.id);
  for (const pg of PAGES) {
    await p.goto(BASE + pg, { waitUntil: 'networkidle', timeout: 180000 }).catch(() => {});
    await p.waitForTimeout(1800);
    await p.screenshot({ path: path.join(OUT, pg.replace(/\//g, '_').replace(/^_/, '') + '.png') });
    process.stdout.write('.');
  }
  // full sidebar
  await p.goto(BASE + '/admin', { waitUntil: 'networkidle' });
  await p.setViewportSize({ width: 1440, height: 1900 });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: path.join(OUT, 'sidebar-full.png'), clip: { x: 0, y: 0, width: 300, height: 1900 } });
  // a client's own showcase (signed in as Magnolia → drafts too) and as a buyer
  const mag = await login('demo@magnolia.test', 'Magnolia@Demo2026');
  const c2 = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await c2.addInitScript((t) => { try { sessionStorage.setItem('onyx.session', t); } catch { /* */ } }, mag);
  const q = await c2.newPage();
  await q.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  await q.evaluate(() => localStorage.setItem('onyx.admin.project', 'magnolia-trace'));
  await q.goto(BASE + '/admin/showcase', { waitUntil: 'networkidle' });
  await q.waitForTimeout(1500);
  await q.screenshot({ path: path.join(OUT, 'showcase-admin-magnolia.png') });
  const g = await (await b.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await g.goto(BASE + '/showcase/magnolia-trace', { waitUntil: 'networkidle' });
  await g.waitForTimeout(2500);
  await g.screenshot({ path: path.join(OUT, 'showcase-public.png') });
  await b.close();
  console.log('done');
})().catch((e) => { console.error(e); process.exit(1); });
