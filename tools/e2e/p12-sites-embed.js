// P8 weeks 28–29 in the browser: project address (subdomain) + custom domain + intro screen, routing by domain,
// usage, projects index, website widget (embed code generator, 3 modes, auto-resize) and the platform tests:
// plain HTML, WordPress-style "Custom HTML" block, Webflow-style late "Code Embed", Wix-style nested iframe,
// a plain fixed-height iframe, a site NOT on the allowed list (must be blocked) and clickjacking of a normal page.
// Needs website (3000) + backend (4000, memory mode). Run p10-assets-leads.js first so the masterplan has views + masks.
// SHOTS=<folder> saves screenshots; RESULTS=<file.json> writes the platform table.
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
const API = process.env.API || 'http://localhost:4000';
const SHOTS = process.env.SHOTS || '';
const RESULTS = process.env.RESULTS || '';
const PORT_OK = 8080;
const PORT_BAD = 8090;

(async () => {
  let fails = 0;
  const table = [];
  const seen = (loc, timeout = 8000) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false);
  const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; return ok; };
  const shot = (pg, n, full = false) => SHOTS && pg.screenshot({ path: path.join(SHOTS, `p12-${n}.png`), fullPage: full });
  const login = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: 'admin@onyxrenders.com', password: 'Onyx@Admin2026' }) })).json();
  const H = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json', Origin: BASE };
  const projects = (await (await fetch(API + '/api/admin/projects', { headers: H })).json()).projects;
  const P = projects[0];
  const SLUG = P.slug;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((t) => { try { if (location.port === '3000') sessionStorage.setItem('onyx.session', t); } catch { /* other-origin frames */ } }, login.token);
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.evaluate((id) => localStorage.setItem('onyx.admin.project', id), P.id);

  /* ── week 28: address, custom domain, intro ── */
  await p.goto(`${BASE}/admin/domains`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-domains-page]');
  await p.fill('[data-subdomain-input]', 'www');
  await p.click('[data-subdomain-save]');
  check('reserved address refused', await seen(p.locator('text=is reserved').first()));
  await p.fill('[data-subdomain-input]', 'residence');
  await p.click('[data-subdomain-save]');
  await p.waitForSelector('[data-subdomain-open]');
  check('address saved + link shown', (await p.locator('[data-subdomain-open]').innerText()).includes('residence.localhost:3000'));
  await p.fill('[data-domain-input]', 'https://Magnolia-Homes.localhost/');
  await p.click('[data-domain-add]');
  await p.waitForSelector('[data-domain="magnolia-homes.localhost"]');
  check('custom domain added + checked (local = working)', (await p.getAttribute('[data-domain="magnolia-homes.localhost"]', 'data-domain-status')) === 'active');
  await p.fill('[data-domain-input]', 'www.not-pointed-yet.com');
  await p.click('[data-domain-add]');
  await p.waitForSelector('[data-domain="www.not-pointed-yet.com"]');
  check('real domain without DNS → waiting + CNAME instructions', ['pending', 'failed'].includes(await p.getAttribute('[data-domain="www.not-pointed-yet.com"]', 'data-domain-status')) && (await p.locator('[data-copy-cname]').count()) > 0);
  // intro screen
  await p.locator('[data-intro-card] [data-switch]').click();
  await p.fill('[data-intro-tagline]', 'Life by the lake, minutes from the city');
  await p.fill('[data-intro-button]', 'Explore');
  await p.waitForSelector('[data-intro-preview] [data-intro-enter]');
  check('intro preview updates live', (await p.locator('[data-intro-preview] [data-intro-enter]').textContent()).includes('Explore'));
  await p.click('[data-intro-save]');
  await p.waitForSelector('text=Intro screen saved.');
  await shot(p, '01-domains-intro');

  /* ── routing by domain ── */
  const s = await ctx.newPage();
  s.on('pageerror', (e) => errors.push(`site: ${e.message}`));
  await s.goto('http://residence.localhost:3000/', { waitUntil: 'networkidle' });
  await s.waitForSelector('[data-intro-screen]', { timeout: 20000 });
  check('subdomain opens the project with its intro', (await s.locator('[data-intro-screen] h1').innerText()).length > 2 && (await s.locator('[data-intro-enter]').textContent()).includes('Explore'));
  await shot(s, '02-intro-screen');
  await s.click('[data-intro-enter]');
  await s.waitForSelector('[data-intro-screen]', { state: 'detached' });
  check('Enter closes the intro → project page', await s.locator('[data-site-page]').isVisible());
  check('masterplan on the project page', await s.locator('[data-masterplan] [data-mask]').first().isVisible().catch(() => false));
  const count0 = await s.locator('[data-finder-count]').innerText();
  await s.locator('[data-finder-rooms]').nth(2).click();
  check('unit finder filters', (await s.locator('[data-finder-count]').innerText()) !== count0);
  await shot(s, '03-project-site', true);
  await s.reload({ waitUntil: 'networkidle' });
  check('intro only once per visit', (await s.locator('[data-intro-screen]').count()) === 0);
  await s.goto('http://magnolia-homes.localhost:3000/units/anything', { waitUntil: 'networkidle' });
  check('custom domain: every path shows the project', (await s.getAttribute('[data-site-page]', 'data-site-page')) === SLUG);
  await s.goto('http://nobody.localhost:3000/', { waitUntil: 'networkidle' });
  check('unknown address → Coming soon', await seen(s.locator('h1', { hasText: 'Coming soon' })));
  await s.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  check('main site still the main site', (await s.locator('[data-site-page]').count()) === 0);

  /* ── usage + projects index ── */
  await p.goto(`${BASE}/admin/usage`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-usage-page]');
  check('usage: storage + units shown', !(await p.locator('[data-usage-stat="storage"] p').first().innerText()).startsWith('0 ') && Number((await p.locator('[data-usage-stat="units"] p').first().innerText()).replace(/,/g, '')) > 100);
  await shot(p, '04-usage');
  await p.goto(`${BASE}/admin/projects-index`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-projects-index]');
  check('projects index lists the project with its addresses', (await p.locator(`[data-index-row="${SLUG}"]`).innerText()).includes('residence.localhost'));
  await shot(p, '05-projects-index');

  /* ── week 29: widget settings + code ── */
  await p.goto(`${BASE}/admin/embed`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-embed-page]');
  await p.locator('[data-embed-page] [data-switch]').first().click();
  await p.click('[data-embed-save]');
  check('widget can\'t be switched on without an allowed site', await seen(p.locator('text=Add the client\'s website first').first()));
  await p.fill('[data-embed-origins]', `http://localhost:${PORT_OK}\nhttp://wixinner.localhost:${PORT_OK}`);
  await p.click('[data-embed-save]');
  await p.waitForSelector('text=Widget settings saved.');
  await p.click('[data-embed-mode="masterplan"]');
  const preview = p.frameLocator('[data-embed-preview]');
  check('live preview shows the masterplan widget', await seen(preview.locator('[data-embed="masterplan"]'), 20000));
  const scriptCode = await p.locator('[data-embed-code]').innerText();
  check('script code generated', scriptCode.includes('data-onyx-embed') && scriptCode.includes(`data-project="${SLUG}"`) && scriptCode.includes('/embed.js'));
  await p.click('[data-embed-method="iframe"]');
  const iframeCode = await p.locator('[data-embed-code]').innerText();
  check('iframe code generated', iframeCode.startsWith('<iframe') && iframeCode.includes(`/embed/${SLUG}?mode=masterplan`));
  await p.click('[data-embed-method="script"]');
  await p.click('[data-embed-platform="wix"]');
  await shot(p, '06-embed-admin');

  /* ── platform tests: client websites on other origins ── */
  const code = (mode) => `<div data-onyx-embed data-project="${SLUG}" data-mode="${mode}" data-min-height="400"></div>\n<script src="${BASE}/embed.js" async></script>`;
  const page = (title, body, head = '') => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>${head}<style>body{font-family:system-ui;margin:0;background:#f4f1ea;color:#222}header{padding:18px 28px;background:#1d2a2c;color:#fff}main{max-width:1100px;margin:0 auto;padding:24px}</style></head><body><header>${title}</header><main>${body}</main></body></html>`;
  const pages = {
    '/plain.html': page('Plain HTML site', `<h2>Our project</h2>${code('masterplan')}<p>Footer text</p>`),
    '/wordpress.html': page('WordPress (Custom HTML block)', `<article class="entry-content"><div class="wp-block-group"><h2 class="wp-block-heading">Find your home</h2><div class="wp-block-html">${code('finder')}</div></div></article>`, '<style>.entry-content iframe{max-width:100%}.entry-content{line-height:1.7}</style>'),
    '/webflow.html': page('Webflow (Code Embed, added after load)', `<div class="w-layout-blockcontainer" id="slot"></div><script>setTimeout(function(){var d=document.createElement('div');d.className='w-embed w-script';d.innerHTML=${JSON.stringify(code('full').split('\n')[0])};document.getElementById('slot').appendChild(d);var s=document.createElement('script');s.src=${JSON.stringify(BASE + '/embed.js')};document.body.appendChild(s);},800)</script>`),
    '/wix.html': page('Wix (Embed HTML = iframe on another domain)', `<iframe src="http://wixinner.localhost:${PORT_OK}/wix-inner.html" style="width:100%;height:900px;border:0"></iframe>`),
    '/wix-inner.html': `<!doctype html><html><body style="margin:0">${code('masterplan')}</body></html>`,
    '/iframe.html': page('Plain iframe (no script)', `<iframe src="${BASE}/embed/${SLUG}?mode=finder" style="width:100%;height:640px;border:0" loading="lazy"></iframe>`),
    '/clickjack.html': page('Trying to frame a normal page', `<iframe id="cj" src="${BASE}/masterplan" style="width:100%;height:500px;border:0"></iframe>`),
  };
  const serve = (port) => new Promise((ok) => {
    const srv = http.createServer((req, res) => {
      const body = pages[req.url.split('?')[0]];
      res.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(body ?? 'not found');
    }).listen(port, () => ok(srv));
  });
  const servers = [await serve(PORT_OK), await serve(PORT_BAD)];

  const w = await ctx.newPage();
  w.on('pageerror', (e) => errors.push(`client site: ${e.message}`));
  const embedFrame = async (pg, timeout = 40000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      for (const f of pg.frames()) {
        if (f.url().includes('/embed/')) {
          const ok = await f.locator('[data-embed]').count().catch(() => 0);
          if (ok) return f;
        }
      }
      await pg.waitForTimeout(300);
    }
    return null;
  };
  const iframeHeight = (pg, sel = '[data-onyx-embed] iframe') => pg.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().height ?? 0, sel);
  const platform = async (name, url, mode, extra) => {
    await w.goto(url, { waitUntil: 'load' });
    const f = await embedFrame(w);
    const shown = !!f;
    let resized = null;
    let interact = null;
    if (f) {
      await w.waitForTimeout(1200);
      if (extra?.height) resized = await extra.height();
      if (mode === 'masterplan') {
        const m = f.locator('[data-mask]').first();
        if (await m.count()) { await m.click({ force: true }); interact = await f.locator('[data-unit-sheet]').isVisible({ timeout: 5000 }).catch(() => false); }
      } else if (mode === 'finder' || mode === 'full') {
        const before = await f.locator('[data-finder-count]').innerText();
        await f.locator('[data-finder-rooms]').nth(1).click();
        interact = (await f.locator('[data-finder-count]').innerText()) !== before;
      }
    }
    check(`${name}: widget shows`, shown);
    if (resized !== null) check(`${name}: height adjusts itself`, resized, extra.note?.());
    if (interact !== null) check(`${name}: works inside the page (${mode === 'masterplan' ? 'tap a home' : 'filter'})`, interact);
    await shot(w, `07-platform-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`, true);
    table.push({ platform: name, mode, shows: shown, autoResize: resized, interactive: interact });
  };
  let h0 = 0;
  await platform('Plain HTML', `http://localhost:${PORT_OK}/plain.html`, 'masterplan', { height: async () => (h0 = await iframeHeight(w)) > 0 && h0 !== 400, note: () => `${Math.round(h0)}px` });
  await platform('WordPress', `http://localhost:${PORT_OK}/wordpress.html`, 'finder', { height: async () => (h0 = await iframeHeight(w)) > 450, note: () => `${Math.round(h0)}px` });
  await platform('Webflow', `http://localhost:${PORT_OK}/webflow.html`, 'full', { height: async () => (h0 = await iframeHeight(w)) > 900, note: () => `${Math.round(h0)}px` });
  await platform('Wix', `http://localhost:${PORT_OK}/wix.html`, 'masterplan');
  await platform('Plain iframe', `http://localhost:${PORT_OK}/iframe.html`, 'finder');

  // security: a website that is NOT on the list gets nothing
  await w.goto(`http://localhost:${PORT_BAD}/plain.html`, { waitUntil: 'load' });
  const blocked = !(await embedFrame(w, 6000));
  check('site not on the allowed list: widget blocked by the browser', blocked);
  table.push({ platform: 'Site not on the list', mode: 'masterplan', shows: !blocked, autoResize: null, interactive: null });
  await shot(w, '08-blocked-site');
  // clickjacking: normal pages can't be framed by anyone else
  await w.goto(`http://localhost:${PORT_OK}/clickjack.html`, { waitUntil: 'load' });
  await w.waitForTimeout(2500);
  const cj = w.frames().find((f) => f.url().includes('/masterplan'));
  const cjBlocked = !cj || (await cj.locator('body *').count().catch(() => 0)) === 0;
  check('normal pages (/masterplan) can\'t be framed by other sites', cjBlocked);
  const hdr = await fetch(`${BASE}/embed/${SLUG}?mode=masterplan`);
  check('embed page sends frame-ancestors with the allowed list', (hdr.headers.get('content-security-policy') ?? '').includes(`http://localhost:${PORT_OK}`) && !hdr.headers.get('x-frame-options'));
  const hdr2 = await fetch(`${BASE}/masterplan`);
  check('normal page sends frame-ancestors \'self\' + X-Frame-Options', (hdr2.headers.get('content-security-policy') ?? '').includes("frame-ancestors 'self'") && hdr2.headers.get('x-frame-options') === 'SAMEORIGIN');

  // audit
  const log = JSON.stringify(await (await fetch(API + '/api/admin/audit?limit=200', { headers: H })).json());
  for (const a of ['domain.subdomain', 'domain.add', 'intro.update', 'embed.update']) check(`audit: ${a}`, log.includes(a));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  if (RESULTS) fs.writeFileSync(RESULTS, JSON.stringify({ date: new Date().toISOString(), browser: `Chromium ${b.version()}`, rows: table }, null, 2));
  servers.forEach((x) => x.close());
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
