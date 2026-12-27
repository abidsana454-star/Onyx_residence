# Onyx Renders — Developer Notes (Complete)

As of 4 Nov 2026 · for the PM. Deeper technical detail: `developer-notes.md` · report + demo script: `p4-unit-list-report.md` · run guide: `run-guide.md`.

## Summary

P4 (Day 79–90) is built and tested; two items wait on us: the PM demo / approval and the PostHog key.

| Area | Status |
| --- | --- |
| P4 Week 14 — Unit list & filters (Day 79–84) | Done, tested |
| P4 Week 15 — List and facade work together (Day 85–90) | Done, tested |
| Extra work (login, projects, sign-up / Team, 3D backgrounds) | Done, tested |
| Backend tests | 128 / 128 pass |
| Browser tests (Day 80–89) | All pass |
| Bugs found and fixed | 11 |
| Performance | 526 units, no lag (production build) |
| Roadmap overall | 65 done · 12 partly · 13 need a person (of 90) |

The app runs in **memory mode** (no database) until features are complete; PostgreSQL (Neon) goes in before going live.

## Roadmap checklist — P4 Unit List & Filters

Every row of the roadmap sheet (Week 14–15), its "done when" and the result.

| Date | Wk | Goal | Task | Done when | Result |
| --- | --- | --- | --- | --- | --- |
| 17 Dec (Thu) | 14 | Unit list with working filters | Unit card | Matches design | ✅ Type, section, eye added |
| 18 Dec (Fri) | 14 | Unit list with working filters | Filter bar | Filters call the API correctly | ✅ Contract test 19 / 19 |
| 19 Dec (Sat) | 14 | Unit list with working filters | Filters in URL | Copied URL reproduces the same results | ✅ 12 / 12, 3 bugs fixed |
| 21 Dec (Mon) | 14 | Unit list with working filters | Infinite scroll | Smooth with 500 units | ✅ 526 units, 0 long tasks |
| 22 Dec (Tue) | 14 | Unit list with working filters | Empty & reset states | All states work | ✅ 8 / 8 |
| 23 Dec (Wed) | 14 | Unit list with working filters | Wrap-up (weekly demo) | PM approves list | 🟡 Ready — awaiting PM |
| 24 Dec (Thu) | 15 | List and facade work together | Favorites | Favorites survive page refresh | ✅ 8 / 8, 1 bug fixed |
| 26 Dec (Sat) | 15 | List and facade work together | Eye icon → locate on facade | Works for units in every section | ✅ 18 / 18 sections |
| 28 Dec (Mon) | 15 | List and facade work together | Filter highlight on facade | Visual sync works | ✅ 8 / 8 |
| 29 Dec (Tue) | 15 | List and facade work together | Two-way hover sync | Sync works both ways | ✅ 6 / 6 |
| 30 Dec (Wed) | 15 | List and facade work together | Analytics events | Events visible in PostHog | 🟡 SDK verified 7 / 7 — needs PostHog key |
| 31 Dec (Thu) | 15 | List and facade work together | Wrap-up (weekly demo) | PM approves sync | 🟡 Ready — awaiting PM |

## "Ask Claude" items from the roadmap

### Week 14 — "Review your filter state logic for bugs with the browser back button"

Reviewed with failing tests first; three bugs found and fixed:

1. **Back left the page** — filters were written with `replaceState`, so there was no history entry per change. Now each change is a `pushState` and Back / Forward re-read the URL.
2. **Tab switch dropped the filters** — the list kept them but the new page's URL didn't, so a copied link showed different results. Tabs now carry the filter params.
3. **Active tab lost its highlight** once links carried a query. Path matching now ignores the query.

Also checked: search typing adds no history entries; building / favourites filters come back on Back; Back after "Reset all" restores the filters; Back from the eye → masterplan keeps the filters.

### Week 15 — "How to keep shared state between list and viewer simple (e.g. Zustand) and why"

**Answer:** a small **Zustand** store holds only the list ↔ viewer sync — which view is open, the unit to locate, the units the filters match, and the hovered unit / floor. Projects, units, favourites and selection stay in the existing app store.

**Why:**

- Hover changes many times a second. In React Context every component re-renders on every change; with Zustand each card or floor subscribes to its own yes / no value, so only the ones that change re-render (no lag with 526 units).
- The 3D and facade code can read and update it directly from event handlers — no prop drilling, no provider.
- Tiny (~1 kB) and plain functions, easy to test.
- Moving all app data to Zustand would be a refactor with no visible gain right now; it can be done later if needed.

