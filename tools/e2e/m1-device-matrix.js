// M1 day 121: device test matrix. Runs the main buyer journey on phone / tablet / desktop screen sizes,
// on a fast line and on SLOW 4G (1.6 Mbps, 150 ms) with a 4× slower CPU, and writes docs/m1/device-matrix.md.
// Real-browser columns (Safari, Firefox, Edge, real iPhone / Android / iPad) are left for a person to fill in.
//   BASE=https://staging-url node m1-device-matrix.js      (website + backend running; use a production build)
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = process.env.OUT || path.join(__dirname, '../../docs/m1/device-matrix.md');
const SHOTS = process.env.SHOTS || '';

const PROFILES = [
  { name: 'Desktop 1440', opts: { viewport: { width: 1440, height: 900 } } },
  { name: 'iPhone 13', opts: devices['iPhone 13'] },
  { name: 'Pixel 7 (Android)', opts: devices['Pixel 7'] },
  { name: 'iPad (gen 7)', opts: devices['iPad (gen 7)'] },
];
const NETS = [
  { name: 'fast', cond: null, cpu: 1 },
  { name: 'slow 4G', cond: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 }, cpu: 4 },
];
// each step: open a page, wait for the thing a buyer needs to see, optional interaction
const STEPS = [
  { key: 'home', label: 'Start page', url: '/', ready: '[data-hero] h1' },
  { key: 'masterplan', label: 'Masterplan', url: '/masterplan', ready: 'img[fetchpriority="high"], canvas', timeout: 45000 },
  { key: 'unit', label: 'Unit page + enquiry form', url: '/units/a-1-01', ready: '[data-info-panel]', act: async (p) => {
    // a buyer taps again if nothing happens (the page may still be starting up on a slow line) — measures time until it works
    for (let i = 0; i < 25; i++) {
      await p.click('[data-request-call]').catch(() => {});
      if (await p.waitForSelector('[data-lead-dialog]', { timeout: 1000 }).then(() => true).catch(() => false)) return;
    }
    throw new Error('enquiry form did not open within 25 s');
  } },
  { key: 'plans', label: 'Floor plans', url: '/floor-plans', ready: '[data-plan-viewport] svg', timeout: 30000 },
  { key: 'grid', label: 'Availability grid', url: '/dashboard', ready: '[data-unit-cell]', timeout: 30000 },
  { key: 'model', label: '3D model', url: '/3d-model', ready: 'canvas', timeout: 60000 },
];

(async () => {
  const b = await chromium.launch();
  const results = []; // { profile, net, step, ok, ms, note }
  for (const prof of PROFILES) {
    for (const net of NETS) {
      const ctx = await b.newContext({ ...prof.opts });
      await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
      const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p);
      if (net.cond) {
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', net.cond);
      }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: net.cpu });
      const errors = []; p.on('pageerror', (e) => errors.push(e.message.slice(0, 80)));
      for (const s of STEPS) {
        const t0 = Date.now();
        let ok = true, note = '';
        try {
          await p.goto(BASE + s.url, { waitUntil: 'commit', timeout: 60000 });
          await p.waitForSelector(s.ready, { state: 'visible', timeout: s.timeout ?? 30000 });
          if (s.act) await s.act(p);
          // horizontal overflow = layout broken on this screen (measured once the page has settled)
          await p.waitForLoadState('load', { timeout: 60000 }).catch(() => {});
          const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (overflow > 2) { ok = false; note = `page ${overflow}px wider than the screen`; }
        } catch (e) { ok = false; note = e.message.split('\n')[0].slice(0, 90); }
        const ms = Date.now() - t0;
        if (errors.length) { ok = false; note = (note ? note + '; ' : '') + 'JS error: ' + errors.splice(0).join(' | '); }
        results.push({ profile: prof.name, net: net.name, step: s.label, ok, ms, note });
        console.log(`${ok ? 'PASS' : 'FAIL'}  ${prof.name.padEnd(18)} ${net.name.padEnd(8)} ${s.label.padEnd(26)} ${(ms / 1000).toFixed(1)} s ${note}`);
        if (SHOTS && net.name === 'fast' && ['home', 'unit'].includes(s.key)) await p.screenshot({ path: path.join(SHOTS, `m1-device-${prof.name.split(' ')[0].toLowerCase()}-${s.key}.png`) });
      }
      await ctx.close();
    }
  }
  await b.close();

  // markdown matrix
  const steps = STEPS.map((s) => s.label);
  const cols = PROFILES.flatMap((pr) => NETS.map((n) => `${pr.name}<br>${n.name}`));
  const cell = (pr, n, st) => { const r = results.find((x) => x.profile === pr && x.net === n && x.step === st); return r ? `${r.ok ? '✅' : '❌'} ${(r.ms / 1000).toFixed(1)} s` : '—'; };
  const fails = results.filter((r) => !r.ok);
  const slow4g = results.filter((r) => r.net === 'slow 4G' && r.step === 'Start page');
  const md = [
    '# Device test matrix (roadmap M1, day 121)',
    '',
    `Run: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · site: ${BASE} · automated with \`tools/e2e/m1-device-matrix.js\` (Chromium engine with each device's screen, touch and user agent; "slow 4G" = 1.6 Mbps / 150 ms + 4× slower CPU).`,
    '',
    `**Result:** ${results.length - fails.length}/${results.length} checks passed. Start page on slow 4G: ${slow4g.map((r) => `${r.profile} ${(r.ms / 1000).toFixed(1)} s`).join(', ')} (goal: under 3 s).`,
    '',
    '## Automated (screen sizes × network)',
    '',
    `| Step | ${cols.join(' | ')} |`,
    `|---|${cols.map(() => '---').join('|')}|`,
    ...steps.map((st) => `| ${st} | ${PROFILES.flatMap((pr) => NETS.map((n) => cell(pr.name, n.name, st))).join(' | ')} |`),
    '',
    fails.length ? '### Failures\n\n' + fails.map((f) => `- **${f.profile} · ${f.net} · ${f.step}** — ${f.note}`).join('\n') : '_No failures._',
    '',
    '## Real browsers and devices (fill in by hand)',
    '',
    'Open the same 6 steps on each and write ✅ / ❌ + a short note. Safari and Firefox use different engines from Chrome, so they must be checked on real browsers.',
    '',
    '| Step | Chrome (Mac/Win) | Safari (Mac) | Edge | Firefox | iPhone Safari | Android Chrome | iPad Safari |',
    '|---|---|---|---|---|---|---|---|',
    ...steps.map((st) => `| ${st} |  |  |  |  |  |  |  |`),
    '',
    'Tested by: ____________ · Date: ____________',
    '',
  ].join('\n');
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, md);
  console.log(`\nMatrix: ${OUT}\n${fails.length ? fails.length + ' FAILED' : 'ALL PASSED'}`);
  process.exit(fails.length ? 1 : 0);
})();
