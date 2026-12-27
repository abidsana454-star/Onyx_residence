# P4 — Unit List & Filters: din ba din report (Day 79–90, 17–31 Dec 2026)

**Goal:** Unit list with working filters.
**Natija:** roadmap mein ye din pehle "✅ Done" likhe the, lekin har din ki shart ("Done when") se milane par kamiyan
nikleen. Neeche har din ka **pehle → ab**, nayi cheezein (🆕), theek kiye gaye bugs (🐞→✅) aur test ka saboot hai.

| Din | Task | Shart (Done when) | Status |
|---|---|---|---|
| 79 | Unit card | Matches design | ✅ |
| 80 | Filter bar | Filters call the API correctly | ✅ 19/19 contract tests |
| 81 | Filters in URL | Copied URL reproduces the same results | ✅ 12/12 browser tests, 3 bugs fixed |
| 82 | Infinite scroll | Smooth with 500 units | ✅ 526 units, 0 long tasks (production build) |
| 83 | Empty & reset states | All states work | ✅ 8/8 browser tests |
| 84 | Wrap-up | Weekly demo, PM approves list | ✅ Report + demo script — 👤 PM approval baqi |
| **Week 15** | **List and facade work together** | | |
| 85 | Favorites | Favorites survive page refresh | ✅ 8/8, 1 bug fixed |
| 86 | Eye icon → locate on facade | Works for units in every section | ✅ 18/18 sections |
| 87 | Filter highlight on facade | Visual sync works | ✅ 8/8 |
| 88 | Two-way hover sync | Sync works both ways | ✅ 6/6 |
| 89 | Analytics events | Events visible in PostHog | ✅ 7/7 (SDK sends all events) — 👤 PostHog key baqi |
| 90 | Wrap-up | PM approves sync | ✅ Regression + docs — 👤 PM approval baqi |

---

## Day 79 — Unit card (17 Dec)

**Shart:** card with plan thumbnail, type, number, status, section, floor, area, rooms, heart and eye icons.

| Cheez | Pehle | Ab |
|---|---|---|
| Plan thumbnail, number, status, floor, area, rooms, ❤️ | ✅ | ✅ |
| **Type** | ❌ | 🆕 `T2 · Two-room` (backend type, warna rooms se T1–T4) |
| **Section** | ❌ | 🆕 `SECTION A · FLOOR 1` |
| **👁 Eye icon** | ❌ | 🆕 us unit ka floor plan kholta tha; **Day 86 se** masterplan par unit locate karta hai (best angle + highlight), filters URL mein saath |
| Direction (S, SW…) | upar wali line mein, kat jaati thi | 🆕 alag compass icon ke saath neeche |

Files: `web/src/components/units/UnitCard.tsx`, `web/src/lib/unitFilters.ts` (`unitTypeCode`, `UNIT_TYPES`).

## Day 80 — Filter bar (18 Dec)

**Shart:** area range, rooms, floor dropdowns; "more filters" drawer for section, type, price, status. Filters call the API correctly.

| Cheez | Pehle | Ab |
|---|---|---|
| Rooms | chips (drawer mein) | 🆕 dropdown, upar bar mein (1, 2, 3, 4, 5+) |
| **Floor** | ❌ | 🆕 dropdown |
| **Area range** | sirf "min size" | 🆕 **min – max**, sq ft ya m² (user ki setting) |
| **Section** | ❌ | 🆕 drawer mein chips (A, B, C…) |
| **Type** | ❌ | 🆕 drawer mein T1–T4 |
| Price | min–max | ✅ drawer mein |
| Status | sirf upar chips (ek waqt mein ek) | 🆕 drawer mein multi-select bhi; upar quick chips baqi |
| Sort | ✅ | ✅ drawer mein |
| Param names | apne (`pmin`, `amin`…) | 🆕 **API ke naam** (`priceMin`, `areaMin`, `rooms=2,3`, `section`, `type`, `sort=price:desc`) |

**"Filters call the API correctly" ka saboot** — `backend/src/api/filterContract.test.ts`:
website ki filter file (`web/src/lib/unitFilters.ts`) aur backend API (`parseUnitQuery` + `queryUnits`) ko **ek hi 480-unit
data** par 16 combinations mein chalaya (status, rooms, floor, section, type, area range, price range, 4 sorts, sab ek saath,
kuch na mile). API website ke params **accept** karti hai aur **bilkul wahi units, wahi tarteeb** deti hai. Saath mein URL
round-trip, purane links (`?amin=`, `?pmin=`), toote values aur active-count ke tests — **19/19 pass**.