## Work outside the roadmap (2–3 Nov)

### Branded login as start screen — 2 Nov

- **Built:** `/` opens a branded sign-in page (Onyx Renders logo, villa render, highlights, guest option). Redirects to `?next=` or the masterplan after login.
- **Fixed:** the old login page pointed to a logo file that didn't exist.

### Projects saved on the server — 2–3 Nov

- **Built:** header **Projects** → **Add New Project** (name, city, description, image, floors, building pins). Projects are stored on the backend and show on every device.
- **How:** new API `GET /api/projects` (public), `GET/POST /api/admin/projects`, `PATCH/DELETE /api/admin/projects/:id`; organisation-scoped; images up to 3 MB; DB migration adds city, floors, pins.
- **Fixed:** uploaded images looked almost black on the dark theme.
- **Verified:** backend API tests (create, list, edit, delete, other company gets 404).

### Sign-up and Team page — 3 Nov

- **Built:** "Create an account" — every new member gets their own company and sees only their own projects, team and leads. **Team** page to add / remove members (Admin or Sales agent).
- **How:** `POST /api/auth/register`, `GET/POST/DELETE /api/admin/users`; client admins can't create super admins; sign-up can be switched off (`ALLOW_SIGNUP=0`).
- **Fixed:** an empty password line in `.env` crashed the demo login.
- **Verified:** backend tests (two companies isolated, roles enforced, no password hashes returned).

### 3D backgrounds — 3 Nov

- **Built:** sky backdrop (Day / Dusk / Night) and ground behind the 3D Model page and the 3D Site.
- **Fixed:** in development the 3D Site camera got stuck between buildings.

## P4 Week 14 — Unit list & filters (Day 79–84)

### Day 79 — Unit card (17 Dec)

- **Built:** card shows unit number, type (T1–T4), section, floor, area, rooms, facing, status, price, plan thumbnail, favourite and eye icons.
- **How:** one shared helper (`unitFilters.ts`) takes the type from the API, or derives it from the room count.
- **Verified:** visual check against the spec.

### Day 80 — Filter bar (18 Dec)

- **Built:** rooms, floor and area-range (min–max) dropdowns; "More filters" drawer for section, type, price, status and sort.
- **How:** one filter model with the backend API's parameter names and rules (AND between filters, OR inside one); links made before the change still work.
- **Verified:** contract test runs website and API on the same 480 units across 16 filter combinations — identical results and order (19 / 19).

### Day 81 — Filters in URL (19 Dec)

- **Built:** shareable filter links; Back / Forward step through filter changes; search typing doesn't flood the history.
- **How:** the URL is the source of truth (`pushState` per change, `popstate` re-reads); view tabs carry the filters.
- **Fixed:** Back left the page · tab switch lost the filters · active-tab highlight disappeared.
- **Verified:** 12 / 12 browser tests, incl. a copied link opened in a fresh browser.

### Day 82 — Infinite scroll (21 Dec)

- **Built:** "Showing X of Y", skeleton loaders, 40-unit pages, end-of-list message.
- **How:** memoised cards fed by props, so only new or changed cards render.
- **Fixed:** scroll lag up to 634 ms → none · list jumped to the top when a unit was favourited.
- **Verified:** 526 units on a production build — no long tasks.

### Day 83 — Empty & reset states (22 Dec)

- **Built:** active filter count, removable filter pills, always-visible "Reset all", messages for no results, no favourites and empty projects.
- **Verified:** 8 / 8; Back after a reset restores the filters.

### Day 84 — Wrap-up (23 Dec)

- Regression green (backend, typecheck, lint, build). Report, demo script and browser tests in the repo.

## P4 Week 15 — List and facade work together (Day 85–90)

### Day 85 — Favorites (24 Dec)

- **Built:** favourites page grouped by project (price range, show on masterplan, remove, clear all), header counter, sync between browser tabs.
- **Fixed:** favourites were deleted after signing in with another company — now never removed automatically; hidden ones are explained.
- **Verified:** 8 / 8, incl. survival across refresh and sign-in.

### Day 86 — Eye icon → locate on facade (26 Dec)

