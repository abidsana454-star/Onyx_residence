// Day 91: unit route & sharing — own URL, title, description, canonical, Open Graph / X card, share image, share buttons
// usage: node day91-unit-share.js [screenshotDir]
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
const UNITS = ['a-1-01', 't-20-01', 'pa-3-02', 'v-01'];
const meta = (html, attr, key) => (html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`)) || [])[1];
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  for (const u of UNITS) {
    const res = await fetch(`${BASE}/units/${u}`); const html = await res.text();
    const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
    const desc = meta(html, 'name', 'description') || '';
    check(`${u}: page has its own URL (200)`, res.status === 200, String(res.status));
    check(`${u}: title names the unit, ≤ 70 chars`, title.includes(u.toUpperCase().replace(/-/g, '.').replace(/^(\w+)\.(\d+)\.(\d+)$/, '$1.$2.$3').split('.')[0]) && title.length <= 70, `"${title}" (${title.length})`);
    check(`${u}: description 70–160 chars`, desc.length >= 70 && desc.length <= 160, `${desc.length}: ${desc}`);
    check(`${u}: canonical`, html.includes(`rel="canonical" href="`) && html.includes(`/units/${u}"`));
    const og = { title: meta(html, 'property', 'og:title'), image: meta(html, 'property', 'og:image'), w: meta(html, 'property', 'og:image:width'), h: meta(html, 'property', 'og:image:height'), url: meta(html, 'property', 'og:url') };
    check(`${u}: og:title / og:url / og:image (absolute) 1200×630`, og.title && og.url?.endsWith(`/units/${u}`) && /^https?:\/\//.test(og.image || '') && og.w === '1200' && og.h === '630', JSON.stringify(og));
    check(`${u}: X (Twitter) large card`, meta(html, 'name', 'twitter:card') === 'summary_large_image');
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)].map((m) => JSON.parse(m[1])).flat();
    check(`${u}: structured data (listing + breadcrumbs)`, ld.some((x) => x['@type'] === 'Apartment' || x['@type'] === 'SingleFamilyResidence') && ld.some((x) => x['@type'] === 'BreadcrumbList'));
    // the share image itself (fetch from this server, whatever host the tag names)
    const imgPath = new URL(og.image).pathname + new URL(og.image).search;
    const img = await fetch(BASE + imgPath); const buf = Buffer.from(await img.arrayBuffer());
    const pw = buf.readUInt32BE(16), ph = buf.readUInt32BE(20);
    check(`${u}: share image is a 1200×630 PNG under 300 KB (WhatsApp limit)`, img.status === 200 && img.headers.get('content-type') === 'image/png' && pw === 1200 && ph === 630 && buf.length < 300_000, `${img.status} ${pw}×${ph} ${(buf.length / 1024) | 0} KB`);
    require('fs').writeFileSync(`${S}/day91-og-${u}.png`, buf);
  }
  // share buttons
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(`${BASE}/units/t-20-01`, { waitUntil: 'networkidle', timeout: 120000 });
  const wa = await p.getAttribute('[data-share-whatsapp]', 'href');
  check('WhatsApp button opens a chat with the unit link', wa.startsWith('https://wa.me/?text=') && decodeURIComponent(wa).includes('/units/t-20-01'), decodeURIComponent(wa).slice(0, 120));
  await p.click('[data-share-copy]'); await p.waitForTimeout(300);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  check('Copy link puts the unit URL on the clipboard', clip.endsWith('/units/t-20-01'), clip);
  check('Button confirms "Link copied"', (await p.textContent('[data-share-copy]')).includes('copied'));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
