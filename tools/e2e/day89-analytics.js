// Day 89: analytics events — what the app emits AND what the PostHog SDK actually sends over the network.
// The PostHog host is intercepted (run the website with NEXT_PUBLIC_POSTHOG_KEY=phc_onyx_e2e_test and
// NEXT_PUBLIC_POSTHOG_HOST=https://posthog.e2e.test). With a real key, the same events show up in PostHog → Activity.
const { chromium } = require('playwright');
const zlib = require('zlib');
const BASE = process.env.BASE || 'http://localhost:3000';
(async () => {
  // PostHog ignores bots (it drops "HeadlessChrome" user agents), so the test browser presents itself as normal Chrome
  const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
  // …and it also skips browsers that report navigator.webdriver (automation) — switched off for this test only
  const b = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, userAgent: UA });
  // headless Chromium also says "HeadlessChrome" in navigator.userAgentData.brands — hide it like a normal browser
  await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined }));
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const sent = [];
  await ctx.route(/posthog\.e2e\.test/, async (route) => {
    const req = route.request(); const url = new URL(req.url());
    if (req.method() === 'POST' && /\/(e|i\/v0\/e|batch)\/?/.test(url.pathname)) {
      let raw = req.postDataBuffer() || Buffer.from('');
      try {
        if (url.searchParams.get('compression') === 'gzip-js' || (raw[0] === 0x1f && raw[1] === 0x8b)) raw = zlib.gunzipSync(raw);
        let txt = raw.toString('utf8');
        if (txt.startsWith('data=')) txt = Buffer.from(decodeURIComponent(txt.slice(5)), 'base64').toString('utf8');
        else if (url.searchParams.get('compression') === 'base64') txt = Buffer.from(txt, 'base64').toString('utf8');
        const body = JSON.parse(txt); const list = Array.isArray(body) ? body : body.batch ?? [body];
        for (const e of list) sent.push(e.event);
      } catch (e) { sent.push(`(unparsed ${url.pathname}${url.search} ${raw.length}b)`); }
    }
    if (/config\.js/.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window._POSTHOG_REMOTE_CONFIG=window._POSTHOG_REMOTE_CONFIG||{};' });
    if (/flags/.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"featureFlags":{},"flags":{}}' });
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":1}' });
  });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const events = () => p.evaluate(() => (window.__onyxEvents || []).map((e) => ({ event: e.event, ...e.props })));

  await p.goto(BASE + '/floor-plans', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-unit-card]', { timeout: 60000 }); await p.waitForTimeout(1000);
  // filter use: 3 quick room changes → ONE event (debounced), with the result count
  await p.selectOption('select[aria-label="Rooms"]', '1'); await p.selectOption('select[aria-label="Rooms"]', '2'); await p.selectOption('select[aria-label="Rooms"]', '3');
  await p.selectOption('select[aria-label="Floor"]', '2'); await p.waitForTimeout(1200);
  let ev = await events();
  const fc = ev.filter((e) => e.event === 'unit_filter_changed');
  check('Filter use → unit_filter_changed per filter (3 quick room changes = 1 event)', fc.filter((e) => e.filter === 'rooms').length === 1 && fc.some((e) => e.filter === 'floor'), JSON.stringify(fc.map(({ filter, value, results }) => ({ filter, value, results }))));
  // unit view: click a card
  await p.locator('[data-unit-card]').first().locator('[role=button]').click(); await p.waitForTimeout(400);
  ev = await events();
  const uv = ev.filter((e) => e.event === 'unit_viewed');
  check('Unit view → unit_viewed with code / building / status', uv.length === 1 && uv[0].unit_code && uv[0].status, JSON.stringify(uv[0]));
  // favourites
  await p.locator('[data-unit-card]').first().locator('button').nth(1).click(); await p.locator('[data-unit-card]').first().locator('button').nth(1).click(); await p.waitForTimeout(300);
  ev = await events();
  check('Favourite on / off → favorite_added + favorite_removed', ev.some((e) => e.event === 'favorite_added') && ev.some((e) => e.event === 'favorite_removed'), ev.filter((e) => e.event.startsWith('favorite')).map((e) => `${e.event}(${e.unit_code}, total ${e.favorites})`).join(' '));
  // 👁 locate
  await p.locator('[data-unit-card]').nth(1).locator('button[aria-label^="Show"]').click(); await p.waitForURL('**/masterplan**'); await p.waitForTimeout(1500);
  ev = await events();
  check('👁 → unit_located with the view', ev.some((e) => e.event === 'unit_located' && e.view), JSON.stringify(ev.find((e) => e.event === 'unit_located')));
  // reset
  await p.click('button:has-text("Reset all")'); await p.waitForTimeout(400);
  ev = await events();
  check('Reset all → unit_filters_reset', ev.some((e) => e.event === 'unit_filters_reset'));
  // no personal data in any event
  const blob = JSON.stringify(ev);
  check('No e-mail / phone in any event', !/@|\+92|\b03\d{9}\b/.test(blob));
  // the SDK really sent them (PostHog batches every ~3 s; a full reload before that hands the rest to sendBeacon,
  // which the test browser cannot intercept — so wait for the batch first, as a real visitor's next click would)
  await p.waitForTimeout(4000);
  await p.click('header a[href="/favorites"]'); await p.waitForURL('**/favorites'); await p.waitForTimeout(5000);
  const uniq = [...new Set(sent)];
  check('PostHog SDK sent the events over the network', ['unit_filter_changed', 'unit_viewed', 'favorite_added', 'unit_located', 'unit_filters_reset'].every((e) => uniq.includes(e)) && uniq.includes('$pageview'), uniq.join(', '));
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await b.close();
})();
