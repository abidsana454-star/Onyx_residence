// Speed benchmark (P9 week 30): load the main pages with the network of a typical visitor in Pakistan, the UAE and the UK.
// This is a SIMULATION (Chrome slows its own network to match each profile). For the real numbers from each country,
// also run WebPageTest / PageSpeed Insights on the live site — see docs/speed-report.md.
//
//   cd tools/e2e && BASE=https://your-live-site.com node ../bench/speed.js            (prints a markdown table)
//   OUT=../../docs/speed-results.json  → also saves the numbers
//
// Measures per page: first paint (FCP), largest picture/text (LCP), everything loaded, bytes downloaded, number of requests.
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '../e2e/node_modules/playwright'));
const BASE = process.env.BASE || 'http://localhost:3000';
const RUNS = Number(process.env.RUNS || 3);
const PAGES = (process.env.PAGES || '/,/masterplan,/apartments,/onyx-villa').split(',');

// typical mobile 4G per country (latency = round trip to a server in Europe, where the CDN edge / hosting is)
const PROFILES = [
  { name: 'Pakistan (4G)', latency: 140, down: 9, up: 4 },
  { name: 'UAE (4G/5G)', latency: 60, down: 40, up: 15 },
  { name: 'UK (4G)', latency: 35, down: 25, up: 8 },
];
const mbit = (n) => (n * 1024 * 1024) / 8;
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const rows = [];
  for (const prof of PROFILES) {
    for (const pg of PAGES) {
      const runs = [];
      for (let i = 0; i < RUNS; i++) {
        const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
        const page = await ctx.newPage();
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: prof.latency, downloadThroughput: mbit(prof.down), uploadThroughput: mbit(prof.up) });
        await page.addInitScript(() => {
          window.__lcp = 0;
          new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        });
        let bytes = 0;
        let requests = 0;
        cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; requests++; });
        const t = Date.now();
        try {
          await page.goto(BASE + pg, { waitUntil: 'load', timeout: 120000 });
          await page.waitForTimeout(1500);
          const m = await page.evaluate(() => ({ fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, lcp: window.__lcp }));
          runs.push({ fcp: m.fcp, lcp: m.lcp, load: Date.now() - t, bytes, requests });
        } catch (e) {
          runs.push({ fcp: NaN, lcp: NaN, load: NaN, bytes, requests, error: String(e).slice(0, 80) });
        }
        await ctx.close();
      }
      const ok = runs.filter((r) => !r.error);
      rows.push({
        profile: prof.name, page: pg,
        fcp: ok.length ? median(ok.map((r) => r.fcp)) : null, lcp: ok.length ? median(ok.map((r) => r.lcp)) : null,
        load: ok.length ? median(ok.map((r) => r.load)) : null, bytes: ok.length ? median(ok.map((r) => r.bytes)) : null,
        requests: ok.length ? median(ok.map((r) => r.requests)) : null, error: runs.find((r) => r.error)?.error,
      });
      process.stderr.write('.');
    }
  }
  await b.close();
  const s = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)} s`);
  const grade = (lcp) => (lcp == null ? '' : lcp <= 2500 ? 'good' : lcp <= 4000 ? 'needs work' : 'slow');
  console.log(`\nSite: ${BASE} · ${RUNS} runs each (median) · phone screen · cache off (first visit)\n`);
  console.log('| Country | Page | First paint | Main content (LCP) | Fully loaded | Downloaded | Requests |');
  console.log('|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.profile} | ${r.page} | ${s(r.fcp)} | ${s(r.lcp)} ${grade(r.lcp)} | ${s(r.load)} | ${r.bytes == null ? '—' : `${(r.bytes / 1024 / 1024).toFixed(1)} MB`} | ${r.requests ?? '—'} |${r.error ? ` ⚠ ${r.error}` : ''}`);
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ base: BASE, at: new Date().toISOString(), rows }, null, 2));
})().catch((e) => { console.error(e); process.exit(1); });
