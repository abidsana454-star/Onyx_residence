// Day 100: PDF brochure — downloads from the button, is a real PDF, A4, one page, has the unit + plan + contact
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const p = await ctx.newPage();
  for (const u of ['a-1-01', 't-20-01', 'pa-3-02', 'v-01', 'v-13']) {
    await p.goto(`${BASE}/units/${u}`, { waitUntil: 'networkidle', timeout: 180000 });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('[data-pdf-download]')]);
    const file = `${S}/day100-${u}.pdf`; await dl.saveAs(file);
    const head = fs.readFileSync(file).subarray(0, 5).toString();
    const info = execFileSync('pdfinfo', [file]).toString();
    const text = execFileSync('pdftotext', ['-layout', file, '-']).toString();
    const code = u.toUpperCase().replace(/-/g, '.');
    check(`${u}: download is a PDF (${dl.suggestedFilename()})`, head === '%PDF-' && dl.suggestedFilename().endsWith('.pdf'));
    check(`${u}: A4 page size, 1 page`, /595\.2\d* x 841\.8\d* pts \(A4\)/.test(info) && /Pages:\s+1\b/.test(info), (info.match(/Pages:.*|Page size:.*/g) || []).join(' · '));
    check(`${u}: has unit, rooms, specifications, contact`, text.includes(code) && text.includes('Rooms') && text.includes('Specifications') && text.includes('Book a visit'), '');
    execFileSync('pdftoppm', ['-r', '60', '-png', '-singlefile', file, `${S}/day100-${u}`]);
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
