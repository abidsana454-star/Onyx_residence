# Browser tests — Unit list, list ↔ facade sync (P4, day 80–89) + Unit detail page (P5, day 91–95)

Ye tests asli browser (Chromium) mein website chala kar check karte hain ke filters, URL, Back button,
infinite scroll aur empty/reset states theek kaam karte hain. Har line `PASS` ya `FAIL` print karti hai.

## Chalane ka tareeqa

1. Backend aur website chalu hon (README ke mutabiq — `localhost:4000` aur `localhost:3000`).
2. Naye terminal mein:

```bash
cd ~/Downloads/onyx-renders/tools/e2e
npm install
npx playwright install chromium     # sirf pehli dafa
npm run all                          # day 80, 81, 83, 86, 87, 88
```

| Script | Kya check karta hai |
|---|---|
| `day80-filter-bar.js` | Rooms + area + section + sort filter lagata hai, URL aur count print karta hai, screenshot `d80-filters.png` |
| `day81-url-back-button.js` | Filter → URL, **Back / Forward**, tab badalna, search URL mein, **copy kiya hua link naye browser mein** |
| `day81-edge-cases.js` | Search typing se history nahi bharti, active tab highlight, 👁 se floor plan aur wapsi, building wala link |
| `day82-infinite-scroll.js` | "Showing X of Y", aakhir tak scroll, **long tasks (atak)**, ❤️ par scroll position. 500+ units ke project ki id chahiye: `node day82-infinite-scroll.js <projectId>` |
| `day83-empty-reset.js` | Active filter count, pill ka ×, no-results message, Reset, Back after reset, favourites empty |
| `day85-favorites.js <projectId>` | ❤️ counter, **refresh ke baad bhi**, favourites page (project groups), doosra tab, **sign-in ke baad bhi**, Clear all. Koi bhi custom project id do (Projects page / API se) |
| `day86-locate.js` | Har section (A–J, M, PA–PE, T, V) ki ek unit ka 👁: sahi view, floor shape screen par, unit highlight |
| `day87-filter-highlight.js` | Filter → render par match floors roshan, baqi dim; ghumana; live update; Reset |
| `day88-hover-sync.js` | Card → floor outline, floor → cards, mouse hatana, door ka card scroll ho kar nazar aaye, tez hover bina atak |
| `day89-analytics.js` | Events + PostHog SDK network par. Website ko is tarah chalayein: `NEXT_PUBLIC_POSTHOG_KEY=phc_onyx_e2e_test NEXT_PUBLIC_POSTHOG_HOST=https://posthog.e2e.test npm run dev` |

| `day91-unit-share.js` | Unit page: title, description, canonical, Open Graph / X tags, **share image 1200×630 < 300 KB**, JSON-LD, WhatsApp + Copy link buttons |
| `day92-plan-zoom.js` | Plan: +, reset, Ctrl + scroll, drag, double-click, full screen + Esc; **phone pinch** aur frame time |
| `day93-room-legend.js` | Plan ke numbers = list ke numbers, area total = unit ka area (apartments + villas) |
| `day94-key-plans.js` | 5 units: floor key plan par yahi unit, site key plan par yahi building, compass ka rukh |
| `day95-facade-toggle.js` | Facade tab: render par floor outline / building drawing, `#facade` link, Layout wapas |

| `day97-info-panel.js` | Info panel + spec table; `HIDDEN=1 BASE=…` = server with `NEXT_PUBLIC_SHOW_PRICES=0` (no price anywhere) |
| `day98-request-call.js` | Request a call modal → leads API payload, success, validation, sold = no form |
| `day99-copy-back.js` | Copy-link toast; Back to all units returns to the list with its filters |
| `day100-pdf.js` | PDF brochure: download, A4, 1 page, content (needs poppler: `brew install poppler`) |
| `day101-similar.js` | 3–4 similar available homes, relevant, each with a reason |

Sirf unit page ke tests: `npm run unit-page`

Doosra address: `BASE=http://localhost:3001 npm run all`

> Note: backend har IP ko 300 requests/minute deta hai. Bohot jaldi jaldi tests chalane par `429` aa sakta hai — 1 minute ruk kar dobara chalayein.
