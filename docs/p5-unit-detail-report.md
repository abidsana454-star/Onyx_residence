# P5 — Unit Detail Page · Week 16–17 (1–14 Jan 2027, Day 91–102)

Goal of the week: **a page per unit with plans and key plans** — `/units/<code>` (e.g. `/units/t-20-01`).

| Day | Date | Task | Done when | Status | Result |
|---|---|---|---|---|---|
| 91 | Fri 1 Jan | Unit route & sharing | WhatsApp link preview shows correctly | 🟡 | Own URL, title, description, canonical, Open Graph + X card, **per-unit share image** (1200×630 PNG, ~115 KB), JSON-LD; WhatsApp / Copy link / phone Share buttons — **35/35**. Real WhatsApp preview needs the live URL (👤 after deploy). |
| 92 | Sat 2 Jan | Zoomable floor plan | Smooth zoom on phone | ✅ | Pan (drag), pinch, Ctrl/⌘ + scroll, double-tap, + − reset, fullscreen (iPhone fallback) — **10/10**; phone pinch p95 frame **16.7 ms** (60 fps). |
| 93 | Mon 4 Jan | Room legend | Matches the plan | ✅ | Numbered badges on the plan = numbered legend; areas add up to the unit's indoor area; villas: ground + first floor programme — **22/22** (6 units). |
| 94 | Tue 5 Jan | Key plans & compass | Correct highlight for 5 test units | ✅ | Floor key plan (this unit filled), site key plan (section filled), compass (facing arrow) — **25/25** on 5 units. |
| 95 | Wed 6 Jan | Layouts / Facade toggle | Toggle works | ✅ | Facade = render at the best angle with the unit's floor outlined (Tower, Villa, Pine A–E) or a drawn elevation with the unit filled (masterplan buildings); `#facade` link opens on it — **30/30**. |
| 96 | Thu 7 Jan | Wrap-up | PM approves page | 👤 | Regression green (backend 128/128, day 83/86/88 browser tests, typecheck, lint). Demo script below. |

## What the "Ask Claude" step produced — SEO meta tags + Open Graph images

| Piece | Where | What it does for the business |
|---|---|---|
| `<title>` + meta description | `generateMetadata` in `web/src/app/units/[slug]/page.tsx` | Google shows *"Apartment T.20.01 · 2 rooms, 958 sq ft \| Onyx Renders"* and a one-line summary with price + status → more clicks from search. |
| Canonical URL | same | One official address per unit → Google doesn't split ranking between copies. |
| Open Graph + X tags | same | WhatsApp / Facebook / LinkedIn / X know the title, description, link and picture to show. |
| **Share image per unit** | `web/src/app/units/[slug]/opengraph-image.tsx` (+ `twitter-image.tsx`) | A branded card made automatically for every unit: logo, status, unit code, rooms · area · floor, price, the unit's own plan. New units get one with no designer. |
| Structured data (JSON-LD) | page | Apartment / villa listing with price + availability, and breadcrumbs → Google can show rich results. |
| Sitemap | `web/src/app/sitemap.ts` (already) | Every unit page listed for Google. |

## Demo script (5 minutes)

1. Open `/units/a-1-01` → plan with numbered rooms, legend under it (numbers match), price, facts.
2. **Zoom:** press +, Ctrl + scroll, drag, double-click, fullscreen (Esc to leave). On a phone: pinch.
3. **Where it is:** floor key plan (A.1.01 filled, A.1.04 next to it), site key plan (A filled), compass "Faces South".
4. **Facade:** tab → for `/units/t-20-01` the tower turns to the best angle with floor 20 outlined; for `/units/c-1-03` the elevation shows C.1.03 filled. Copy the URL (ends `#facade`) → opens on the facade.
5. **Share:** WhatsApp button → chat with the link; "Copy link". Show `docs/screenshots/p5-d91-share-card-*.png` = what WhatsApp will show.
6. Villa: `/units/v-01` → ground + first floor plans, 18 rooms, both floors in the legend.

## Tests

```bash
cd tools/e2e
node day91-unit-share.js      # meta tags, share image, share buttons
node day92-plan-zoom.js       # zoom / pan / fullscreen + phone pinch smoothness
node day93-room-legend.js     # plan numbers = legend, areas add up
node day94-key-plans.js       # 5 units: floor + site highlight, compass
node day95-facade-toggle.js   # facade render / elevation, #facade links
```

## Notes / limits

- **No domain yet (17 Nov):** `onyxrenders.com` is not ours, so it is no longer the default. Share buttons send the address
  the page is open on; `siteUrl` = `NEXT_PUBLIC_SITE_URL` → Vercel production address → `http://localhost:3000`.
  Set `NEXT_PUBLIC_SITE_URL` once a domain is bought.
