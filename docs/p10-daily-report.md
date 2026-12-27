# P10 — Sales Features & Integrations: daily reports

## Day 1 · 07-May-2027 (Fri) · Week 33 · Compare units — DONE
**Goal (roadmap):** select up to 3 units; side-by-side table. **Acceptance:** works.

**What was built**
- "Compare" button on every unit card (next to the heart), in all unit lists.
- Bottom bar shows the picked units (remove one, clear all); a 4th unit is refused with "Up to 3".
- New page `/compare`: 3 units side by side — project, building, floor, type, bedrooms, indoor area, terrace, total area, facing, price, price per area, status. The best value in each row is marked (e.g. lowest price per area, biggest area).
- Each column: open the unit page, save to favourites, remove. "Copy link" shares the exact comparison; the link opens the same units on another device.
- Follows the site's currency (PKR/USD) and area (sq ft/m²) settings; works on phone (table scrolls sideways, labels stay fixed).
- Analytics: compare_added, compare_opened.

**Tests:** new e2e `tools/e2e/p16-compare.js` — 13/13 passed (incl. phone and shared link). Web typecheck clean.
**Files:** store/compareStore.ts, components/units/CompareTray.tsx, views/ComparePage.tsx, app/(app)/compare/*, UnitCard.tsx (button).
**Demo:** p10-day1-compare-units.mp4
**Next (Day 2 · 08-May):** 360° interiors — gyroscope on phones, hotspots between rooms, panoramas per unit type.

---
## P10 plan (weeks 33–35) — status
| # | Date | Feature | Status |
|---|---|---|---|
| 1 | 07-May | Compare units | Done |
| 2 | 08-May | 360° interiors (gyroscope, hotspots) | Next — viewer + hotspots exist, gyroscope to add |
| 3 | 10-May | Day / night switch (view variants + masks) | To do |
| 4 | 11-May | Share favorites by link | To do |
| 5 | 12-May | Gallery (renders + videos per project) | To do |
| 6 | 13-May | Wrap-up: weekly demo | — |
| 7 | 14-May | Window views per floor + orientation | To do |
| 8 | 15-May | Points of interest on site plan | To do |
| 9 | 20-May | Payment plan table | To do |
| 10 | 21-May | Currency switch AED/USD/GBP/PKR (admin rates) | To do |
| 11 | 22-May | Sales office mode | To do |
| 12 | 24-May | Wrap-up: weekly demo | — |
| 13 | 25-May | CRM webhooks + HubSpot | To do (needs HubSpot sandbox access) |
| 14 | 26-May | WhatsApp click-to-chat with unit details | To do (base WhatsApp link exists) |
| 15 | 27-May | Analytics dashboard in admin (match PostHog) | To do (needs PostHog project key) |
| 16 | 29-May | Marketing tags GA / Meta Pixel + consent banner | To do |
| 17 | 31-May | Weekly client report email | To do (email sending exists) |
| 18 | 01-Jun | Wrap-up: weekly demo | — |
