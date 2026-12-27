# Developer notes — day by day

Technical notes for whoever works on this code next: **what changed, where, why, gotchas, how to verify.**
User-facing summary: `docs/work-log.md` · P4 report for the PM: `docs/p4-unit-list-report.md` · How to run: `docs/run-guide.md`.

Conventions used below: 🆕 new · 🐞 bug fixed · ⚠️ gotcha · ✅ verify.

---

## Extra work before P4 (outside the roadmap days)

### 2 Nov — Branded login as start screen

- `web/src/app/page.tsx`: `/` now `redirect("/login")` (was `/masterplan`).
- `web/src/views/LoginPage.tsx` + `web/src/components/auth/AuthShell.tsx` (shared split layout, also used by sign-up).
  Exports `authField` / `authButton` class strings for both forms.
- After login → `?next=` (same-site only, `startsWith("/") && !startsWith("//")`) else `/masterplan`.
  If `useSession()` already has a user, the page redirects immediately.
- 🐞 Old page referenced `/brand/header logo file`, which did not exist — logo was broken. Now `/brand/onyx-mark.png`.
- ⚠️ Explorer pages are still public (buyers + SEO). Only `/projects` and `/admin/*` are behind `RequireAuth`.

### 2–3 Nov — Projects saved on the server

- Backend
  - Prisma: `Project.city`, `floors` (default 6), `hotspots Json?`, `updatedAt`. Migration `20261103090000_project_editor`.
  - `backend/src/projects/validate.ts` — `checkProject()` (name 2–60, city ≤ 60, tagline ≤ 200, image = data-URL jpeg/png/webp ≤ 3 MB
    or `https://` / `/` path, floors 1–60, 1–40 pins with unique `[A-Z0-9]{1,3}` codes) and `slugify()`.
  - `AdminStore` got project methods (Prisma + memory implementations, `backend/src/auth/store.ts`).
  - Routes (`backend/src/routes/admin.ts`): `GET /api/projects` (public, only "managed" projects = with pins, no `organizationId`),
    `GET/POST /api/admin/projects`, `PATCH/DELETE /api/admin/projects/:id`. Org-scoped via `orgScope` / `canSeeOrg`; foreign ids → 404.
    Projects without pins (Excel-imported) → `DELETE` returns 409.
  - Permissions: `projects:read` (all roles), `projects:manage` (SUPER_ADMIN, CLIENT_ADMIN) in `auth/access.ts`.
  - ⚠️ Body limit: `app.ts` mounts `express.json({ limit: "4mb" })` on `/api/admin/projects` **before** the global 100 kb parser
    (a parsed body is skipped by later parsers). Error handler now returns 413 / 400 from body-parser instead of 500.
- Web
  - `web/src/lib/projectsApi.ts` — `fetchProjects` (signed in → `/api/admin/projects` = own company; guest → public list),
    `saveProjectRemote`, `deleteProjectRemote`.
  - `AppStore`: `localProjects` (built-in + old browser-only ones) + `remoteProjects`; `saveProject` / `deleteProject` are **async** now.
    Remote projects' demo units are generated with `generateUnits(id, buildings, floors)` (deterministic → same ids on every device).
    Projects reload on the `AUTH_EVENT` (`onyx:auth`), fired by `setToken()` in `lib/auth.ts`.
  - ⚠️ Favourites pruning waits for `projectsReady` — otherwise favourites of remote projects were dropped before they loaded.
  - 🐞 Images in project cards / editor looked almost black (`mix-blend-multiply` on dark theme) — removed.
- ✅ `backend/src/projects/projects.test.ts`.

### 3 Nov — Sign-up, Team page