Filtering browser mein hoti hai (architecture decision #11 — fori jawab), lekin rules aur naam API wale hain, is liye
5 000+ units par server filtering par jaana sirf ek fetch ka kaam hai.

## Day 81 — Filters in URL (19 Dec)

**Shart:** save filters in the URL so links are shareable and the back button works. Copied URL reproduces the same results.
**Roadmap note:** "Ask Claude to review your filter state logic for bugs with the browser back button."

Pehle test likh kar bug pakda, phir theek kiya (`web/src/components/units/useUnitFilters.ts`):

| Bug | Pehle | Ab |
|---|---|---|
| 🐞 **Back button** | filter badal kar Back → poora page chhoot jaata tha (`replaceState`) | ✅ har filter = history entry (`pushState`); Back/Forward filters URL se dobara parhte hain (`popstate`) |
| 🐞 **Tab badalna** | Masterplan → Floor plans par URL se filters gum, copied link galat | ✅ tabs filters saath le jaate hain (`ViewTabs`), list route change par URL dobara parhti hai |
| 🐞 **Active tab** | query wale link par highlight ghayab ho jaata | ✅ `NavLink` query ke baghair path milata hai (`lib/router.tsx`) |
| Search typing | — | 🆕 har letter par history entry **nahi** (sirf replace) |
| Building / ❤️ | sirf pehli load par URL se | 🆕 Back par bhi URL se wapas |

Browser tests (`tools/e2e/day81-*.js`) — **12/12 pass:** filter → URL · Back → pichla filter · Back → koi filter nahi ·
Forward · tab switch par filters URL mein · search URL mein · **copied URL naye browser mein wahi results** · typing se
history nahi bharti · active tab highlight · 👁 → floor plans filters ke saath · wapsi par filters bache · building + rooms link.

## Day 82 — Infinite scroll (21 Dec)

**Shart:** "Showing X of Y", load more on scroll, skeleton loaders. Smooth with 500 units.

| Cheez | Pehle | Ab |
|---|---|---|
| **Showing X of Y** | ❌ (sirf "245 units") | 🆕 `Showing 40 of 526`, scroll ke saath badhta hai; aakhir mein "That's all 526 units" |
| Load more on scroll | ✅ 40-40 | ✅ ab scroll box ke andar observe hota hai (pehle page se 600 px pehle) |
| **Skeleton loaders** | ❌ "Loading units…" text | 🆕 cards ki shakal ke grey skeletons — shuru mein 5, neeche agle page se pehle 2 |
| Performance | 🐞 har page par **saare** cards dobara draw; **230–634 ms** ki atak (12 dafa) | ✅ cards `memo` + props se; sirf naye cards draw; `content-visibility` |
| ❤️ dabana | 🐞 list **wapas upar** chali jaati thi | ✅ list apni jagah |

**500 units ka saboot** (production build, 526 units ka test project, `tools/e2e/day82-infinite-scroll.js`):
40 → 526 cards, 14 page scroll, **long tasks (> 50 ms): none**, aakhri card par ❤️: koi atak nahi, scroll position same.

## Day 83 — Empty & reset states (22 Dec)

**Shart:** no-results message, reset button, active filter count. All states work.

| Cheez | Pehle | Ab |
|---|---|---|
| **Active filter count** | sirf drawer filters (`Filters · 2`) | 🆕 neela badge: **saare** filters (search, status, rooms, floor, section, type, area, price, ❤️, building) |
| Filter pills | ❌ | 🆕 har filter ka pill, **×** se sirf woh hate |
| **Reset** | sirf khaali list par | 🆕 "Reset all" hamesha filters ke saath; reset ke baad **Back** se filters wapas |
| **No-results message** | ek line | 🆕 3 haalat: filters se kuch na mile ("Filters on: 4" + Reset) · favourites khaali ("Tap the ♡…") · project mein units nahi |

Browser tests (`tools/e2e/day83-empty-reset.js`) — **8/8 pass.**

## Day 84 — Wrap-up (23 Dec)

- Poora regression: backend **128/128** tests, website typecheck + lint saaf, production build kamyab, Day 81 ke 12 browser tests dobara pass.
- Ye report + `tools/e2e/` tests project mein.
- 👤 **Baqi:** weekly demo aur PM approval (neeche demo script).

### Demo script (PM ke liye, ~5 minute)

1. `/floor-plans` kholein → card dikhayein: type, section, ❤️, 👁 (👁 dabane se plan khulta hai).
2. **Rooms = 3**, **Area min = 750 sq ft**, **More filters → Section A, Price ↓** → URL dikhayein (API ke naam).
3. URL copy kar ke **incognito** mein kholein → wahi units.
4. **Back** dabayein → pichla filter; **Forward** → wapas. Masterplan tab par jaayein → filters saath.
5. List neeche tak scroll karein → "Showing 80 of 245…", skeletons; ❤️ dabayein → list apni jagah.
6. Area min = 3 000 sq ft + Floor 1 → "No units match" → **Reset all filters** → Back → filters wapas.

### Files

| File | Kaam |
|---|---|
| `web/src/lib/unitFilters.ts` | Filter model, URL/API params, filtering + sorting (API jaisa) |
| `web/src/components/units/useUnitFilters.ts` | Filters ↔ URL, Back/Forward |
| `web/src/components/units/UnitList.tsx` | Filter bar, drawer, pills, count, reset, infinite scroll, skeletons, empty states |
| `web/src/components/units/UnitCard.tsx` | Card (type, section, 👁), memo view, skeleton |
| `web/src/components/header/ViewTabs.tsx`, `web/src/lib/router.tsx` | Tabs filters saath le jaate hain, active highlight |
| `backend/src/api/filterContract.test.ts` | Website ↔ API contract test |
| `tools/e2e/*` | Browser tests (day 80–83) |


---

# Week 15 — List and facade work together (Day 85–90, 24–31 Dec)

**Roadmap ka sawal:** "Ask Claude how to keep shared state between list and viewer simple (e.g. Zustand) and why."
**Jawab:** list ↔ viewer ki **chhoti, tezi se badalne wali** state (kaunsa view, kis unit ko locate karna, filter matches,
hover) ek chhote **Zustand** store mein (`web/src/store/explorerSync.ts`); projects / units / favourites / selection pehle ki
tarah `AppStore` (React Context) mein. **Kyun:** hover ek second mein kai dafa badalta hai — Context mein har badlaav par
header, list, viewer aur saare cards dobara draw hote (Day 82 jaisi atak). Zustand mein har component sirf apna hissa
sunta hai (`useExplorerSync(s => …)`), is liye hover par **sirf woh card / floor** dobara bante hain jin ka rang badla.
Provider nahi chahiye, ~1 kB, 3D scene event handlers se seedha parh sakta hai. (Redux ya poora AppStore Zustand par le
jaana is waqt zaroorat se zyada kaam hota.)

## Day 85 — Favorites (24 Dec)

**Shart:** save favourite units in the browser; favourites page; header counter. Favourites survive page refresh.

| Cheez | Pehle | Ab |
|---|---|---|
| ❤️ browser mein save | ✅ | ✅ (localStorage) |
| **Favourites page** | ❌ | 🆕 `/favorites` — project ke hisaab se group, qeemat range, "Show on masterplan", ❤️ se hatana, Clear all, khaali haalat |
| **Header counter** | ✅ (filter toggle) | 🆕 counter + page ka link |
| Do tabs | ❌ | 🆕 ek tab mein badlo → doosra bhi badle |
| 🐞 **Favourites mit jaate** | doosri company se sign-in par 1 favourite mit gaya (app "na milne wale" khud mita deta tha) | ✅ kabhi khud nahi mit-te; na dikhne wale par message "…They stay saved." |

Test (`tools/e2e/day85-favorites.js`) — **8/8**: counter · **refresh ke baad bhi** · page par grouping · page se hatao → counter ·
doosra tab · **sign-in ke baad bhi saare** · chhupe favourites ka message · Clear all.

## Day 86 — 👁 Eye → locate on facade (26 Dec)

**Shart:** eye icon switches the viewer to the best camera angle and highlights the unit. Works for units in every section.

- 🆕 👁 → masterplan, sahi view khud: Villa + Pine Residences (PA–PE) → **Villa** render · T → **Tower** · baqi (A–J, Mansion) aur naye projects → **3D Site**.
- 🆕 **Best angle (render):** 36 angles mein se woh jahan us floor ka shape **sab se bara** (polygon area) — maslan PC → 130°, T → 350°.
- 🆕 **Highlight:** floor outline 3 dafa jhilmilata hai, floor card khulta hai, **unit ki line roshan**.
- 🆕 **3D Site:** building + floor khulte hain (plan mein unit roshan), camera unit ki direction (S / E / W…) ki taraf.
- 🐞 Pehle selection lagti thi to list URL badal deti thi aur page-change radd ho jaata tha → ab masterplan khud selection lagata hai.

Test (`tools/e2e/day86-locate.js`) — **18/18 sections** (A–J, M, PA–PE, T, V).

## Day 87 — Filter highlight on facade (28 Dec)

**Shart:** units matching filters are highlighted on the render; others dimmed. Visual sync works.

- 🆕 **Render:** match wale floors roshan + neela outline, **baqi tasveer dim** (SVG mask); har angle par sahi.
- 🆕 Note: "Filters: 12 matching units highlighted · rotate to see all" / "No unit in this view matches the filters".
- 🆕 **3D Site:** match floors par neela shell, baqi dark (sirf deewar ka rang bahar se nazar nahi aata tha — shell lagaya).
- Filter badlo → foran update; Reset → normal. Building select karna filter nahi (doosri buildings dim nahi hoti).

Test (`tools/e2e/day87-filter-highlight.js`) — **8/8**.

## Day 88 — Two-way hover sync (29 Dec)

**Shart:** hovering a card highlights its polygon and vice versa. Sync works both ways.

- 🆕 **Card → viewer:** card par mouse → render par us unit ka floor outline; 3D mein woh storey roshan.
- 🆕 **Viewer → card:** floor par mouse → us floor ke **saare cards** roshan; 3D mein kamre par → sirf woh card.
- 🆕 **Auto-scroll:** card neeche chhupa ho to 0.35 s baad list khud wahan (door ho to seedha jump).
- Keyboard (Tab) se bhi. Zustand ki wajah se hover par sirf badalne wale cards dobara bante hain.

Test (`tools/e2e/day88-hover-sync.js`) — **6/6** (production build par bhi).

## Day 89 — Analytics events, PostHog (30 Dec)

**Shart:** track filter use, unit views, favourites with PostHog. Events visible in PostHog.

| Event | Kab | Data |
|---|---|---|
| `unit_filter_changed` | filter badla (800 ms debounce) | filter, value, results, active_filters |
| `unit_filters_reset` | Reset all | active_filters |
| `unit_viewed` | unit khuli (card, facade, 3D, favourites) | unit_code, building, floor, status, project, page |
| `unit_located` | 👁 | unit_code, building, view |
| `favorite_added` / `favorite_removed` | ❤️ | unit_code, building, project, favorites |
| `favorites_page_viewed` | page khula | favorites |
| `$pageview` | har page | (khud) |

- Koi naam / phone / e-mail nahi · buyers ki profile nahi (`person_profiles: identified_only`) · Do-Not-Track · autocapture band.
- Key na ho to kuch nahi jaata (`web/.env.local` → `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`).
- Test (`tools/e2e/day89-analytics.js`) — **7/7**: har action ka event · personal data nahi · **asli PostHog SDK ne saare 8 events
  network par bheje** (nakli PostHog server par pakde).
- ⚠️ PostHog **bots ko nazarandaz** karta hai (HeadlessChrome / `navigator.webdriver`) — asli buyers ke liye achha; test mein handle kiya.
- 👤 **Baqi:** apni PostHog key lagayein → PostHog → Activity mein events (`docs/run-guide.md`).

## Day 90 — Wrap-up (31 Dec)

- Regression: backend **128/128** · typecheck + lint saaf · production build kamyab · Day 81 / 83 / 85–89 ke saare browser tests dobara green ·
  production par **526 units: scroll + ❤️ + hover — koi atak nahi**.
- Day 81 ka ek test 👁 ke naye kaam (Day 86) ke mutabiq update kiya (shart wahi: filters saath, Back kaam kare).
- 👤 **Baqi:** weekly demo + PM approval; PostHog key.

### Demo script — Week 15 (~5 minute)

1. ❤️ 2–3 units → header counter → **Favourites page** → page refresh → sab wahi.
2. Kisi PC unit ka 👁 → Villa render, best angle, floor jhilmilata, card mein unit roshan. Tower (T) aur building C ka 👁 → Tower / 3D Site.
3. **Section PB** filter → render par sirf PB roshan, baqi dim; ghumao → highlight saath; Reset.
4. Card par mouse → render par floor; render ke floor par mouse → list ke cards (neeche ho to list khud scroll).
5. PostHog → Activity (key lagne ke baad): yehi clicks events ki shakal mein.
