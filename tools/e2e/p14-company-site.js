// Onyx Renders website v6.1 (white + Onyx teal): intro curtain, 'from drawing to reality' hero (drawing, model, render, lens),
// studio statement + client logos + numbers, sketch-to-render film, portfolio,
// services, our work (tabs, lightbox, 360° tour), studio map + enquiry form, pricing (PKR / USD, package → form),
// footer, phone menu. Needs website (3000) + backend (4000). SHOTS=<folder> saves screenshots.
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || '';
(async () => {
  let fails = 0;
  const check = (n, ok, i) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${i ?? ''}`); if (!ok) fails++; };
  const shot = (pg, n) => SHOTS && pg.screenshot({ path: path.join(SHOTS, `p14-${n}.jpg`), quality: 75 });
  const go = async (pg, id, wait = 1800) => { await pg.evaluate((i) => document.getElementById(i).scrollIntoView(), id); await pg.waitForTimeout(wait); };
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('onyx.debug', '1'); } catch {} });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${BASE}/?debug=1`, { waitUntil: 'networkidle', timeout: 180000 });
  await p.waitForTimeout(2500);
  // opening sketch + night film hero (plays by itself)
  await p.waitForSelector('[data-intro]', { state: 'detached', timeout: 9000 }).catch(() => {});
  check('intro curtain lifts', await p.locator('[data-intro]').count() === 0);
  check('hero headline: We render homes before they\'re built', (await p.textContent('h1')).replace(/\s+/g, ' ').includes('We render homes'));
  check('nav white over the film hero', /^(rgba?\(255, 255, 255|oklab\(0\.99)/.test(await p.evaluate(() => getComputedStyle(document.querySelector('[data-v6-nav] nav a')).color)));
  check('hero film plays by itself', await p.waitForFunction(() => { const v = document.querySelector('[data-hero-video]'); return v && (v.currentTime > 0.5 || document.querySelector('[data-night-hero]').dataset.ended === '1'); }, null, { timeout: 10000 }).then(() => true, () => false));
  await shot(p, 'hero-film');
  check('next film starts after the first (living room → bedroom)', await p.waitForFunction(() => document.querySelector('[data-night-hero]').dataset.film === '1', null, { timeout: 20000 }).then(() => true, () => false));
  await p.click('[data-hero-daynight=day]'); await p.waitForTimeout(1200);
  check('day / night switch', (await p.getAttribute('[data-night-hero]', 'data-mode')) === 'day');
  await p.click('[data-hero-daynight=night]');
  check('sound pill (off until clicked)', (await p.getAttribute('[data-sound-toggle]', 'data-on')) === '0');
  await p.click('[data-sound-toggle]'); await p.waitForTimeout(400);
  check('sound turns on', (await p.getAttribute('[data-sound-toggle]', 'data-on')) === '1');
  await p.click('[data-sound-toggle]');
  check('WhatsApp button → Awais Khalid', ((await p.getAttribute('[data-whatsapp-float]', 'href')) || '').includes('wa.me/923029855623'));
  await shot(p, 'hero-end');
  await go(p, 'work', 2600);
  check('studio statement (style B)', (await p.textContent('[data-b-hero] h2')).includes('A studio built on excellence'));
  check('hero: client count reaches 156', (await p.textContent('[data-hero-count]')).trim() === '156');
  check('hero: mosaic of 5 renders', await p.locator('[data-hero-tile]').count() === 5);
  await shot(p, 'hero');
  check('nav: 7 links', (await p.locator('header nav[aria-label=Sections] a').allTextContents()).join('|') === 'Home|Renders|Our process|Services|Client area|Pricing|Contact');
  check('brand teal on the main button', await p.evaluate(() => getComputedStyle(document.querySelector('[data-v6-pricing] [data-plan-cta]')).backgroundColor) === 'rgb(17, 64, 70)');
  check('nav readable over the light studio section', await p.evaluate(() => getComputedStyle(document.querySelector('[data-v6-nav] nav a')).color) !== 'rgb(255, 255, 255)');
  const h0 = await p.evaluate(() => document.querySelector('[data-hero-tile="0"]').offsetHeight);
  await p.evaluate(() => window.scrollBy(0, innerHeight * 0.8)); await p.waitForTimeout(900);
  check('hero: tiles grow level on scroll', (await p.evaluate(() => document.querySelector('[data-hero-tile="0"]').offsetHeight)) > h0 * 1.3);
  await shot(p, 'hero-mosaic');
  await p.evaluate(() => document.querySelector('[data-hero-tile="0"]').click()); await p.waitForTimeout(600);
  check('lightbox opens from a hero tile', await p.locator('[data-work-lightbox]').isVisible());
  await p.click('[data-lightbox-play]'); await p.waitForTimeout(300);
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  check('lightbox arrow key → next', /\b2\/5\b/.test(await p.textContent('[data-work-lightbox] p')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  // drawing → model → render section
  await go(p, 'process', 1500);
  await p.click('[data-hero-dot="0"]'); await p.waitForTimeout(1300);
  check('step 1: 2D drawing', (await p.getAttribute('[data-studio-hero]', 'data-step')) === '0');
  await shot(p, 'hero-drawing');
  await p.waitForTimeout(2900);
  check('scan turns it into the 3D model', (await p.getAttribute('[data-studio-hero]', 'data-step')) === '1');
  await p.waitForTimeout(3200);
  check('second scan: photoreal render', (await p.getAttribute('[data-studio-hero]', 'data-step')) === '2');
  await shot(p, 'hero-render');
  check('wire tower animates behind the process section', await p.evaluate(() => { const c = document.querySelector('[data-studio-hero] [data-wire-tower]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 0) n++; return n > 50; }));
  // studio / trust
  await go(p, 'trust', 2600);
  await p.evaluate(() => document.querySelector('[data-stat]').scrollIntoView({ block: 'center' }));
  check('trust: stats count up to 156 clients', await p.waitForFunction(() => [...document.querySelectorAll('[data-stat]')].some((e) => e.textContent.includes('156')), null, { timeout: 8000 }).then(() => true, () => false));
  check('14 client logos (in sliding rows)', await p.evaluate(() => new Set([...document.querySelectorAll('[data-v6-trust] [data-logo] img')].map((i) => i.src)).size === 14));
  await p.evaluate(() => document.querySelector('[data-stat]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(2400);
  check('4 numbers', await p.locator('[data-stat]').count() === 4);
  await shot(p, 'trust');
  // services
  await go(p, 'services', 2000);
  check('6 services', await p.locator('[data-service]').count() === 6);
  await shot(p, 'services');
  // no picture is used in two sections
  const dup = await p.evaluate(() => {
    const where = new Map();
    document.querySelectorAll('main img[src], main video[src]').forEach((el) => {
      const sec = el.closest('section');
      const src = new URL(el.getAttribute('src'), location.href).pathname;
      if (!sec || el.closest('[data-v6-trust]')) return;
      (where.get(src) || where.set(src, new Set()).get(src)).add(sec.id || sec.className.slice(0, 20));
    });
    return [...where].filter(([, s]) => s.size > 1).map(([k, s]) => `${k} in ${[...s].join(', ')}`);
  });
  check('every picture is used in one section only', dup.length === 0, dup.join(' | '));
  check('tower pictures only where planned (walk, mosaic, interiors, services)', await p.evaluate(() => [...document.querySelectorAll('main img[src*="onyx-tower"], main video[src*="films/"]')].every((el) => el.closest('[data-hero-mosaic]') || el.closest('#interiors') || el.closest('#services'))));
  // interiors: full-bleed renders wipe across on scroll
  await go(p, 'interiors', 1200);
  check('interiors: first render full screen', (await p.getAttribute('[data-feature-wipe]', 'data-active')) === '0');
  await p.evaluate(() => { const el = document.getElementById('interiors'); window.scrollTo(0, el.offsetTop + el.offsetHeight - innerHeight); }); await p.waitForTimeout(1500);
  check('interiors: second render wiped in', (await p.getAttribute('[data-feature-wipe]', 'data-active')) === '1');
  // services preview shows real renders and walks through by itself
  await go(p, 'services', 800);
  const sv0 = await p.getAttribute('[data-service-preview]', 'data-shown');
  await p.waitForTimeout(3600);
  check('services: preview changes by itself', sv0 !== (await p.getAttribute('[data-service-preview]', 'data-shown')));
  check('services: preview has renders', await p.locator('[data-service-preview] img').count() >= 4);
  check('trust: teal band', await p.evaluate(() => getComputedStyle(document.querySelector('[data-v6-trust]')).backgroundColor) === 'rgb(17, 64, 70)');
  // 360° room
  await go(p, 'tour', 2500);
  check('360° room viewer', await p.locator('[data-room360] canvas').count() === 1);
  await p.click('[data-daynight=day]'); await p.waitForTimeout(1500);
  check('360°: day / night', (await p.getAttribute('[data-room360]', 'data-mode')) === 'day');
  await shot(p, 'room360');
  // behind the login
  await go(p, 'inside', 1800);
  check('6 locked panes', await p.locator('[data-locked-tile]').count() === 6);
  check('no app screenshots on the public page', await p.locator('img[src^="/product/"]').count() === 0);
  await p.hover('[data-locked-tile] >> nth=1'); await p.waitForTimeout(700);
  await shot(p, 'locked');
  await go(p, 'how', 1400);
  check('3 steps', await p.locator('[data-how-step]').count() === 3);
  // visit
  await go(p, 'visit', 1800);
  check('studio map', await p.locator('[data-visit-map] iframe').count() === 1);
  check('enquiry form', await p.locator('[data-visit-form] textarea').count() === 1);
  await shot(p, 'visit');
  // pricing
  await go(p, 'pricing', 2200);
  check('3 packages', await p.locator('[data-plan]').count() === 3);
  const pkr = await p.textContent('[data-plan=Launch] [data-plan-price]');
  await p.click('[data-currency=USD]'); await p.waitForTimeout(1500);
  const usd = await p.textContent('[data-plan=Launch] [data-plan-price]');
  check('PKR → USD', pkr !== usd && usd.startsWith('$'), `${pkr} → ${usd}`);
  await shot(p, 'pricing');
  await p.click('[data-plan=Launch] [data-plan-cta]'); await p.waitForTimeout(1500);
  check('package button fills the form', (await p.inputValue('[data-visit-form] textarea')).includes('Launch'));
  // price calculator
  await go(p, 'pricing', 800);
  await p.evaluate(() => document.querySelector('[data-price-calculator]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(800);
  await p.click('[data-currency=PKR]');
  const t0 = await p.textContent('[data-calc-total]');
  await p.click('[data-calc="exterior"] [data-calc-plus]'); await p.click('[data-calc-toggle="rush"]'); await p.waitForTimeout(300);
  const t1 = await p.textContent('[data-calc-total]');
  check('calculator updates the estimate', t0 !== t1 && t1.startsWith('Rs'), `${t0} → ${t1}`);
  await shot(p, 'calculator');
  await p.click('[data-calc-send]'); await p.waitForTimeout(1500);
  check('estimate goes into the form', (await p.inputValue('[data-visit-form] textarea')).includes('Estimate from the website'));
  check('contact shows Awais Khalid', (await p.textContent('[data-visit-phone]')).includes('Awais Khalid'));
  // footer
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(1800);
  check('footer', await p.locator('[data-v6-footer]').isVisible());
  await shot(p, 'footer');
  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  // phone
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 120000 }); await m.waitForTimeout(4500);
  await shot(m, 'phone-hero');
  await m.click('[data-nav-menu]'); await m.waitForTimeout(800);
  check('phone: menu opens with 7 links', await m.locator('nav[aria-label="Sections (menu)"] a').count() === 7);
  await shot(m, 'phone-menu');
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