- **WhatsApp needs a public URL.** WhatsApp's servers download the card; `localhost` can't be reached. After deploy, paste a unit link in WhatsApp (or check it with the Facebook Sharing Debugger / opengraph.xyz). In local dev Next writes `og:image` as `localhost`; the production build uses `NEXT_PUBLIC_SITE_URL` (brand `siteUrl`).
- WhatsApp caches a preview per URL — after changing a unit, the old card can show for a while.
- The 15 villas share one villa render, so the villa facade highlights that home for every villa unit.
- Masterplan buildings (A–J, M) have no per-floor render → drawn elevation instead of a photo.
- Plans are procedural ("indicative layout"); real CAD plans can replace them later.


---

# Week 17 (8–14 Jan 2027, Day 97–102) — unit page complete with lead form and PDF

| Day | Date | Task | Done when | Status | Result |
|---|---|---|---|---|---|
| 97 | Fri 8 Jan | Info panel | Price shows/hides from setting | ✅ | Title, section, floor, unit number, status + **spec table** (type, rooms, bedrooms, bathrooms, indoor / terrace / total area, orientation, price per sq ft). Project setting `NEXT_PUBLIC_SHOW_PRICES` (1 / 0) hides every price — page, Google description + structured data, share card, PDF, similar units, start page. Tested both ways. |
| 98 | Sat 9 Jan | Request-a-call form | Test lead arrives by email | 🟡 | **Request a call** → modal on the leads API (unit, source `unit-page`, name, phone, e-mail); success message; checks in the browser before sending; **WhatsApp** button when `NEXT_PUBLIC_WHATSAPP` is set; no button for sold units. E-mail arrival needs the Resend key on the live server (👤). |
| 99 | Mon 11 Jan | Copy link & back navigation | Both work | ✅ | Copy link → toast "Link copied". **Back to all units** returns to the exact list the buyer came from, filters included (masterplan, floor plans, villa plans, /units). |
| 100 | Tue 12 Jan | PDF download | PDF downloads and prints correctly on A4 | ✅ | `/units/<code>/brochure` → branded **A4 PDF** drawn in code (react-pdf, vector): header, title, status, price (setting), plan with numbered rooms, room list, specifications, floor key plan, compass, sales contact, page link. Apartments and all villas fit on **one A4 page**. |
| 101 | Wed 13 Jan | Similar units | Suggestions are relevant | ✅ | 3–4 **available** homes of the same kind, scored by same rooms, ±15 % size, ±20 % price, same building, nearby floor, same orientation; each card says why ("Same size", "Same building", "Next size up · +333 sq ft"). |
| 102 | Thu 14 Jan | Wrap-up | PM approves page | 👤 | Regression green; this report; demo below. |

### Demo (Week 17, 5 minutes)

1. `/units/a-1-01` → right panel: title, status, price, spec table.
2. **Request a call** → fill name + phone → "Thank you" (lead appears on the Leads page).
3. **PDF brochure** → opens / downloads an A4 page — print preview shows one page.
4. **Copy link** → toast. Then go to Floor plans, pick Building B · Floor 2, open a unit (📄), press **Back to all units** → same building and floor again.
5. Scroll to **Similar homes** — the reasons on each card.
6. Price setting: in `web/.env.local` set `NEXT_PUBLIC_SHOW_PRICES=0`, restart → every price becomes "Price on request".

### Tests

```bash
cd tools/e2e
node day97-info-panel.js                                  # prices shown
HIDDEN=1 BASE=http://localhost:3101 node day97-info-panel.js   # against a server started with NEXT_PUBLIC_SHOW_PRICES=0
node day98-request-call.js
node day99-copy-back.js
node day100-pdf.js            # needs pdfinfo / pdftotext (poppler)
node day101-similar.js
```

### "Ask Claude" step — A4 PDF layout in code

The roadmap asks to design a clean A4 PDF in code and compare it with the designer's version. The code version is
`web/src/lib/server/brochure.tsx` (react-pdf, the option the Tech Stack sheet lists). 👤 Compare it with the designer's
brochure; colours, fonts and the block order are all in that one file.

### Note for the PM — outside the roadmap (needs approval)

On 18 Nov the developer also asked for a **new start page** (`/`), a **luxury restyle** of the login and dashboard and
the whole app (serif headlines, sand colours), and the project name **Onyx Residences**. These are not in the Daily Plan —
per the rules they go to the PM as a scope change / v2 item for approval.
