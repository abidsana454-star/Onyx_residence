# Developer Notes — Week 15 (24–31 Dec 2026)

**24 Dec — Favorites ✅**
Favourites page, header counter, and sync between browser tabs.
Saved in the browser; fixed a bug that deleted favourites after sign-in.
Tests 8/8: favourites survive refresh and sign-in.

**26 Dec — Eye icon → locate on facade ✅**
The eye opens the right view (Villa / Tower / 3D Site) and highlights the unit's floor.
The best camera angle is the frame where the floor looks biggest.
Tests 18/18: works in every section.

**28 Dec — Filter highlight on facade ✅**
Floors matching the filters stay bright; everything else is dimmed.
Works on the render and the 3D Site, and updates live.
Tests 8/8.

**29 Dec — Two-way hover sync ✅**
Hovering a card outlines its floor; hovering a floor highlights its cards.
Uses a small Zustand store, so only changed items re-render (no lag).
Tests 6/6.

**30 Dec — Analytics (PostHog) 🟡**
Tracks filters, unit views, locate and favourites, with no personal data.
The SDK sends all 8 events (verified on a test server).
Pending: our PostHog key.

**31 Dec — Wrap-up 🟡**
All tests green (backend 128/128, browser tests, production build).
Smooth with 526 units.
Pending: PM demo and approval.
