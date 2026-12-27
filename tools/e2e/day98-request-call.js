// Day 98: Request-a-call — modal opens from the unit page, sends to the leads API with the unit, shows success;
// WhatsApp button when a sales number is set. (The e-mail itself needs the Resend key — checked on the live server.)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const S = process.argv[2] || '.';
(async () => {
  let fails = 0; const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  let sent = null;
  // stand-in for the backend: record what the form posts, answer like the real API (201)
  await ctx.route(/\/api\/projects\/[^/]+\/leads$/, async (r) => { sent = { url: r.request().url(), body: JSON.parse(r.request().postData() || '{}') }; await r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'lead_test', status: 'NEW' }) }); });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(`${BASE}/units/a-1-01`, { waitUntil: 'networkidle', timeout: 180000 });
  await p.click('[data-request-call]');
  check('Request a call opens a modal', await p.isVisible('[data-lead-dialog]'));
  check('Modal is about this unit', (await p.textContent('[data-lead-dialog]')).includes('A.1.01'));
  await p.click('[data-lead-dialog] button[type=submit]'); await p.waitForTimeout(400);
  check('Empty form is not sent (validation)', sent === null);
  await p.fill('[data-lead-dialog] input[autocomplete=name]', 'Test Buyer');
  await p.fill('[data-lead-dialog] input[autocomplete=tel]', '0300 1234567');
  await p.fill('[data-lead-dialog] input[type=email]', 'buyer@example.com');
  await p.waitForTimeout(3200); // the form ignores submissions faster than a human (bot guard)
  await p.click('[data-lead-dialog] button[type=submit]');
  await p.waitForSelector('[data-lead-dialog] >> text=Thank you', { timeout: 10000 }).catch(() => {});
  check('Sent to the leads API', !!sent && /\/api\/projects\/.+\/leads$/.test(sent.url), sent?.url);
  check('Lead carries the unit + source + contact', !!sent?.body?.unitId && /A\.1\.01/.test(sent?.body?.message) && sent?.body?.source === 'unit-page' && sent?.body?.name === 'Test Buyer' && sent?.body?.phone === '0300 1234567', JSON.stringify(sent?.body));
  check('Success message shown', (await p.textContent('[data-lead-dialog]')).includes('Thank you'));
  await p.screenshot({ path: `${S}/day98-success.png` });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  check('Esc closes the modal', !(await p.isVisible('[data-lead-dialog]')));
  const wa = await p.locator('[data-whatsapp-sales]').count();
  check('WhatsApp button only when NEXT_PUBLIC_WHATSAPP is set', process.env.WHATSAPP ? wa === 1 : wa === 0, `${wa} button(s)`);
  await p.goto(`${BASE}/units/t-20-01`, { waitUntil: 'networkidle' });
  check('Sold unit: no Request a call', (await p.locator('[data-request-call]').count()) === 0);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