- Backend: `POST /api/auth/register` (5/min, `ALLOW_SIGNUP=0` disables) → new Organization + CLIENT_ADMIN, returns token like login.
  `GET/POST /api/admin/users`, `DELETE /api/admin/users/:id` (`users:manage`). `backend/src/auth/members.ts` has `checkMember()` and
  `canAssignRole()` (client admins can't create / delete super admins; nobody deletes themselves). Hashes never leave the store
  (`MemberRec` has no `passwordHash`). `/api/auth/me` now includes `organizationName`.
- 🐞 Memory store used `SEED_ADMIN_PASSWORD ?? default` — an empty `SEED_ADMIN_PASSWORD=` line in `.env` crashed `hashPassword` (min 10 chars).
  Now `||`.
- Web: `views/SignupPage.tsx` → `/signup` (after sign-up → `/projects/new`), `views/TeamPage.tsx` → `/admin/team`; Header 👥 button,
  Projects button always visible; menu drawer links.
- ✅ `backend/src/auth/members.test.ts`.

### 3 Nov — 3D backgrounds

- `web/src/components/viewer/SceneBackdrop.tsx`: CSS sky presets `day | dusk | night` (+ ground / fog colours for the 3D scenes),
  `useBackdrop()` (localStorage `onyx.backdrop`, synced between views with the `onyx:backdrop` event), `BackdropSwitcher`.
- `web/src/utils/house3d/ground.ts`: `makeGround(radius, color)` — circle with radial alpha fade.
  ⚠️ `alphaMap` reads the **green channel**: the gradient must be opaque grey-scale (white → black). An rgba-alpha gradient gives a hard edge.
- `ModelViewer`: ground ×9 model size + `THREE.Fog` from the preset so the horizon melts into the sky.
- `HouseScene.setBackdrop(ground, fog)`; ground added to the scene (not `root`, which `clear()` empties).
- 🐞 `House3D` camera stuck between buildings in **dev**: React StrictMode creates the scene twice; `lastProject` was already set by the
  first (disposed) scene, so the second never framed. Fix: reset `lastProject` when a scene is created, and only mark a project as
  framed when it has buildings (units can arrive later).
- Villa / Tower turntables are pre-rendered images — their background is baked in (re-render with `tools/render-frames` to change).

---

## Day 79 — Unit card (17 Dec)

**Spec:** plan thumbnail, type, number, status, section, floor, area, rooms, heart, eye.

- 🆕 `web/src/lib/unitFilters.ts` → `UNIT_TYPES` (T1 Studio … T4 Four-room+, same codes as the backend seed),
  `unitTypeCode(u)` = `u.type` from the API if present, else derived from rooms (clamped 1–4), `unitTypeName()`.
- `Unit` type got optional `type?: string | null` (`web/src/data/units.ts`).
- `UnitCard.tsx`: type next to the code, `Section X · Floor N` line (orientation moved to the stats row with a compass icon so the
  line doesn't truncate), 👁 button.
- 👁 = select the unit + navigate to `/floor-plans` (or `/villa-plans` for building `V`) **with `window.location.search`** so filters survive.
  Chosen over `/units/[slug]` because SEO unit pages only exist for the built-in project.
- i18n keys: `list.section`, `list.view`.

## Day 80 — Filter bar (18 Dec)

**Spec:** area range, rooms, floor dropdowns; "more filters" drawer (section, type, price, status). Filters call the API correctly.

- 🆕 **Single filter model** `UnitFilters` in `web/src/lib/unitFilters.ts` (pure TS, no imports — the backend test imports it):
  `q, status[], rooms[], floor[], section[], type[], areaMin/areaMax (m²), priceMin/priceMax (PKR), sort {field, dir} | null`.
  - `parseFilters(URLSearchParams)` — tolerant (bad values ignored, never throws); reads legacy `amin` (sq ft) / `pmin` / `pmax`.
  - `filtersToParams(f, { forApi })` — **exact API param names** (`backend/docs/api-contract.md`); `forApi` drops `q` (API has no text search).
  - `matchesFilters` / `sortUnits` / `applyFilters` — same rules as backend `queryUnits`: AND between filters, OR inside one,
    no-price units never match a price range and always sort last, ties by natural code (`Intl.Collator numeric`).
  - `activeFilterCount` — search counts as one; sort doesn't count.
- UI (`UnitList.tsx`): bar = Rooms (Any / 1–4 / 5+ → `rooms=5..10`), Floor (1..max floor of the project), Area min–max
  (options in sq ft or m² from `useI18n().areaUnit`, stored in m²). Drawer = Section chips (from the project's units), Type chips
  (only types present), Price min–max, Status (multi), Sort. Quick status chips on top kept (they set a single status).
- 🆕 **Contract test** `backend/src/api/filterContract.test.ts`: 16 filter combinations through the website code **and**
  `parseUnitQuery` + `queryUnits` on the 480-unit seed → same codes, same order; plus URL round-trip, legacy links, active count.
  ⚠️ It imports the web file at run time with `await import(new URL("../../../web/src/lib/unitFilters.ts", import.meta.url).href)`
  so `tsc` (rootDir = backend) doesn't pull it into the build. Keep `unitFilters.ts` import-free.
- Decision #11 (`docs/architecture-decisions.md`) still holds: filtering runs in the browser (instant), the API understands the same URL.
  For 5 000+ units: fetch `GET /api/projects/:slug/units?` + `filtersToParams(f, { forApi: true })` page by page.
- ✅ `cd backend && node --import tsx --test src/api/filterContract.test.ts` (19 tests).

## Day 81 — Filters in URL (19 Dec)

**Spec:** filters in the URL, shareable, back button works; copied URL reproduces the results.

- 🆕 `web/src/components/units/useUnitFilters.ts` — **URL is the source of truth**:
  - discrete changes → `history.pushState(null, "", url)`; search typing (`patch` only `q`) → `replaceState` (no entry per letter);
  - `popstate` → `parseFilters(location.search)` → state;
  - `resync()` is called by `UnitList` when `pathname` changes (the list lives in the explorer layout and survives route changes).
  - ⚠️ Pass `null` as the state arg: Next.js App Router patches `pushState/replaceState` and fills in its own tree state.
    Passing `window.history.state` (old code) can confuse its popstate handling.
- Store-owned params `b` (building), `f` (floor), `fav` stay in the app store, written with `replaceState`; on `popstate` they are
  re-applied from the URL (on first load only if present, so other pages' selections aren't wiped).
- 🐞 **Tab switch lost filters**: `ViewTabs` now appends the current filter params (`FILTER_KEYS` + `fav`, `b`, `f`) to every tab link
  via `useSearchParams()` inside a `<Suspense>` (fallback = tabs without query; needed for static prerender).
- 🐞 **Active tab lost highlight** once links carried a query: `NavLink` in `web/src/lib/router.tsx` compares the path without `?`/`#`.
- 🐞 **Back left the page** (old `replaceState`-only code) — fixed by the push model above.
- ✅ `tools/e2e/day81-url-back-button.js`, `tools/e2e/day81-edge-cases.js` (12 checks).

## Day 82 — Infinite scroll (21 Dec)

**Spec:** "Showing X of Y", load more on scroll, skeleton loaders; smooth with 500 units.

- 🆕 `Showing {x} of {y}` above the list (`aria-live="polite"`), `That's all {y} units` at the end (`list.showing`, `list.end`).
- 🆕 `UnitCardSkeleton` (in `UnitCard.tsx`): 5 while `unitsLoading`, 2 as the infinite-scroll sentinel.
- `IntersectionObserver` root = the list's scroll box (`data-unit-scroll`), `rootMargin: "600px 0px"`, page size 40.
- 🐞 **Jank** (230–634 ms long tasks per page with 486 units): every page re-rendered every card because each card read the store
  context. Fix: `UnitCardView` = `memo`, props only (`fav`, `selected`, stable `toggleFavorite` / `setSelectedId`);
  `UnitCard` stays as the store-connected wrapper (design-system page). Plus `content-visibility: auto` +
  `contain-intrinsic-size: auto 150px` on each `<li>`.
- 🐞 **❤️ jumped the list to the top**: `scoped` depended on `favorites` and the page reset ran on every `filtered` change.
  Now `scoped` depends on favourites only while "favourites only" is on, and the reset is keyed on `listKey`
  (filters + scope + project), not on array identity.
- ⚠️ Measure performance on a **production build** (`next build && next start`). Dev React + this 2-CPU container showed long tasks that
  production doesn't have. Result: 526 units, 14 pages, **0 long tasks > 50 ms**, ❤️ on the last card keeps the scroll position.
- ⚠️ The backend rate limit (300/min/IP) trips when e2e scripts run back to back → `429`; wait a minute.
- ✅ `node tools/e2e/day82-infinite-scroll.js <projectId-with-500+-units>`.

## Day 83 — Empty & reset states (22 Dec)

**Spec:** no-results message, reset button, active filter count.

- 🆕 Active row under the filter bar (only when something is on): badge = `activeFilterCount(filters)` + favourites-only + building;
  removable pills (each clears just its filter); **Reset all** (`resetAll` = `reset()` push + favourites off + building cleared →
  one history entry, so **Back restores** the filters).
- 🆕 `EmptyState` with 3 kinds: `filters` ("Filters on: N" + Reset), `favourites` (none saved), `project` (no units at all).
  i18n: `list.empty*`, `list.reset`, `list.resetAll`.
- "More filters · N" now counts only the drawer's filters (section, type, price, status, sort).
- ✅ `tools/e2e/day83-empty-reset.js` (8 checks).

## Day 84 — Wrap-up (23 Dec)

- Regression: backend `npm test` **128/128**; web `npm run typecheck` + `npm run lint` clean; `next build` OK; Day 81 e2e re-run green.
- Docs: `p4-unit-list-report.md` (PM report + demo script), `work-log.md`, `run-guide.md`, this file; roadmap rows 79–84 updated;
  feature inventory + decision #11 updated; screenshots in `docs/screenshots/`.
- 👤 Open: PM demo + approval.

## Week 15 — list ↔ facade sync (Day 85–90, 24–31 Dec)

### Shared state: why Zustand (the roadmap's question)

- `web/src/store/explorerSync.ts` (Zustand 5) holds only **short-lived view sync**: `mpView` (Villa / Tower / 3D Site, persisted
  in localStorage `onyx.mpView.v2`), `locate` (👁 request + nonce), `match` (ids + `building:floor` keys the filters match),
  `hover` (`{unitId, building, floor, source: "list" | "viewer"}`).
- **Why not the React-context AppStore:** a context re-renders every consumer on every change; hover changes many times a second
  → the whole header / list / viewer would re-render (the Day-82 lesson). Zustand selectors let each card subscribe to a
  **boolean** (`s.hover…=== unit…`) → only cards whose value flips re-render. Also: no provider, callable from three.js handlers
  (`useExplorerSync.getState()`), ~1 kB, easy to test.
- **Why not move everything:** projects, units, favourites and selection work fine in AppStore and are read on few, slow changes.
  Migrating them is a refactor with no user-visible gain right now. Rule of thumb: *fast + view-only → explorerSync; data → AppStore.*
- ⚠️ Memoised cards (`UnitCardView`) must not read the context store. 👁 uses `useLocateUnit()` once in `UnitList` and passes a
  **stable** `onLocate` (latest values in a ref) — a changing callback would re-render every card.

### Day 85 — Favorites (24 Dec)

- `/favorites` (`web/src/views/FavoritesPage.tsx`, layout = `ProjectsShell`, public): groups `favoriteUnits` by `projectId`, price range,
  "Show on masterplan" (`setActiveProject` + `/masterplan?fav=1`), remove, Clear all, empty state.
- AppStore: `favorites` (raw ids, localStorage `aurelia.favorites`), `favoriteUnits` (resolved, newest first), `favoriteCount`
  (raw count while loading), `clearFavorites`, `allUnits`. `storage` event → other tabs follow.
- 🐞 Removed the "drop favourites that no longer exist" effect: after sign-in `fetchProjects` returns only the user's company →
  other projects' unit ids looked unknown → **favourites were deleted**. Unknown ids are now only hidden (page says so).
- Header `FavoritesButton` = link to `/favorites` + `data-fav-count`.
- ✅ `node tools/e2e/day85-favorites.js <customProjectId>`.

### Day 86 — 👁 locate on facade (26 Dec)

- `web/src/components/units/useLocateUnit.ts`: `viewForBuilding()` (V + PA–PE → villa, T → tower, else site; custom projects → site),
  `orientationAz()` (S 0, E π/2, N π, W −π/2 …), `useLocateUnit()` → `setMpView` + `requestLocate` + navigate to `/masterplan` + current query.
- 🐞 Selecting before the route change made the list's store→URL `replaceState` cancel the Next.js navigation. Now
  `MasterplanPage` applies the selection in a **`useLayoutEffect`** on `locate.nonce` (runs before the viewers' passive effects).
- `FrameViewer`: `polyArea()` (shoelace × aspect) per frame → frame where the floor is largest; zoom/pan reset; `select(code, maskFloor)`
  (main villa → mask floor 1, its units are all floor 1); `animate-locate` pulse (index.css `locate-pulse`, 3×); floor-card row
  `aria-current` + `scrollIntoView`. Clears `locate` after handling so a remount doesn't replay it.
- `House3D`: storey opens through the normal selection; `scene.setView(orientationAz(...))` turns the camera.
- ⚠️ Masks are **per floor**, not per unit — the facade highlights the unit's floor + its row in the floor card. Unit-level polygons
  need ID renders per unit (tools/masks).
- ✅ `node tools/e2e/day86-locate.js` (all 18 sections).

### Day 87 — Filter highlight on facade (28 Dec)

- `UnitList` publishes `match` when `activeFilterCount(filters) > 0` or favourites-only (building selection is **not** a filter).
  `null` → nothing dimmed. Cleared on unmount.
- `FrameViewer`: SVG `<mask>` cuts the matching floor polygons out of a dark full-frame rect (`rgb(6 11 24 / .62)`); matches get a
  light-blue stroke + 16 % status fill; `data-match`, `data-filter-dim`, `data-match-note` for tests. Key = `building:unitFloor(maskFloor)`.
- `HouseScene`: `SceneState.match`; per-storey **shell** (`MeshBasicMaterial`, transparent, `depthWrite:false`, slightly larger than the
  storey incl. terrace) — blue 42 % for matches, navy 62 % for the rest. ⚠️ Colouring only `body` (the old tone approach) was invisible:
  windows / trims are shared materials across storeys.
- ✅ `node tools/e2e/day87-filter-highlight.js`.

### Day 88 — Two-way hover sync (29 Dec)

- Cards: `onPointerEnter/Leave` + `onFocus/Blur` → `setHover({source:"list"})`; highlight via boolean selector (`data-hover-sync`).
- `FrameViewer` publishes its local hover as `source:"viewer"` (villa mask floors mapped to unit floor 1) and outlines floors hovered
  in the list. `HouseScene.setExternalHover()` + publish floor / room picks from `onHover`.
- `UnitList`: viewer hover held 350 ms → raise `limit` if needed → `scrollIntoView` (smooth if near, instant if > 2 screens away —
  a smooth scroll over 200 cards takes seconds).
- `setHover` ignores identical values (no store churn on every pointermove).
- ✅ `node tools/e2e/day88-hover-sync.js` (also with `BASE=<production build>`).

### Day 89 — Analytics, PostHog (30 Dec)

- `web/src/lib/analytics.ts`: `initAnalytics()` (ClientRoot), `track()`, `trackDebounced()` (800 ms per key). `posthog-js` init:
  `person_profiles:"identified_only"`, `capture_pageview:"history_change"`, `autocapture:false`, `respect_dnt:true`; `?analytics_debug=1`
  turns on SDK debug logs. No key → nothing sent. Dev / debug: events also in `window.__onyxEvents`.
- Sources: `UnitList` (filter diff → one event per changed filter, result count; reset), `AnalyticsBridge` (`unit_viewed` on any
  selection), `useLocateUnit` (`unit_located`), AppStore `toggleFavorite` (tracked **outside** the state updater — StrictMode runs
  updaters twice), `FavoritesPage` (`favorites_page_viewed`).
- ⚠️ PostHog drops bots: `HeadlessChrome` UA, `navigator.userAgentData.brands`, `navigator.webdriver`. The e2e test fakes a normal
  Chrome and intercepts `https://posthog.e2e.test` (gzip / base64 payloads). It also waits ~4 s before a full reload: PostHog batches
  every ~3 s and hands the rest to `sendBeacon` on unload, which Playwright can't intercept.
- Env: `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` (`web/.env.example`). PostHog collects IP by default — turn off
  "Discard client IP data" in project settings if required.
- ✅ Website with `NEXT_PUBLIC_POSTHOG_KEY=phc_onyx_e2e_test NEXT_PUBLIC_POSTHOG_HOST=https://posthog.e2e.test`, then `node tools/e2e/day89-analytics.js`.

### Day 90 — Wrap-up (31 Dec)

- Regression: backend 128/128; web typecheck + lint; production build; e2e day 81 / 83 / 85–89 green; production: 526 units
  scroll / ❤️ / hover with no long tasks.
- `day81-edge-cases.js` updated for the Day-86 eye (same intent: filters kept, Back works).
- New deps: `zustand@5`, `posthog-js`.

---

## Onyx Renders rebrand + site roads (13 Nov)

- **Brand:** `config/brand.ts` (name, tagline, support e-mail, `colors.teal = #223F45`), `components/ui/Logo.tsx` (`LogoMark` badge +
  `Wordmark` text), assets `public/brand/onyx-mark*.png`, `app/icon.png`, `app/apple-icon.png`, `public/icon-192/512.png`.
  The old name is gone everywhere: browser keys are now `onyx.*` (`onyx.session`, `onyx.mpView.v2`, `onyx.backdrop`, `onyx.lang`,
  `onyx.prefs`), events `onyx:*`, cookie `onyx_session`, debug `window.__onyxEvents`, packages `onyx-renders-web` etc.
  One-time effect: users sign in again and saved view / language / backdrop choices reset to defaults.
- **Theme:** `index.css` ink / accent / canvas tokens moved from navy-blue to onyx-teal; hard-coded blues in AuthShell, Header,
  SceneBackdrop (night), HouseScene (fog, match glow) and FrameViewer (match dim) swapped for the teal equivalents.
- **Tower frames:** renderer look `onyx` (teal fog + dark ground) and `build_masks.py --bg onyx` sky. Same camera → masks.json
  byte-identical in polygons, so locate / match / hover need no change. Command:
  `node render.mjs assets-3d/Test_1.0.web.glb out --frames 36 --look onyx` → `python3 tools/masks/build_masks.py out web/public/renders/tower --bg onyx`.
- **Admin seed:** `admin@onyxrenders.com` / `Onyx@Admin2026` (memory default + server log + seed e-mail); org "Onyx Renders" (`onyx-renders`).
- **Roads (`utils/house3d/roads.ts`):** ring road = rounded-rectangle `ShapeGeometry` with a hole (kerb + asphalt), centre dashes as one
  `InstancedMesh`; driveways = shortest N/S/E/W run from each building to the ring that does not cross another footprint (ties both kept).
  Cars: shared geometry/materials, `perLane` 3–7 by ring length, outer lane forward 9 m/s, inner lane reverse 7.5 m/s, evenly spaced
  (no collisions); arc-length sampling of the lane polyline each frame (`update(dt)`, dt capped at 0.1 s). Not pickable, cleared with
  the site in `clear()`. Lawn/pool start beyond the ring; trees skip `onRoad()`.

## Tower context scene (13 Nov)

- `renderer.html` → `addEstate()` (`--scene estate`, aliases `park` / `tower5`): plaza under the tower, loop road, 5 short
  VELMY-style blocks in an arc (left → back → right, fronts facing the tower), lake ring (wobbly annulus) with a gap at the
  front-right where the exit road leaves, carport garage + parking bay with parked cars, ~60 trees inside, ~2800-pine jungle outside.
- Every context mesh is `buildId: 100` + `noBBox`: black in the ID pass (never a floor mask, but occludes correctly) and ignored
  by camera framing, so the tower is framed exactly as before. Masks rebuilt.
- Flat strips (`ringStrip`) must be CCW seen from above — the shader flips normals of back faces, so reversed winding renders dark.
- `addCity()` (`--scene city`, 44 blocks + 2 lakes) kept as an alternative.
- `--mirror 1`: model facades (true face normal |y| < 0.7) shaded as teal mirror glass — procedural env (zenith / horizon /
  jungle), Fresnel, sun glint; the model's see-through panes are made solid; non-glass model parts get a warm stone albedo.
- HD: rendered at 2880×1620 and downscaled to 640/1280/1920 by `build_masks.py --quality 92` (masks are % coordinates,
  so resolution-independent).

## P5 Week 16 — Unit Detail Page (Day 91–96)

- **One source of truth:** `lib/unitDetail.ts` → `roomSchedule()` (numbered rooms + m², balanced to `unit.area`; villas from
  `VILLA_PLANS`), `unitDims()`, `floorSlot()` (index among the floor's units sorted by code — same as Floor plans page),
  `sitePlanFor()`, `ORIENT_DEG`, `facadeRenderFor()`. Plan badges, legend, key plans and OG image all read it.
- **Share image:** `app/units/[slug]/opengraph-image.tsx` (`next/og` ImageResponse, 1200×630, plan as an SVG data URI, logo
  read from `public/brand`), `twitter-image.tsx` reuses it. `generateMetadata` drops `openGraph.images` so the file image is used.
  Dev writes `og:image` with `localhost`; production uses `metadataBase` (`brand.siteUrl`).
- **PlanViewer:** pointer events (1 = pan, 2 = pinch), wheel only with Ctrl/⌘ (trackpad pinch) or in fullscreen, transform
  written in rAF (no React state per move), `touch-action: pan-y` at 100% so the page still scrolls, `none` when zoomed.
  Fullscreen API with a fixed-overlay fallback (iPhone).
- **Facade:** `lib/server/facade.ts` reads `masks.json` on the server and picks the frame with the largest floor polygon (same
  rule as day 86 locate); overlay = SVG polygons in % coords. Masterplan buildings → drawn elevation (`ElevationView`).
- **Analytics:** +4 events — `unit_shared` (channel), `unit_plan_zoomed`, `unit_plan_fullscreen`, `unit_facade_viewed` (12 total).
- `VillaPlanSvg` got `numberFrom` (numbered badges in programme order).

## P5 Week 17 + luxury restyle (18 Nov)

- **Price setting:** `project.showPrices` (`NEXT_PUBLIC_SHOW_PRICES`, default on) — read by the unit page (panel, meta
  description, JSON-LD offers), OG image, PDF, similar units, /units and the start page. Later: a per-project DB field + admin toggle.
- **Lead modal:** `LeadDialog` got `source` + `title`; `LeadForm` validates name / phone / e-mail before posting.
- **Back navigation:** `components/unit/BackToUnits.tsx` — links into a unit page call `rememberListForBack()` (sessionStorage
  `onyx.backToUnits` = path + query); `/units` mounts `<RememberList />`. Only same-origin paths are accepted.
- **PDF:** `lib/server/brochure.tsx` (react-pdf 4, built-in Helvetica / Times, vector plan via `<Svg>`), route
  `app/units/[slug]/brochure/route.ts`; `serverExternalPackages: ["@react-pdf/renderer"]`, logo traced via
  `outputFileTracingIncludes`. Villas with > 20 rooms shrink the plan and rows to stay on one page.
- **Similar:** `similarUnits()` in `lib/unitDetail.ts` — score ≥ 30, then ±1 room / ±35 % top-up, then nearest sizes.
- **Look:** fonts Inter + Montserrat (200–800) + Cormorant Garamond (`--font-serif`); `sand-*` tokens; `.eyebrow`; start page
  `app/page.tsx` + `components/landing/*`; AuthShell, Dashboard, ViewTabs restyled; page titles use `font-serif`.

## Testing cheat-sheet

```bash
cd backend && npm test                                   # 128 tests (API, auth, projects, members, filter contract)
cd web && npm run typecheck && npm run lint && npm run build
cd tools/e2e && npm install && npx playwright install chromium && npm run all   # needs web :3000 + backend :4000
node day85-favorites.js <customProjectId>   # + day86-locate.js, day87-filter-highlight.js, day88-hover-sync.js, day89-analytics.js
```

Memory-mode backend for local dev: `backend/.env` with `PUBLIC_API_SOURCE=memory` (see `run-guide.md`).
In memory mode `/api/units` is not mounted, so the explorer falls back to the 36 demo units + generated ones (245 total on the built-in project).

## Known gaps / next steps

- PostgreSQL (memory mode loses projects, accounts, leads on restart).
- Server-side unit list for very large projects (see Day 80 note).
- Unit status / Excel import / change password from the UI.
- `next/font/google` needs internet at build time (CI / offline builds fail without it).
- `npm audit` reports 14 moderate/high issues in backend deps (multer 1.x, uuid, glob) — upgrade multer to 2.x.
