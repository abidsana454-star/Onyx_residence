// Day 101: similar units — 3–4, all available, same kind (villa ↔ villa), each with a reason, closest first
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage();
  const facts = async () => {
    const rows = Object.fromEntries(await p.$$eval('[data-spec-table] tr', (trs) => trs.map((tr) => [tr.querySelector('th').textContent.trim(), tr.querySelector('td').textContent.trim()])));
    return { rooms: Number(rows['Rooms'] ?? rows['Bedrooms']), area: Number((rows['Indoor area'] || '').replace(/[^\d.]/g, '')), status: rows['Status'], section: rows['Section'], villa: (await p.textContent('[data-info-panel] h1')).startsWith('Villa') };
  };
  for (const u of ['a-1-01', 'b-2-02', 't-5-01', 'pa-3-02', 'v-01']) {
    await p.goto(`${BASE}/units/${u}`, { waitUntil: 'networkidle', timeout: 180000 });
    const me = await facts();
    const cards = await p.$$eval('[data-similar-unit]', (els) => els.map((e) => ({ code: e.getAttribute('data-similar-unit'), href: e.querySelector('a').getAttribute('href'), reasons: [...e.querySelectorAll('ul li')].map((l) => l.textContent.trim()) })));
    check(`${u}: 3–4 suggestions`, cards.length >= 3 && cards.length <= 4, `${cards.length}: ${cards.map((c) => c.code).join(', ')}`);
    check(`${u}: every card says why`, cards.every((c) => c.reasons.length > 0), cards.map((c) => c.reasons.join('/')).join(' | '));
    let ok = true, sameRooms = 0, sizeClose = 0; const info = [];
    for (const c of cards) {
      await p.goto(`${BASE}${c.href}`, { waitUntil: 'networkidle' });
      const f = await facts(); info.push(`${c.code} ${f.rooms}r ${f.area} ${f.status}`);
      if (f.status !== 'Available' || f.villa !== me.villa) ok = false;
      if (me.villa ? Math.abs(f.rooms - me.rooms) <= 1 : f.rooms === me.rooms) sameRooms++;
      if (Math.abs(f.area - me.area) / me.area <= (me.villa ? 0.35 : 0.15)) sizeClose++;
    }
    check(`${u}: all available and the same kind`, ok, info.join(' · '));
    if (me.villa) {
      // villas span 5 Marla → 2 Kanal: relevant = ±1 bedroom and the nearest available sizes, nearest first
      const diffs = info.map((t) => Math.abs(Number(t.split(' ')[2]) - me.area));
      check(`${u}: relevant — ±1 bedroom, nearest sizes first`, sameRooms === cards.length && diffs.every((d, i) => i === 0 || d >= diffs[i - 1] - 1 || cards[i].reasons.some((r) => !/Next size/.test(r))), `me ${me.rooms}r ${me.area} → ${info.join(' · ')}`);
    } else {
      check(`${u}: relevant — most have the same rooms and ±15 % size`, sameRooms >= Math.ceil(cards.length / 2) && sizeClose >= Math.ceil(cards.length / 2), `me ${me.rooms}r ${me.area} → same rooms ${sameRooms}/${cards.length}, size ${sizeClose}/${cards.length}`);
    }
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
