# Roadmap status — up to 14 January 2027

✅ Done in code · 🟡 Partly (needs an account, a device or real assets) · 👤 Needs a person (approval, meeting, account)

**Totals:** 77 done · 13 partly · 12 need a person (out of 102) — updated 22 Nov (Day 1–3 done by Sana, Day 14 lint done, Day 30 Lighthouse partly).

> **P6 (Days 103–114, availability grid + clickable CAD floor plans):** done by Sana in her folder (AvailabilityGrid,
> SvgFloorPlan, `docs/cad-svg-standard.md`, `tools/validate-svg.mjs`) — not yet entered in the totals.
>
> **M1 (Days 115–126) — 30 Nov:** all code / tools / templates ready (`docs/m1/README.md`). Waiting for people: the real
> client's files (115), database + staging (116), PM approvals (118, 120), real-browser testing (121), accounts for
> production (124), client demo (125), launch (126).
>
> **Outside the plan (22 Nov):** big-file uploads, project 3D model with unit plans, interior 360° tour and company privacy links were built on request — see `p6-new-features-report.md`. They wait for PM approval and are not counted in the totals above.

| Day | Date | Phase | Task | Status | Where / note |
|---|---|---|---|---|---|
| 1 | 16 Sep | P0 | Kickoff & roadmap walkthrough | 👤 Needs you | Kickoff with PM — people task |
| 2 | 17 Sep | P0 | Accounts & access | 👤 Needs you | Accounts / 2FA — people task |
| 3 | 18 Sep | P0 | Machine setup | 👤 Needs you | Machine setup on the Mac |
| 4 | 19 Sep | P0 | Refresher: Next.js + TypeScript | ✅ Done | Project is Next.js + TypeScript |
| 5 | 21 Sep | P0 | Refresher: PostgreSQL + Prisma | ✅ Done | Prisma + PostgreSQL schema & migrations |
| 6 | 22 Sep | P0 | Weekly wrap-up | 👤 Needs you | Weekly demo to PM |
| 7 | 23 Sep | P0 | Feature inventory | ✅ Done | docs/feature-inventory.md |
| 8 | 24 Sep | P0 | Buyer user stories | ✅ Done | docs/user-stories-buyer.md (26 stories) |
| 9 | 25 Sep | P0 | Admin & client user stories | ✅ Done | docs/user-stories-admin.md |
| 10 | 26 Sep | P0 | Data model draft | ✅ Done | docs/data-model.md (ER diagram) |
| 11 | 28 Sep | P0 | Data model review | 👤 Needs you | PM approval of data model |
| 12 | 29 Sep | P0 | API contract + wrap-up | ✅ Done | backend/docs/api-contract.md |
| 13 | 30 Sep | P0 | Architecture decisions | ✅ Done | docs/architecture-decisions.md |
| 14 | 01 Oct | P0 | Repository setup | 🟡 Partly | ESLint config added — run `npm run lint` once on the Mac |
| 15 | 02 Oct | P0 | Branching & CI | ✅ Done | .github/workflows/ci.yml — needs GitHub repo |
| 16 | 03 Oct | P0 | Environments | 🟡 Partly | .env.example for local; staging DB needs a Neon/Supabase account |
| 17 | 05 Oct | P0 | Deploy staging | 👤 Needs you | Vercel + Cloudflare R2 accounts → deploy |
| 18 | 06 Oct | P0 | README + wrap-up | ✅ Done | README.md |
| 19 | 07 Oct | P1 | Review Figma designs | 👤 Needs you | No Figma file shared — design done in code (dark luxury) |
| 20 | 08 Oct | P1 | Design tokens & theming | ✅ Done | Onyx Renders tokens in index.css |
| 21 | 09 Oct | P1 | Base components I | ✅ Done | Design system page (dev only) |
| 22 | 10 Oct | P1 | Base components II | ✅ Done | Base components |
| 23 | 12 Oct | P1 | Languages setup | 🟡 Partly | Language system ready; Arabic dropped — English only (your decision) |
| 24 | 13 Oct | P1 | Wrap-up | 👤 Needs you | Designer/PM approval |
| 25 | 14 Oct | P1 | Split layout | ✅ Done | Floating glass panel layout 1280–2560 px |
| 26 | 15 Oct | P1 | Header | ✅ Done | Header |
| 27 | 16 Oct | P1 | View tabs | ✅ Done | Tabs = real URLs |
| 28 | 17 Oct | P1 | Mobile layout | ✅ Done | Mobile bottom sheet |
| 29 | 19 Oct | P1 | Loading & error states | ✅ Done | Loading / 404 / error |
| 30 | 20 Oct | P1 | Wrap-up | 🟡 Partly | Run Lighthouse after deploy |
| 31 | 21 Oct | P2 | Database schema | ✅ Done | Prisma schema |
| 32 | 22 Oct | P2 | Seed script | ✅ Done | npm run db:seed (+ admin user) |
| 33 | 23 Oct | P2 | Standard Excel template | ✅ Done | backend/templates/units-template.xlsx |
| 34 | 24 Oct | P2 | Excel import | ✅ Done | Excel import with error report |
| 35 | 26 Oct | P2 | Excel export | ✅ Done | Excel export |
| 36 | 27 Oct | P2 | Tests + wrap-up | ✅ Done | Backend tests (+ new auth tests) |
| 37 | 28 Oct | P2 | Project API | ✅ Done | Project API |
| 38 | 29 Oct | P2 | Units list API | ✅ Done | Units list API with filters |
| 39 | 30 Oct | P2 | Unit detail API | ✅ Done | Unit detail API |
| 40 | 31 Oct | P2 | Caching | ✅ Done | Caching + ETag |
| 41 | 02 Nov | P2 | API tests | ✅ Done | API tests ≥ 80 % |
| 42 | 03 Nov | P2 | Wrap-up | ✅ Done | Postman collection |
| 43 | 04 Nov | P2 | Login | ✅ Done | POST /api/auth/login, logout, me |
| 44 | 05 Nov | P2 | Roles & permissions | ✅ Done | Roles + permission tests |
| 45 | 06 Nov | P2 | Client data separation (CRITICAL) | ✅ Done | Organisation scope + isolation tests |
| 46 | 07 Nov | P2 | Leads API | ✅ Done | POST /api/projects/:slug/leads + spam blocking |
| 47 | 10 Nov | P2 | Lead emails | 🟡 Partly | Resend e-mail ready — needs RESEND_API_KEY |
| 48 | 11 Nov | P2 | Security review + wrap-up | ✅ Done | Security review: tokens, rate limits, headers, 404 for foreign data |
| 49 | 12 Nov | P3 | Viewer research | ✅ Done | Decision: pre-rendered turntable (docs/architecture-decisions.md) |
| 50 | 13 Nov | P3 | Frame loader | ✅ Done | Progressive frame loading |
| 51 | 14 Nov | P3 | Arrow navigation | ✅ Done | Arrow buttons + ← → keys |
| 52 | 16 Nov | P3 | Drag to rotate | ✅ Done | Drag to rotate (mouse + touch) |
| 53 | 17 Nov | P3 | Responsive image sizes | ✅ Done | 640 / 1280 / 1920 WebP by screen |
| 54 | 18 Nov | P3 | Wrap-up | 🟡 Partly | Demo uses renders from your GLB; real D5 renders later |
| 55 | 19 Nov | P3 | Coordinate system | ✅ Done | % coordinate system |
| 56 | 20 Nov | P3 | Section markers | ✅ Done | Floor shapes stay aligned on resize |
| 57 | 21 Nov | P3 | Zoom & pan | ✅ Done | Zoom + pan (wheel, pinch, buttons) |
| 58 | 23 Nov | P3 | Hints & tooltips | ✅ Done | Hint + floor tooltip |
| 59 | 24 Nov | P3 | Performance pass | 🟡 Partly | Test on a real phone |
| 60 | 25 Nov | P3 | Wrap-up | 👤 Needs you | PM approval |
| 61 | 26 Nov | P3 | Mask data format | ✅ Done | docs/mask-pipeline.md + masks.json |
| 62 | 27 Nov | P3 | SVG overlay | ✅ Done | SVG overlay |
| 63 | 28 Nov | P3 | Hover & status colours | ✅ Done | Status colours from data |
| 64 | 30 Nov | P3 | Click → popup card | ✅ Done | Floor card popup |
| 65 | 01 Dec | P3 | Hand-drawn test masks | ✅ Done | Generated masks (better than hand-drawn) |
| 66 | 02 Dec | P3 | Wrap-up | 👤 Needs you | PM approval |
| 67 | 03 Dec | P3 | ID render test (with 3D team) | ✅ Done | ID render from GLB (floor colours) |
| 68 | 04 Dec | P3 | Colour map export | ✅ Done | colormap.json |
| 69 | 05 Dec | P3 | Contour extraction | ✅ Done | OpenCV contours |
| 70 | 07 Dec | P3 | Convert to mask JSON | ✅ Done | masks.json loads in viewer |
| 71 | 08 Dec | P3 | Batch processing | ✅ Done | 36 frames masked automatically |
| 72 | 09 Dec | P3 | Pipeline doc + wrap-up | ✅ Done | docs/mask-pipeline.md |
| 73 | 10 Dec | B1 | Buffer: carried-over tasks (1) | 🟡 Partly | Buffer |
| 74 | 11 Dec | B1 | Buffer: carried-over tasks (2) | 🟡 Partly | Buffer |
| 75 | 12 Dec | B1 | Buffer: carried-over tasks (3) | 🟡 Partly | Buffer |
| 76 | 14 Dec | B1 | Buffer: technical debt | 🟡 Partly | Buffer |
| 77 | 15 Dec | B1 | Buffer: documentation update | ✅ Done | Docs updated |
| 78 | 16 Dec | B1 | Phase checkpoint review | 👤 Needs you | Checkpoint review with PM |
| 79 | 17 Dec | P4 | Unit card | ✅ Done | Card + type, section, 👁 eye (re-checked 3 Nov, docs/p4-unit-list-report.md) |
| 80 | 18 Dec | P4 | Filter bar | ✅ Done | Area range, rooms, floor + drawer (section, type, price, status); API param names; website↔API contract test 19/19 |
| 81 | 19 Dec | P4 | Filters in URL | ✅ Done | Back/Forward + tab-switch bugs fixed; copied URL reproduces results (tools/e2e, 12/12) |
| 82 | 21 Dec | P4 | Infinite scroll | ✅ Done | Showing X of Y, skeletons; 526 units with no long tasks (production build) |
| 83 | 22 Dec | P4 | Empty & reset states | ✅ Done | Active filter count + pills, Reset all, 3 empty states (8/8) |
| 84 | 23 Dec | P4 | Wrap-up | 👤 Needs you | Report + demo script ready (docs/p4-unit-list-report.md) — PM approval |
| 85 | 24 Dec | P4 | Favorites | ✅ Done | Favourites page + header counter; survive refresh and sign-in (8/8) |
| 86 | 26 Dec | P4 | Eye icon → locate on facade | ✅ Done | Right view, best camera angle, floor + unit highlighted; all 18 sections (tools/e2e/day86) |
| 87 | 28 Dec | P4 | Filter highlight on facade | ✅ Done | Matching floors bright, rest dimmed — render + 3D site (8/8) |
| 88 | 29 Dec | P4 | Two-way hover sync | ✅ Done | Card ↔ floor both ways, list auto-scroll; Zustand sync store (6/6) |
| 89 | 30 Dec | P4 | Analytics events | 🟡 Partly | PostHog events wired + SDK verified (7/7) — needs our PostHog project key |
| 90 | 31 Dec | P4 | Wrap-up | 👤 Needs you | Regression green; report + demo script — PM approves sync |
| 91 | 01 Jan | P5 | Unit route & sharing | 🟡 Partly | Own URL + meta + per-unit Open Graph image + share buttons (35/35) — real WhatsApp preview after deploy |
| 92 | 02 Jan | P5 | Zoomable floor plan | ✅ Done | Pan, pinch, Ctrl+scroll, double-tap, fullscreen; phone pinch 60 fps (10/10) |
| 93 | 04 Jan | P5 | Room legend | ✅ Done | Numbered rooms + areas, same numbers on the plan, adds up to unit area (22/22) |
| 94 | 05 Jan | P5 | Key plans & compass | ✅ Done | Floor key plan, site key plan, compass — 5 test units correct (25/25) |
| 95 | 06 Jan | P5 | Layouts / Facade toggle | ✅ Done | Render at best angle with the floor outlined / elevation; #facade link (30/30) |
| 96 | 07 Jan | P5 | Wrap-up | 👤 Needs you | Regression green; docs/p5-unit-detail-report.md + demo script — PM approves page |
| 97 | 08 Jan | P5 | Info panel | ✅ Done | Spec table + price on/off project setting, tested both ways |
| 98 | 09 Jan | P5 | Request-a-call form | 🟡 Partly | Modal → leads API, success, WhatsApp button — e-mail needs the Resend key (live) |
| 99 | 11 Jan | P5 | Copy link & back navigation | ✅ Done | Toast; back returns to the list with its filters |
| 100 | 12 Jan | P5 | PDF download | ✅ Done | Server A4 PDF (react-pdf), one page for every unit |
| 101 | 13 Jan | P5 | Similar units | ✅ Done | 3–4 relevant available homes with reasons |
| 102 | 14 Jan | P5 | Wrap-up | 👤 Needs you | Regression green; report + demo — PM approves page |