- **Built:** the eye opens the right view (Villa, Tower or 3D Site), turns to the best camera angle and highlights the floor and the unit.
- **How:** best angle = the frame where the floor's mask polygon is largest; on the 3D Site the camera turns toward the unit's facing (S, E, W…).
- **Fixed:** selecting the unit before the route change cancelled the navigation.
- **Verified:** a unit in each of the 18 sections.
- **Note:** render masks are per floor, so the facade highlights the unit's floor plus its row in the floor card.

### Day 87 — Filter highlight on facade (28 Dec)

- **Built:** floors with matching units stay bright on the render and the 3D Site; the rest is dimmed; updates live and on every angle.
- **How:** an SVG mask on the render; a tinted shell per storey in 3D (wall colour alone wasn't visible).
- **Verified:** 8 / 8.

### Day 88 — Two-way hover sync (29 Dec)

- **Built:** hovering a card outlines its floor; hovering a floor highlights its cards and scrolls the list to them; works with the keyboard too.
- **How:** a small Zustand store with selector subscriptions — only the changed card or floor re-renders.
- **Verified:** 6 / 6; no lag on a production build.

### Day 89 — Analytics with PostHog (30 Dec)

- **Built:** 8 events — filter changed, filters reset, unit viewed, unit located, favourite added / removed, favourites page viewed, page view.
- **How:** explicit events only (no autocapture), no names / phones / e-mails, no buyer profiles, Do-Not-Track respected; nothing is sent without a key.
- **Verified:** 7 / 7; the PostHog SDK delivered every event to a test server.
- **Pending:** our PostHog project key, so events show in PostHog.

### Day 90 — Wrap-up (31 Dec)

- Full regression green; 526 units smooth in production.
- **Pending:** PM demo and approval.

## P5 Week 16 — Unit Detail Page (Day 91–96)

### Day 91 — Unit route & sharing (1 Jan)

- **Built:** every unit page has its own URL, title, description, canonical link, Open Graph + X tags and structured data; a branded **share image per unit** (logo, status, code, rooms · area · floor, price, the unit's plan); WhatsApp / Copy link / phone Share buttons.
- **Verified:** 35 / 35 (4 units: tags, 1200×630 PNG under 300 KB, buttons).
- **Pending:** the real WhatsApp preview can only be checked on the live URL (after deploy).

### Day 92 — Zoomable floor plan (2 Jan)

- **Built:** detailed plan (rooms, doors, windows, terrace, dimensions in m and ft) with drag, pinch, Ctrl/⌘ + scroll, double-tap, + − reset and fullscreen.
- **Verified:** 10 / 10; phone pinch runs at 60 fps (95% of frames ≤ 16.7 ms).

### Day 93 — Room legend (4 Jan)

- **Built:** numbered badges on the plan and a numbered legend with areas; villas list ground and first floor.
- **How:** one room schedule draws both, and the areas are balanced to the unit's advertised area.
- **Verified:** 22 / 22 on 6 units.

### Day 94 — Key plans & compass (5 Jan)

- **Built:** floor key plan (this unit filled among its floor), site key plan (its section filled), compass with the facing arrow.
- **Verified:** 25 / 25 on 5 test units.

### Day 95 — Layouts / Facade toggle (6 Jan)

- **Built:** Layout ↔ Facade tabs; the facade is the render at the best angle with the unit's floor outlined (Tower, Villa, Pine A–E) or a drawn elevation with the unit filled (masterplan buildings); `#facade` links open on the facade.
- **Verified:** 30 / 30.

### Day 96 — Wrap-up (7 Jan)

- Regression green (backend 128/128, earlier browser tests, typecheck, lint); report + demo script in `docs/p5-unit-detail-report.md`.
- **Pending:** PM demo and approval.

## P5 Week 17 — Unit page complete (Day 97–102)

### Day 97 — Info panel (8 Jan)
- **Built:** spec table (unit number, section, floor, type, rooms, bathrooms, areas, orientation, status, price per sq ft); project setting to hide all prices.
- **Verified:** prices shown and hidden — page, Google data, share card, PDF, similar units.

### Day 98 — Request-a-call form (9 Jan)
- **Built:** modal connected to the leads API with success message; WhatsApp button when a number is set.
- **Pending:** e-mail delivery needs the Resend key on the live server.

### Day 99 — Copy link & back navigation (11 Jan)
- **Built:** "Link copied" toast; "Back to all units" keeps the previous filters.
- **Verified:** from masterplan, floor plans and villa plans.

### Day 100 — PDF download (12 Jan)
- **Built:** branded A4 PDF from the server (plan, specs, key plan, compass, contact).
- **Verified:** downloads, A4, one page for apartments and villas.

### Day 101 — Similar units (13 Jan)
- **Built:** 3–4 relevant available homes with the reason on each card.
- **Verified:** 5 units of every kind.

### Day 102 — Wrap-up (14 Jan)
- Regression green; report + demo in `docs/p5-unit-detail-report.md`.
- **Pending:** PM demo and approval. Also for approval (outside the plan): new start page, luxury restyle, name "Onyx Residences".

## Tests and quality

Every day's "done when" is backed by an automated test; all pass as of 4 Nov 2026.

| Test | Covers | Result |
| --- | --- | --- |
| Backend unit + API tests | API, auth, roles, company isolation, projects, members, website ↔ API filter contract | 128 / 128 |
| Day 80 — filter contract | 16 filter combinations, website vs API | 19 / 19 |
| Day 81 — URL + Back | links, Back / Forward, tabs, copied link | 12 / 12 |
| Day 82 — infinite scroll | 526 units, long tasks, scroll position | 0 long tasks |
| Day 83 — empty & reset | count, pills, reset, Back after reset | 8 / 8 |
| Day 85 — favourites | refresh, sign-in, page, tabs | 8 / 8 |
| Day 86 — locate | all 18 sections | 18 / 18 |
| Day 87 — filter highlight | dim / highlight, rotate, live, reset | 8 / 8 |
| Day 88 — hover sync | both directions, auto-scroll, speed | 6 / 6 |
| Day 89 — analytics | events, no personal data, SDK delivery | 7 / 7 |
| Typecheck + lint + production build | whole website | clean |

Browser tests live in `tools/e2e/` and run against the local website and backend. Backend coverage: 99.7 % of lines.

## Technical decisions

| Decision | Why | Alternative not taken |
| --- | --- | --- |
| **Zustand** store only for list ↔ viewer sync (view, locate, filter matches, hover); app data stays in the existing store | Hover changes many times a second — selectors re-render only what changed; no provider; usable from the 3D code | Everything in React Context (re-renders all) · Redux (more code) |
| Filtering in the browser with the **API's exact parameters** | Instant results; the same URL works on the API, so server-side filtering for 5 000+ units is a later switch, not a rewrite | Server filtering only |
| **URL as the source of truth** for filters | Shareable links, working Back button | Filters in memory only |
| **PostHog**, explicit events, no personal data | Product analytics (funnels, retention) with privacy by default | Google Analytics, autocapture |
| **Per-company scoping** on every admin query; other companies' records return 404 | Client data separation | Database row-level security (later) |
| **Memory mode now, PostgreSQL (Neon) before go-live** | Faster feature work; one `.env` line switches to the database | Database from day one |

## Pending items

| Item | Owner | Needed for |
| --- | --- | --- |
| P4 demo and approval (Week 14 + 15) | PM | Closing Day 84 and Day 90 |
| PostHog project key | Us | Day 89 — events visible in PostHog |
| PostgreSQL database (Neon) | Us | Data that survives restarts; go-live |
| Live deployment (web, backend, 3D files) | Us | Demo link for clients |
| Resend key for lead e-mails | Us | Lead notifications |
| Client's own 3D renders | 3D team | Real project on the masterplan |
| Unit status / Excel upload / change password in the admin UI | Dev | Admin self-service |
| Upgrade `multer` 1.x → 2.x | Dev | Security advisory in backend dependencies |

## How to run and demo

**Run locally** (two terminals):

```bash
cd ~/Downloads/onyx-renders/backend && npm run dev   # API on :4000 (memory mode)
cd ~/Downloads/onyx-renders/web && npm run dev       # website on :3000
```

Open `http://localhost:3000` and sign in with the admin account from `backend/.env`.

**Demo script (~10 minutes):**

1. Unit card: type, section, favourite, eye.
2. Filters: Rooms 3 + area range + Section A → copy the URL into a private window → same units; Back / Forward.
3. Scroll to the end: "Showing X of Y", skeletons; impossible filter → empty state → Reset all → Back.
4. Favourite 2–3 units → header counter → favourites page → refresh.
5. Eye on a Pine Residences unit (Villa render), a Tower unit and a building C unit (3D Site).
6. Section PB filter → only PB bright on the render; rotate.
7. Hover a card → floor outlined; hover a floor → cards highlighted and scrolled into view.
8. (After the key is added) PostHog → Activity shows the same actions as events.
