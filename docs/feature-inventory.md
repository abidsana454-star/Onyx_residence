# Feature inventory (roadmap day 7)

Every screen, control and state of the Onyx Renders buyer site + admin. ✅ built · 🟡 partial · ⬜ planned (phase)

## Buyer site
| Screen | Controls | States | Status |
|---|---|---|---|
| Header | Onyx Renders logo, tabs (Masterplan / Dashboard / Floor plans / 3D Model), PKR·USD + sq ft·m² menu, favourites, menu | active tab, open menu | ✅ |
| Masterplan → **Tower** | turntable render (36 frames), drag / ← → / buttons rotate, wheel / pinch / ± zoom, pan when zoomed, reset; floor hover (status colour + tooltip), floor click → card (units, prices) → open floor plan | loading bar, hint, hover, selected, no-units floor | ✅ |
| Masterplan → **3D Site** | 3D buildings, rotate, building → floor → unit, plan popup | hover, selected, WebGL missing | ✅ |
| Unit list (glass panel / mobile sheet) | search, favourites, status chips, rooms / floor / area-range dropdowns, More filters (section, type, price, status, sort), active-filter pills + count, building/floor chip, collapse | skeleton loading, 3 empty states + reset, infinite scroll with Showing X of Y, URL-synced with Back/Forward | ✅ |
| Unit card | code, type, section, floor, orientation, rooms, sq ft, status, price, favourite, 👁 view plan, mini plan | selected, sold, skeleton | ✅ |
| Dashboard | building tabs, KPIs, status donut, availability by building, floor × building matrix, price per sq ft by floor, unit mix, best value | empty scope | ✅ |
| Floor plans | building + floor picker, clickable SVG plan, unit details, Save, Enquire | hover, selected, sold hatch | ✅ |
| 3D Model | full site / building GLB, rotate, zoom, pan, reset | loading %, error | ✅ |
| Unit page `/units/[slug]` (SEO) | plan, facts, price PKR + USD, lead form, similar units | sold (no form), not found | ✅ |
| Lead form / dialog | name, phone (PK/US), e-mail, message, WhatsApp | sending, field errors, rate-limited, thank-you | ✅ |
| Loading / 404 / error pages | retry, home, details | — | ✅ |
| Compare units, PDF brochure, 360° tours, day/night | — | — | ⬜ P5 / P10 |

## Admin
| Feature | Status |
|---|---|
| Login (e-mail + password, 12 h session, httpOnly cookie) | ✅ API · ⬜ admin UI (P7) |
| Roles: SUPER_ADMIN / CLIENT_ADMIN / SALES_AGENT | ✅ |
| Client data separation (organisation scope on every admin query) | ✅ |
| Excel import / export (role-protected, all-or-nothing) | ✅ |
| Lead inbox API (list, change status) | ✅ API · ⬜ UI (P7) |
| Projects editor (pins on image) | ✅ (browser storage — moves to DB in P7) |
| Users, organisations, custom domains, embed widget | ⬜ P7 / P8 |
