# P4 Update — Unit List & Filters (Day 79–90)

**Status:** Days 79–83 complete and tested · Day 84 wrap-up done · **Waiting for PM demo & approval**

**Day 79 — Unit card ✅**
Added unit type (e.g. T2 · Two-room), section, and an eye icon (from Day 86 it locates the unit on the masterplan). Card already had plan thumbnail, number, status, floor, area, rooms and favourite.

**Day 80 — Filter bar ✅**
New dropdowns for rooms, floor and area range (min–max). "More filters" drawer for section, type, price, status and sort. Filters use the same parameter names as the backend API; a contract test confirms the website and API return identical results (19/19 tests pass).

**Day 81 — Filters in URL ✅**
Filters are saved in the URL, so copied links reproduce the same results. Fixed 3 bugs: the back button now steps through filters, filters are no longer lost when switching tabs, and the active tab highlight works (12/12 browser tests pass).

**Day 82 — Infinite scroll ✅**
Added "Showing X of Y", skeleton loaders and an end-of-list message. Fixed scroll lag (up to 634 ms before) and the list jumping to the top when a unit was favourited. Tested with 526 units: smooth, no lag.

**Day 83 — Empty & reset states ✅**
Active filter count, removable filter pills, an always-visible "Reset all" button, and clear messages for no results, no favourites and empty projects (8/8 tests pass).

**Day 84 — Wrap-up ✅**
Full regression passed (backend 128/128 tests, typecheck, lint, production build). Report, demo script and developer notes are in the `docs` folder.

**Next:** 5-minute demo and PM approval (demo script in `docs/p4-unit-list-report.md`).


---

# Week 15 Update — List and facade work together (Day 85–90)

**Status:** Days 85–89 complete and tested · Day 90 wrap-up done · **Waiting for PM demo & approval** · PostHog key needed

**Day 85 — Favorites ✅**
New favourites page (grouped by project) and header counter. Favourites survive refresh and sign-in; fixed a bug that deleted favourites after signing in with another company (8/8 tests).

**Day 86 — Eye icon → locate on facade ✅**
The eye icon opens the right view (Villa, Tower or 3D Site), turns to the angle where the unit's floor is largest, and highlights the floor and unit. Tested for units in all 18 sections.

**Day 87 — Filter highlight on facade ✅**
Floors with units matching the list filters are highlighted on the render and 3D site; everything else is dimmed. Updates live and on every angle (8/8 tests).

**Day 88 — Two-way hover sync ✅**
Hovering a card outlines its floor in the viewer; hovering a floor highlights its cards and scrolls the list to them (6/6 tests).

**Day 89 — Analytics (PostHog) ✅**
Tracking filter use, unit views, locate, favourites and page views — no personal data. The PostHog SDK sends all events (verified on a test server). Needs our PostHog project key to show in PostHog.

**Day 90 — Wrap-up ✅**
Full regression passed (backend 128/128, typecheck, lint, production build, all browser tests). Smooth with 526 units in production.

**Shared state decision:** list ↔ viewer sync uses a small Zustand store, so hover and highlight updates re-render only what changes; app data stays in the existing store.

**Next:** demo and PM approval; add the PostHog key.
