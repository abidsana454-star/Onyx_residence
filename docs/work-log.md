# Work log — Claude ke saath kiya gaya kaam (2–3 Nov 2026)

Is file mein woh sab hai jo is chat mein banaya, badla, ya bataya gaya — taake sab kuch project ke andar mehfooz rahe.
Chalane ki commands: **`docs/run-guide.md`** · P4 ki din ba din report: **`docs/p4-unit-list-report.md`**.

---

## 1. Branded login page — start screen (2 Nov)

- `localhost:3000` ab seedha **login page** kholta hai (`web/src/app/page.tsx` → `/login`).
- Naya design: left side villa render + Onyx Renders mark + tagline + 3 khoobiyan; right side poora **Onyx Renders**
  logo, "Welcome back", e-mail / password (labels, aankh 👁 se password dikhana), gradient **Sign in** button,
  **"Explore … as a guest"**, support e-mail. Mobile par sirf form.
- 🐞 Bug fix: purana login page `header logo file` mangta tha jo maujood hi nahi tha → logo toota hua tha.
- Login ke baad masterplan (ya `?next=` wala page). Pehle se logged in ho to form skip.
- Files: `web/src/views/LoginPage.tsx`, `web/src/components/auth/AuthShell.tsx`.

## 2. Projects — server par save (2–3 Nov)

- Header mein **Projects** button (ab hamesha nazar aata hai) → `/projects` → **+ Add New Project**.
- Project: naam, **city**, **short description**, image upload, floors per building, image par click kar ke building pins.
- Projects **backend par save** hote hain → har device / browser par dikhte hain (pehle sirf us browser mein).
- Card par **Saved on server** / **This browser only** badge, edit ✏️, delete 🗑.
- 🐞 Fix: uploaded images card / editor mein bohot andheri dikhti thin (multiply blend) — ab saaf.
- API: `GET /api/projects` (public) · `GET/POST /api/admin/projects` · `PATCH/DELETE /api/admin/projects/:id`
  (SUPER_ADMIN, CLIENT_ADMIN; har company sirf apne projects). Image limit 3 MB.
- Database: migration `20261103090000_project_editor` (city, floors, hotspots, updatedAt).
- Files: `backend/src/projects/*`, `backend/src/routes/admin.ts`, `web/src/lib/projectsApi.ts`, `web/src/store/AppStore.tsx`,
  `web/src/views/ProjectsPage.tsx`, `web/src/views/ProjectEditorPage.tsx`.

## 3. Naye members — sign-up + Team page (3 Nov)

- Login page par **"Create an account"** → `/signup`: naam, company, e-mail, password (min. 10 characters).
  Har naye member ki **apni company (organisation)** banti hai, woh **Admin** hota hai aur sirf apne projects / team / leads dekhta hai.
  Account bante hi seedha **Add project**.
- **Team page** (`/admin/team`, header mein 👥): members add / remove — role **Admin** (projects + team + leads) ya
  **Sales agent** (sirf leads). Apne aap ko remove nahi kar sakte; client admin super admin nahi bana sakta.
- Sign-up band karna ho: backend `.env` mein `ALLOW_SIGNUP=0`.
- API: `POST /api/auth/register` · `GET/POST /api/admin/users` · `DELETE /api/admin/users/:id` · `/api/auth/me` mein company ka naam.
- 🐞 Fix: `.env` mein khaali `SEED_ADMIN_PASSWORD=` se demo login toot jaata tha — ab demo password par wapas aata hai.
- Files: `backend/src/auth/members.ts`, `backend/src/auth/store.ts`, `web/src/views/SignupPage.tsx`, `web/src/views/TeamPage.tsx`.

## 4. 3D models ke peeche background (3 Nov)

- **3D Model** page aur masterplan **3D Site**: sky backdrop + model ke neeche zameen jo kinaron par aasman mein mil jaati hai.
- **Day / Dusk / Night** buttons (browser yaad rakhta hai). Villa / Tower renders ka background tasveer mein hi hai.
- 🐞 Fix: dev mode mein **3D Site** ka camera buildings ke beech phans jaata tha (React scene do dafa banata hai) — ab theek frame hota hai.
- Files: `web/src/components/viewer/SceneBackdrop.tsx`, `web/src/utils/house3d/ground.ts`, `ModelViewer.tsx`, `House3D.tsx`, `HouseScene.ts`.

## 5. P4 — Unit List & Filters, Day 79–84 (3 Nov)

Poori tafseel: **`docs/p4-unit-list-report.md`**. Khulasa:

| Din | Kya hua |
|---|---|
| 79 Unit card | 🆕 Type (T1–T4), Section, 👁 eye (plan kholta hai), direction icon |
| 80 Filter bar | 🆕 Floor, area **min–max**, section, type, multi-status; API ke param naam; **19/19** website ↔ API contract tests |
| 81 URL | 🐞→✅ Back button, tab switch par filters gum, active tab highlight; **12/12** browser tests |
| 82 Infinite scroll | 🆕 "Showing X of Y", skeletons; 🐞→✅ 230–634 ms atak → **0** (526 units), ❤️ par list upar nahi jaati |
| 83 Empty & reset | 🆕 poora active count, pills ×, Reset all hamesha, 3 empty messages; **8/8** tests |
| 84 Wrap-up | Report, demo script, regression (backend 128/128), `tools/e2e` |

## 5b. P4 Week 15 — List aur facade saath kaam karein, Day 85–90 (4 Nov)

Poori tafseel: **`docs/p4-unit-list-report.md`** (Week 15). Khulasa:

| Din | Kya hua |
|---|---|
| 85 Favorites | 🆕 Favourites page + header counter; 🐞→✅ sign-in par favourite mit jaata tha; **8/8** |
| 86 👁 locate | 🆕 sahi view + best angle + floor/unit highlight; **18/18 sections** |
| 87 Filter highlight | 🆕 match floors roshan, baqi dim (render + 3D); **8/8** |
| 88 Hover sync | 🆕 card ↔ floor dono taraf, list auto-scroll; **6/6** |
| 89 PostHog | 🆕 8 events, koi personal data nahi, SDK ne bheje; **7/7** — 👤 key baqi |
| 90 Wrap-up | regression green, production par 526 units bina atak |

**Roadmap ka sawal (shared state):** list ↔ viewer ki tez badalne wali cheezein **Zustand** store mein (hover par sirf badalne
wale card / floor dobara bante hain), baqi data pehle wale AppStore mein — wajah report aur `developer-notes.md` mein.

## 6. Tests ki haalat (3 Nov)

- Backend: **128/128** (`cd backend && npm test`) — projects, sign-up/team, website↔API filter contract samet.
- Week 15 browser tests: `tools/e2e/day85-…` se `day89-…` tak — sab green (4 Nov).
- Website: `npm run typecheck` + `npm run lint` saaf; `npm run build` kamyab.
- Browser tests: `tools/e2e/` (README wahan).

## 7. Admin ko is app se kya faida (jaisa chat mein bataya)

1. **Projects ek jagah** — image, pins, floors, city khud add karein, programmer ke baghair; har company ke apne.
2. **Buyer khud ghar dhoondta hai** — masterplan, 3D, floor plans, villa plans; live qeemat / status / size.
3. **Leads seedha admin tak** — enquiry form → Leads page (New → Contacted → Won / Lost); e-mail Resend key se.
4. **Team** — Admin aur Sales agent ke alag ikhtiyar.
5. **Excel se inventory** — import / export.
6. **Sales dashboard** — available / reserved / sold, qeemat range, price per sq ft.
7. **Google SEO** — har unit ka apna page.
8. **Professional image** — branded login, 3D, Day/Dusk/Night.

## 8. Agle qadam (baqi)

1. **Database (PostgreSQL)** — sab se zaroori; abhi memory mode mein restart par projects / accounts / leads mit jaate hain.
   Neon (free) par `DATABASE_URL` → `npx prisma migrate deploy` → `npm run db:seed`.
2. **Live deploy** — GitHub repo → Vercel (web) + Render / Railway (backend) + Cloudflare R2 (3D files).
3. **Resend key** — lead e-mails.
4. Website se: unit status badalna, Excel upload, **change password**.
5. WhatsApp number (`NEXT_PUBLIC_WHATSAPP`).
5b. **PostHog key** (`NEXT_PUBLIC_POSTHOG_KEY`) — Day 89 ke events PostHog mein dekhne ke liye.
6. 👤 PM: P4 demo + approval, data model / design / P3 reviews.

## 8b. Onyx Renders rebrand + sadkein aur gaariyan (13 Nov)

- **Naam:** purana naam → **Onyx Renders** (header, login, sign-up, loading screen, footer, e-mails, tab icon / favicon).
  Demo buildings: Onyx Tower, Onyx Villa.
- **Logo:** client ka logo → `web/public/brand/onyx-mark.png` (safed gol badge par teal), `onyx-mark-white.png`,
  `onyx-mark-teal.png`; saath mein "ONYX RENDERS" likha hua (`components/ui/Logo.tsx`). Purane logo hata diye.
- **Rang:** poori site logo ke teal **#223F45** par — neela (navy / blue) hata kar gehra onyx-teal background, teal buttons /
  highlights (`web/src/index.css` tokens + login gradient + 3D night sky / fog).
- **Tower background:** tower ke 36 frames dobara render kiye — naya gehra teal aasman + onyx zameen
  (`render.mjs … --look onyx` → `build_masks.py … --bg onyx`). Floor masks bilkul pehle jaise (1116/1116 same) → click / 👁 waise hi.
- **Admin login:** `admin@onyxrenders.com` / `Onyx@Admin2026` (backend default, `.env.example`, seed, run guide).
  Company ka naam: **Onyx Renders**. Purani `.env` ho to `docs/run-guide.md` → "Onyx Renders update".
- **3D Site — sadkein + gaariyan:** saari buildings ke gird do-lane **ring road** (beech mein safed dashes, kinaron par kerb),
  har building se ring tak **driveway** (sab se chhota seedha rasta jo kisi doosri building se na guzre; mansion ke dono taraf),
  aur **gaariyan** dono lanes mein chalti hain (bahar wali ek taraf, andar wali doosri taraf; headlights / tail-lights raat mein
  chamakti hain). Lawn / pool sadak ke baahar khisak gaye, ped sadak par nahi lagte. File: `web/src/utils/house3d/roads.ts`.
- **Purana naam bilkul khatam:** code, docs, package names, browser keys, folder / zip ka naam — sab `onyx` / Onyx Renders.
  (Ek dafa dobara login karna padega.)
- Baqi sab waisa hi: filters, favourites, 👁 locate, hover sync, projects, team, leads.
- Tests: backend **128/128**, typecheck + lint saaf.

## 8c. Tower ke gird khoobsurat mahol (13 Nov)

- **Tower** view ab akela tower nahi (villa view jaisa mahol):
  - tower ek plaza par, gird hari lawn aur ek gol sadak;
  - **5 chhoti demo buildings** — baayen, peeche-baayen, peeche, peeche-daayen, daayen (rukh tower ki taraf);
  - in ke peeche **chaaron taraf jheel**, ek taraf **khaali jagah** jahan se sadak baahar nikalti hai (gaari nikal sake);
  - sadak ke paas **garage** (chhat + parking bay) jis mein **gaariyan khadi** hain;
  - jheel ke baahar **ghana pine jungle**.
- Chhoti buildings, garage, ped sirf mahol hain — **koi unit nahi**, click / hover / 👁 sirf tower ke floors par.
- Background Onyx teal aasman; zameen hari.
- **Tower ka rang (HD):** safed ki jagah **teal mirror glass** (aasman / jungle ka aks, sooraj ki chamak), balconiyan aur
  base halke **stone** rang mein. Render 2880×1620 par, 1920 par chhota kar ke (zyada saaf), quality 92.
- Command: `node render.mjs assets-3d/Test_1.0.web.glb out --frames 36 --width 2880 --height 1620 --look onyx --scene estate --mirror 1` →
  `python3 tools/masks/build_masks.py out web/public/renders/tower --bg onyx --quality 92`.

## 8d. P5 Week 16 — Unit Detail Page, Day 91–96 (14 Nov)

Poori tafseel: **`docs/p5-unit-detail-report.md`**. Khulasa:

| Din | Kya hua |
|---|---|
| 91 Sharing | 🆕 har unit ki apni share image (WhatsApp card), poore meta tags, WhatsApp / Copy link; **35/35** — 👤 asli WhatsApp preview live link par |
| 92 Zoom plan | 🆕 kheenchna, pinch, Ctrl + scroll, double-tap, full screen; phone par 60 fps; **10/10** |
| 93 Rooms | 🆕 plan par numbers = neeche list, area total unit ke barabar; villas ke dono floors; **22/22** |
| 94 Key plans | 🆕 floor ka naqsha (unit roshan), site ka naqsha (building roshan), compass; **25/25** |
| 95 Facade | 🆕 Layout ↔ Facade; render par unit ka floor (best angle) ya building ki drawing; **30/30** |
| 96 Wrap-up | purane tests green, report + demo script — 👤 PM approval |

**Share link ka pata (17 Nov):** domain abhi nahi li, aur `onyxrenders.com` hamari nahi (WhatsApp link wahan 404 deta tha).
Ab WhatsApp / Copy link wahi pata bhejte hain jahan page khula ho; Vercel par Vercel ka pata khud lagta hai. Domain lene ke baad
`web/.env.local` / Vercel mein `NEXT_PUBLIC_SITE_URL=https://apni-domain.com`.

**Unit page tak kaise pahunchein (17 Nov):** app ke andar se — units list ke har card par **📄 icon** (👁 aur ❤️ ke beech),
Floor plans mein unit chun kar **"Full unit page"**, Villa plans mein villa khol kar **"Full villa page"**, masterplan par
chune hue unit ki patti mein **"Details"**. Ya seedha address: `localhost:3000/units/a-5-01`.

Files: `web/src/lib/unitDetail.ts`, `web/src/lib/server/facade.ts`, `web/src/components/unit/*`,
`web/src/app/units/[slug]/page.tsx`, `opengraph-image.tsx`, `twitter-image.tsx`; tests `tools/e2e/day91-…` se `day95-…`.

## 8e. Naya design + P5 Week 17 (18 Nov)

**Naya design (video ke reference par — Pyzhevsky / FIND jaisa luxury look):**
- **Start page** `localhost:3000/`: poori screen par tower, ONYX RESIDENCES bare patle huroof mein, scroll karne par tower
  360° ghoomta hai, Residences (Tower / Villas / Pine) asli qeemat aur availability ke saath, estate (jheel, jungle,
  parking), Location (minute cards), numbers, kaala footer jis mein bara ONYX. Neeche kone mein "3D Area map".
  Login ab `localhost:3000/login` par (header mein "Sign in").
- **Login / sign-up:** tower estate ki poori tasveer, ONYX RESIDENCES, serif line, numbered khoobiyan, safed pill button.
- **Dashboard:** serif title + "Live", patle bare numbers wale KPI (neeche progress line), patla donut, patli bars,
  buildings 2 columns mein. 🐞 Fix: availability matrix ke khaane khiske hue the (Tower / Villa columns) — ab sahi;
  khaali floors laal "0/0" ki jagah khaali.
- **Poori app:** Cormorant Garamond serif font (titles), Montserrat ke patle weights, sand rang ke tokens, menu mein
  chuna tab safed. Sab CSS variables mein (client ki hidayat: per-client theming).
- **Naam:** Aurelia Residences → **Onyx Residences**.
- ⚠️ Ye roadmap se bahar hai — PM se approval lena (rule: "Only the PM can change the plan").

**P5 Week 17 (Day 97–102):** info panel + qeemat on/off setting, Request a call, Copy link toast + Back (filters ke
saath), A4 PDF brochure, Similar units. Tafseel: `docs/p5-unit-detail-report.md`.

## 8f. Start page par nayi photo + chalta hua smog (19 Nov)

- **Start page** `localhost:3000/` ki pehli screen par ab nayi building ki photo hai (`web/public/renders/onyx-hero.webp`,
  phone ke liye `onyx-hero-960.webp`, purane browsers ke liye `.jpg`).
- **Smog animation:** neeche left aur right kone se asli dhuein jaise baadal uthte, ghoomte aur aahista gayab hote hain
  (`web/src/components/landing/SmogCanvas.tsx`, canvas). Beech ka hissa saaf rehta hai, is liye
  **ONYX RESIDENCES** saaf parha jata hai. Mouse ke saath halka sa hilta hai, screen se bahar ho to ruk jata hai,
  "reduce motion" wale users ko ruka hua smog dikhta hai.
- Title ab photo ke neeche wale hisse mein hai, peeche halka andhera, thora mota font. 3D Area map card, Scroll aur
  "Select an apartment" pehle jaise.
- **Test:** `tools/e2e/home-hero-smog.js` (`npm run home`) — desktop + phone: 12/12 PASS (photo, title, smog dono kono
  mein, beech saaf, smog hil raha hai, koi error nahi). Typecheck aur lint saaf.
- Screenshots / video: `docs/screenshots/home-hero-smog-desktop.png`, `-phone.png`, `home-hero-smog.mp4`.
- Wapas rakhe: `docs/week17-output/` (Week 17 report PDF + 2 sample brochures) aur
  `docs/Onyx_Platform_Development_Roadmap_reviewed.xlsx` (Daily Review) — ye pichle folder mein nahi the.
- ⚠️ Photo agar Onyx Renders ka apna render nahi hai to live se pehle iske istemal ki ijazat confirm karein.
  Ye bhi roadmap se bahar ka design kaam hai — PM ko batana.

## 8g. 4 naye features: bari files, project 3D model, interior 360°, privacy (22 Nov)

- **Bari files:** kitni bhi size — tukron (parts) mein upload, 3 ek saath, internet tootne par resume. Abhi local folder
  (`backend/storage`), live par Cloudflare R2 (`STORAGE_DRIVER=r2`). Database mein sirf record.
- **Project 3D model:** editor mein .glb upload → `/3d-model` par wahi model; unit par click → naqsha, qeemat, interior tour;
  floor picker; availability rang. Server GLB ke andar unit names parhta hai (A-1-01 / A.1.01 …) aur batata hai kitne units mile.
- **Interior 360°:** har unit type ki tour (All units / 1–5 Bed / Villa …), kamron ke beech darwaze ke teer, unit page par button.
- **Privacy:** har company ka link `/c/<company>`, project Public/Private, doosri company ko Onyx demo ya kisi aur ka project nazar nahi aata,
  file links 2 ghante mein expire.
- **Tests:** backend 140/140 (naye: `privacy.test.ts`, `storage.test.ts`), e2e `p6-media-privacy.js` 23/23, purane e2e dobara pass,
  typecheck + lint saaf, production build OK.
- Report: `docs/p6-new-features-report.md` · notes: `developer-notes-p6.md`, `-roman.md` · screenshots `docs/screenshots/p6-*.jpg`.
- ⚠️ Roadmap se bahar — PM approval chahiye. R2 account aur Neon live se pehle. Memory mode mein restart par file records khatam
  (files folder mein rehti hain).

## 8h. Baqi kaam step by step — lint, Lighthouse, roadmap P5 tak (22 Nov)

- Roadmap file P5 (Day 102) tak set: Daily Review 77 Done · 13 Partly · 12 PM/meeting wale (`docs/Onyx_Platform_Development_Roadmap_reviewed.xlsx`).
  Aap ki galti se badli cells theek (Day 1 task, Day 18, Day 19 date).
- **Day 14** (zero lint errors): ✅ — lint 0 errors, build OK.
- **Day 30** (Lighthouse 90+): start page 69 → **93**, unit page **93**. Explorer pages abhi 61–78 — staging par dobara naapna. Report: `docs/lighthouse-2026-11-22.md`.
  Smog ab sirf CSS se chalta hai (dekhne mein wahi), PostHog page ke baad load hota hai, logo 6 KB.
- Baqi Partly kaam accounts par ruke hain: staging deploy (Vercel + backend host + Neon + R2), Resend key, PostHog key, real phone test.

## 8i. M1 — Pilot launch tayyari, Days 115–126 (30 Nov)

- **Day 115–116:** `tools/pilot/pilot.mjs check | import` — assets checklist, units import (dry run, naye sections), frames → masks
  (naya versioned folder), SVG naqshe check + copy, logo / naam / rang → `web/src/config/pilot.json`. Practice folder: `docs/m1/sample-pilot/`.
- **Day 117:** 8 pipeline masle theek (`docs/m1/issues-log.md`): JPG renders + meta.json (`tools/pilot/prep_frames.py`),
  1 saal cache wali purani tasveerein, naye sections (`?createBuildings=1`, `?dryRun=1`), naqsha file ka ghalat naam,
  `DEFAULT_PROJECT` ghalat naam, seed se live data mitne ka khatra (`SEED_FORCE`, `SEED_DEMO_UNITS=0`).
- **Day 118:** branding `pilot.json` se — naam, shehar, client, logo, accent rang (8 shades khud), prices. Start page / login /
  header / tower ka naam ab hard-coded nahi.
- **Day 119:** `/admin/qa` Content QA page — har unit: data, 3D mask, CAD naqsha + person tick + CSV. Demo mein asal masla pakra:
  tower floor 33 kisi frame mein clickable nahi.
- **Day 121:** `tools/e2e/m1-device-matrix.js` — 4 devices × fast / slow 4G × 6 steps = **48/48 pass**, `docs/m1/device-matrix.md`.
- **Day 123:** `tools/perf/lighthouse.mjs` → `docs/m1/performance-report.md`; masterplan pehli load 3.85 → 0.93 MB; start page slow 4G 2.8 s.
- **Day 124:** `docs/m1/production-setup.md` + `.github/workflows/db-backup.yml` (raat ko backup, secret lagne par).
- **Day 120/125/122/126:** demo script + feedback, bug log, launch checklist, retrospective templates (`docs/m1/`).
- Step by step (Roman): `docs/m1/pilot-guide-roman.md`. Tests: backend 140/140, `m1-content-qa.js` 8/8, device matrix 48/48,
  typecheck + lint saaf, production build OK.

## 9. Screenshots

`docs/screenshots/` — login, projects, add project, sign-up, team, 3D Site (day / dusk), 3D Model (day / night),
aur P4 ke har din ke screenshots (unit card, filter bar, skeleton, scroll, active filters, empty state).

## 8j — Reels-style start page (Rise section + film slot)
- `web/src/components/landing/riseScene.ts` + `RiseSection.tsx`: scroll-driven 3D — plot → tower builds floor by floor → camera rises → dusk. Level counter, stop captions/images from `pilot.json → rise`. Lazy-loaded; reduced-motion / no-WebGL fallback = still render. Checked desktop 1440 + phone 390, no console errors.
- `FilmSection.tsx`: film slot for Onyx Renders MP4s (`pilot.json → films.items`), hidden while empty, preload none, plays when visible.
- `docs/reels/onyx-renders-asset-list.md`: what to get from Onyx Renders. Preview: `docs/screenshots/rise-preview.mp4`.
- Next (needs PM OK): plan → 3D lift on unit page; numbered full-screen menu + count-up numbers + "Reach us" footer.

## 8k — Scroll story from the real render + new hero picture
- User didn't like the grey 3D build → replaced: `RiseSection.tsx` now uses three same-framed pictures (sketch → render wipes in floor by floor behind a light line → camera moves in → night). No three.js; `riseScene.ts` removed.
- New hero picture (user upload, 438×626) upscaled to `public/renders/hero/` (3× Lanczos + sharpen). Desktop: sharp picture full height in the middle, blurred copy on the sides.
- `tools/story/make_story.py` (sketch), `tools/story/night_from_glass.py` (night: GrabCut silhouette + hand-marked glass bands).
- `pilot.json → rise` gained width/height; stops re-written for the new building (7 floors).
- Previews: `docs/screenshots/story-desktop.mp4`, `story-phone.mp4`.

## 8l — Onyx Renders files (Magnolia Trace + villa renders)
- Analysed GLB (Magnolia Trace site, 73 MB → 7.2 MB via gltf-transform metalrough + optimize + ground removed), floor-plan PDF (Unit A 3bd 1124 sf, Unit B 2bd 1101 sf; 4-plex A·B·B·A), site plans (65 units / 15 buildings), 37 villa renders, 4 reference reels.
- `tools/film/make_film.py`: stills → cinematic MP4 (moves, cross-fades, captions), landscape + vertical. Villa film in the start-page film slot.
- 3D Model page: "Magnolia Trace" model option. Plans → `web/public/floor-plans/magnolia/`. Data → `docs/magnolia/units.json`. Plan → `docs/magnolia/README.md`.

## 8m — Villa walk-through on scroll (reference 3)
- `TourSection.tsx` + `pilot.json → tour`: one full-screen render per stop (9 rooms), cross-fade + slow push-in, caption + level counter (Arrival 00 → Ground floor 01 → Lower level -1). Renders in `web/public/renders/villa/` (git-ignored). Previews `docs/screenshots/tour-desk.mp4`, `tour-phone.mp4`.

## 8n — Magnolia Trace project page (brand palette)
- `/magnolia-trace` (`views/MagnoliaProject.tsx`): light page in the Onyx brand palette (onyx_brand_color_palette.pdf — teal #114046 / #0e3035, neutrals, status colours). Hero + stats, interactive site plan (65 homes drawn from the 250251 site plan label positions, filter Plan A/B, search by number, hover tooltip, click → detail panel with plan, sizes, prev/next, shareable `?home=27`), floor-plan cards with lightbox, lazy 3D model, location/amenities, enquiry (LeadForm → leads inbox, unit `MT.27`).
- Data `web/public/projects/magnolia/project.json` + `siteplan.webp` (git-ignored client files). Site model trimmed to 4.6 MB (outside paving removed); ModelViewer `zoom` prop. LeadForm `noun` / `projectName` props. Menu link "Magnolia Trace".
- Note: the two site plans differ (250251: play park + clubhouse, 38 guest spaces; MT no-colour: dog park + pool, 42 spaces) — 250251 used; confirm with Onyx Renders.

## 8o — One-file client presentation (Magnolia Trace)
- `tools/presentation/` (`main.js`, `template.html`, `build.py`): builds ONE self-contained HTML (11 MB) — the Onyx Renders site GLB live in the hero (studio/original colours, day/dusk, aerial/eye level/plan views), overview, interactive site plan (65 homes), Plan A/B, comparison table, contact. Fonts, images, model and code are embedded; works offline by double-click. Contact details: `CONTACT` in build.py.

## 8p — Floor plans per project (with the GLB)
- Backend: `PLAN` files get meta `{ title, for[], order }` (checkPlanMeta), editable via PATCH; public `/projects/:slug/media` now returns `plans` (signed links, ordered). Plan files may be framed by the website (frame-ancestors = CORS_ORIGIN / localhost in dev). Test added (141/141).
- Editor (`ProjectMediaPanel`): "Floor plans" section — upload many PDF/JPG/PNG/WebP, title + "For units" (type letter or unit codes; read from the file name), reorder, open, delete.
- 3D page: "Floor plans · n" button → drawer; plan viewer (image fit / PDF in-page); a clicked unit shows its own uploaded plans (`plansForUnit`). Flat site models auto-zoom closer.
- e2e: `tools/e2e/p7-floor-plans.js` (11/11).

## 8q — Magnolia Trace built into the app (no upload needed)
- `web/src/data/magnolia.ts`: bundled project (id `magnolia-trace`) — 65 homes (codes `<terrace>.1.<home>`, terraces A–O, Plan A/B, sizes from the DSLD plans), 15 pins, site model + Plan A/B as static files. Always in the Projects list (badge "Onyx Renders"), read-only, "Client page" link.
- Masterplan → `MagnoliaMasterplan` (real site plan, homes coloured by status, hover/click → card with the real plan). Floor plans → `MagnoliaFloorPlans` (terrace A–O, real drawings). 3D Model → the site GLB + plans without the backend. Unit thumbnails use the real plan (`UnitPlanMini`).
- `docs/magnolia/`: client presentation (one file), build reel, README.

## 8r — Sales tools for Magnolia Trace (4 features)
- **Prices & status**: backend `routes/overrides.ts` (GET public / PUT admin, saved to `STORAGE_DIR/unit-overrides.json`, atomic write, survives restarts; tests 2/2). Admin page `/admin/prices` (filters, bulk select, save bar, last change by). App units, masterplan, 3D tint, client page, brochure all read it. Prices typed in USD, shown in PKR/USD.
- **3D clickable homes**: site plan homes aligned to the GLB (similarity fit on roof points, 62 % of roof points inside home outlines), 65 invisible volumes named `A.1.01…O.1.65` baked into `magnolia-trace-site.glb` (`client/glb/bake.mjs`); ModelViewer shows them as tinted glass by status, click → home card + plan.
- **Site visit booking**: `components/magnolia/VisitBooking.tsx` on the client page + "Book a visit" per home → Leads inbox (source `site-visit`, message with day/slot/home/visitors) + "Add to calendar" (.ics).
- **Brochure + compare**: `/magnolia-trace/brochure/<home>` A4 one-page (Save as PDF); compare up to 3 homes (tray + table).
- e2e `tools/e2e/p8-sales-tools.js` 13/13; backend 143/143; p7 11/11.

## 8s — Start page: Magnolia render instead of the tower; drawing story removed
- Hero picture → Onyx Renders aerial render of Magnolia Trace (`web/public/projects/magnolia/aerial-north*.webp`), full-bleed cover. The white-tower picture and the "It starts with a drawing" scroll story (`RiseSection`) are no longer on the page (component file kept).
- Render added to: Magnolia project card (Projects), client page hero (`/magnolia-trace`), and the one-file presentation (new "from the air" band + no-WebGL fallback).

## 8t — Magnolia: 5 Onyx Renders stills as a gallery; 3D status tint off
- `/magnolia-trace` → new **Renders** section (`components/magnolia/RenderGallery.tsx`): one large + four small, full-screen viewer with ←/→ and Esc. Files in `web/public/projects/magnolia/{aerial,aerial-wide,drone-low,street}{,-960}.webp`.
- 3D viewer: the green/amber/red status blocks over the homes are gone; only the selected home gets a soft highlight (`ModelViewer.tsx`, pick-overlay opacity).

## 8u — Sign-in page: film background + glass card
- `AuthShell.tsx`: villa walk-through film behind the whole page (poster first, phone cut on mobile, pause button, no film for "reduce motion"), frosted-glass card; the "← ONYX RESIDENCES" link removed. Same look on sign-up and the new invite page.

## 8v — P7 Admin panel (roadmap weeks 23–24)
- `/admin` with sidebar + top bar and a role-based menu; Overview, Units, Unit types, Import & export, Project settings, Structure, Leads, Team & invites, Organisations, Audit log. Details, roles and checks: `docs/p7-admin-panel.md`.
- Backend: `routes/platform.ts`, `routes/inventory.ts`, `admin/*`; migration `20261205120000_admin_panel`; memory mode saves inventory + audit in `STORAGE_DIR`.
- Website follows admin edits: units reload every 60 s and on tab focus; "Show prices" off removes prices server-side.
- Tests: backend 152/152 (new `adminPanel.test.ts`), e2e `p9-admin-panel.js` 40/40, p8 13/13, p7 11/11.

## 8w — P7 Admin panel weeks 25–27 (assets, leads & branding, polish)
- Media: **Camera views** (bulk frame upload queue, day/night, default, order, turntable player, safe replace, clear cache), **Masks** (browser pipeline for ID pass / mask files, overlay, code fixing), **Plans** (floor + key plans, links from file names, validation report).
- Sales: new **Leads** inbox (filters, assign, notes, drawer, CSV/Excel export). Project: **Branding** (live preview), **Content** per language (RTL), **Notifications** (recipients, agent alert, WhatsApp).
- Publishing: draft / published, private preview link `/preview/<token>`, duplicate project.
- Backend: `routes/assets.ts`, `routes/leads.ts`, `routes/projectExtras.ts`, `projects/extras.ts`; migration `20261207120000_admin_assets_leads`.
- CI: new `e2e` job runs `tools/e2e/ci-smoke.js`. Usability kit: `docs/usability-test-kit.md`.
- Upload calls (start / resume / finish) now have their own rate budget — before, the 60-per-minute start limit stalled big batches. 200 frames: 24 s.
- Tests: backend 160/160, e2e p10 36/36, p11 200 frames, p9 40/40, ci-smoke 6/6, p8 13/13, p7 11/11.

## 8x — P8 Multi-project & embed (roadmap weeks 28–29)
- Each project on its own address: subdomain (`magnolia.onyxrenders.com`, locally `magnolia.localhost:3000`) and the client's own domains with a DNS check (CNAME / A record), routing in `web/src/middleware.ts`, on-demand TLS check URL, CORS for project addresses.
- Optional intro screen per project (logo, tagline, Enter button, background) with live preview in the admin panel.
- Projects index for the Onyx team, usage per project (storage by type, units, views, frames, leads).
- Website widget: `embed.js` (iframe + auto-resize), modes full / masterplan / finder, code generator + live preview, allowed-domain list enforced with CSP `frame-ancestors`; other pages can't be framed.
- Docs: `p8-multi-project-embed.md`, `custom-domain-guide.md`, `embed-tech-note.md`, `embed-platform-tests.md`. Migration `20261209120000_sites_domains_embed`.
- Tests: backend 169/169 (new `sites.test.ts` 9), e2e p12 41/41, p10 36/36 (regression).

## 8y — Onyx Villa: revised model (03-08) + all renders
- `Revised_on_03_08.glb` (SimLab export, 284 MB, 8.5 M triangles, 2,374 materials, spec-gloss) → `web/public/models/onyx-villa-r2.glb` **28 MB**:
  metal-rough, dedup, GPU instancing (2,752 batches), material palette, join, weld, simplify (≈1.0 M unique triangles), textures WebP 512 px, Meshopt.
  Script: `tools/optimize-villa.mjs`. 3D Model page → **Onyx Villa (rev. 03-08)** (loads in ~25 s on a software GPU, faster on a real one).
- 37 renders → 34 in the app (3 near-duplicates left out: A_3 = 6, A_5 = 7, A_22 = A_21), WebP 1920 + 960 px in
  `web/public/renders/villa/gallery/` (7 MB), list + captions in `web/src/data/villaGallery.ts`.
  Villa Plans page → **The villa in renders**: Exterior · Foyer & stairs · Living · Dining & kitchen · Leisure · Outdoor, full-screen viewer (arrows / Esc).
- Not changed: the 36 turning villa frames on the Masterplan (still from Test_1_11) — re-rendering them from the new model also means new clickable masks; do it when the PM wants it.
- Client files stay out of git (`.gitignore`: `web/public/models/onyx-villa-*`, `web/public/renders/villa/`).
- **Onyx Villa is now its own project** (Projects → card "Onyx Villa", bundled like Magnolia Trace, `web/src/data/villa.ts`):
  Masterplan tab = hero + highlights + render gallery + "Explore in 3D" + Enquire; Floor plans tab = same with "plans not received yet";
  3D Model tab = the revised model; client page `/onyx-villa`. No units yet (no plans / prices received).
- **Villa floor plans from the GLB**: ground + first floor cut from the revised model 1.3 m above each slab (slabs found at 0 m / 4.3 m / 8.7 m),
  walls dark → `plan-ground.webp`, `plan-first.webp`; shown in the project (Floor plans section + full screen) and in the 3D Model "Plans" list;
  inline 3D viewer next to them. Tool: `tools/villa-plan-cuts/`. Lower level (garage / games room) left out — the cut there runs through the
  plot's earth and isn't readable. Not dimensioned drawings.
- **Onyx Villa: model inside the project + sample units.** Masterplan tab = live 3D model (full-screen button) + site plan of
  **8 estates** (tap → type, size, price, Enquire) + highlights + renders; Floor plans tab = 2 types (Courtyard 6 bed /
  Courtyard Grand 7 bed, 10 Kanal) with ground + first floor concept plans; units E.1.01–E.1.08 in the Units list.
  ⚠ **Sample data** made by us (client sent only model + renders) — marked in the UI and in `web/src/data/villa.ts`
  (`ONYX_VILLA_SAMPLE`); replace with the real site plan / price list.
- Onyx Villa Masterplan (Sana's request): coloured **site plan removed**; the 3D model is full width and a **"Floor plan"**
  button lays the plan over the building (Ground / First floor, Courtyard / Courtyard Grand). Picking an estate in the
  Units list shows its card + "Show its floor plan".

## 8z — Lighting, interior, client privacy
- **Day / Night** on the Masterplan renders (Villa + Tower): night darkens the render and lights every floor with warm
  **gold window light** (a few rooms stay dark, fixed per floor). Remembered per browser.
- 3D models (3D Model tab, Onyx Villa): Day / Dusk / Night now also change the light; at night the glass glows gold.
- **Interior** button: Masterplan villa (8 rooms) and Onyx Villa (all interior renders) — full-screen viewer with arrows + thumbnails.
- **Privacy:** Magnolia Trace and Onyx Villa are client projects → shown (with their units) only to the Onyx team
  (SUPER_ADMIN or members of the home company). Guests and other companies don't get them; `/magnolia-trace` and
  `/onyx-villa` show a "Private project" lock screen unless signed in as Onyx team, and are `noindex`.
  Backend was already per-company (a client admin only gets their own company's projects; public lists show one company).
  ⚠ Files under `web/public/` (renders, GLB) can still be downloaded by anyone who knows the exact address once the site is
  online — for real client work, upload through the admin panel (private per-company storage) instead of bundling.
  ⚠ The Masterplan demo villa (frames + 8 room renders) comes from the client's villa files — replace with our own model
  before showing the demo to other companies.

## 9a — Child projects: Magnolia Trace in the admin panel
- Main product = **Onyx Residences** (our demo). Client projects are **child projects**, each under its **own company**
  (`backend/src/seed/clientProjects.ts`): Magnolia Trace → company "Magnolia Trace (client)", 65 homes (A–O), Plan A / Plan B,
  USD, starts as a **draft**. The admin project picker now shows *Onyx Residences* and *Magnolia Trace*; Content, Intro,
  Domains, Notifications, Units… edit the real Magnolia project. A Magnolia client login only ever sees Magnolia.
- Memory mode now keeps project settings across restarts (`STORAGE_DIR/projects.json`).
- Tests: `clientProjects.test.ts` (privacy between companies, 65 homes, draft, persistence) — backend 172/172.
- Next client: add it to `CLIENT_PROJECTS` (demo / memory mode) or create it in the admin panel (database).
  On Neon the Magnolia project still has to be created once (admin panel or a DB seed) — not done yet.
- Menu: "Villa Plans" tab removed (page still reachable from the villa card).

## 9b — P9 Automation (weeks 30–31)
- **Background job queue** (file-backed, retries with growing wait, survives restarts) + admin **Background jobs** page.
- **Picture sizes**: every upload → WebP q80 + AVIF q50 in 640/1280/1920 px (360°: WebP 2048/4096); Masterplan uses `<picture>`/`srcset`.
  Measured on real renders: 6 MB PNG → 77 KB AVIF / 159 KB WebP at 1920 px (`docs/image-formats.md`).
- **CDN caching**: hashed names + `immutable` year-long cache, day-stable signed links, Cloudflare purge when a picture is replaced.
- **Storage cleanup**: unused-file report → 7-day trash → restore / daily purge.
- **Speed benchmark** tool for PK / UAE / UK (`tools/bench/speed.js`, `docs/speed-report.md`) — real numbers need the live site.
- **Mask pipeline in admin** (ID images of all frames + legend → one job) + **Mask QA** report.
- **PDF unit sheets**: branded template per project, one unit or batch → download.
- **Data sync**: Google Sheet / CSV / JSON link on a schedule, preview before applying, audit log.
- **3D team guide** with screenshots (`docs/3d-team-guide.md`). Overview: `docs/p9-automation.md`.
- Tests: backend 184/184 (12 new), browser `p13-automation.js` 34/34. Needs `npm install` in backend (sharp, pdfkit);
  DB migration `20261210120000_automation`.

## 9c — Client requests (10 Dec): showcase + admin sidebar guide
- **Showcase** (client: "add multiple projects showcase" → all projects of ONE client company on one page):
  public page `/showcase/<company>` (cards: picture, city, available homes, price from, sold bar → opens the project site);
  admin **Website → Showcase** (share link, which projects are on it and why not). Only that company's published, public
  projects; its own signed-in team also sees drafts. Backend `routes/showcase.ts` + `showcase.test.ts` (privacy). 
- **Admin sidebar guide PDF** (`docs/Onyx-Admin-Sidebar-Guide.pdf`, 32 pages, a screenshot of every page) — made with
  `tools/e2e/shots-sidebar.js`.

## 9d — Onyx Villa GLB with surroundings + camera angles (client request)
- `tools/villa-surroundings` → `web/public/models/onyx-villa-site.glb` (29.5 MB): lawn on the open white pad, stone pad sides,
  terrain, street + driveway + front wall, ~630 trees/shrubs (GPU instancing), neighbouring houses, 6 saved camera angles.
- 3D viewer: models with a `Surroundings` node fit the camera to the building only, use HDRI sky light, and show
  **Angles** buttons for glTF cameras (smooth move). Night: street/gate lamps and neighbour windows glow; building glow
  ignores the surroundings. Onyx Villa now loads the new GLB (old one still in the 3D Model tab list).
- Setting is illustrative (no real site plan yet).
- Same for **Magnolia Trace** (`magnolia-trace-setting.glb`, 6.5 MB) and the **Masterplan villa** (`aurelia-site-setting.glb`,
  4.6 MB) with `tools/villa-surroundings/site.mjs` + `sites.mjs`: roads along the model's own kerbs/markings, lawn, trees
  that avoid buildings, street lights, neighbours, 6 angles each. 3D Model tab + Magnolia page use them; unit clicks
  ignore the surroundings.
- 3D Model tab: each project shows **its own model** (uploaded one first, else the one shipped for it: Onyx Residences →
  masterplan villa, Magnolia Trace → Magnolia, Onyx Villa → Onyx Villa). Demo list only for projects with no model;
  old "Onyx Villa (rev. 03-08)" removed from it, "Onyx Villa + surroundings" renamed "Onyx Villa".

## 9e — Start page v2 (client video reference: "real estate 3D template")
- New `web/src/app/page.tsx` + `components/home/*`: cinematic full-screen hero (renders push in + cross-fade, letter
  reveal, glass panel with travel times, numbered slide strip, slot for a hero film `HERO_VIDEO`), statement + live
  numbers, **Filter apartments** (rooms / area / floor / available, live list, plan card drawn from the unit's numbers,
  Open 3D map, Enquire), **Choose view on plan** (villa plan with camera dots → full-screen interior render),
  **Features — we give more** reel (auto, numbered list), location, **Book a private visit** with the lead form, footer.
- Only rendered pictures; the low-poly tower/forest frames are no longer on the start page. Old page kept as
  `tools/backup/home-page-v1.tsx.txt`; old components untouched.
- Home v2 pictures: the white tower + city building are gone; hero, apartments, features and location now use the
  Onyx Villa renders (`renders/villa/gallery`). Hero button → "Book a private visit"; nav → "Client login".
- **Visitors see only the website.** Masterplan / 3D model / dashboard / floor plans / villa plans (explorer layout),
  units pages, favourites and projects need a sign-in (`RequireAuth` → `/login?next=…`). Sitemap lists only `/`.
  Client sites (`/site`, `/embed`, `/showcase`, preview links) stay public.

## 9f — Onyx Renders website v3 (step 1 of the brief: structure + hero + explorer)
- Brief: cinematic "show don't tell" company site, white + Inter, goals lead form + WhatsApp + visit booking,
  hero film from our 3D model, only our demo project public.
- `src/content/company.json` holds all text (nav, hero, stats, explorer, contact; WhatsApp number empty = button hidden).
- `components/company/`: CompanyNav + CompanyHero (film `/films/hero.mp4` 10 s fly-in rendered from the masterplan
  villa model by `tools/film/render-hero.js`; phones / data-saver / reduced motion get a still), StatsStrip,
  Explorer (price / size / rooms / building / available filters, list, building elevation with the chosen home glowing,
  detail panel: specs, Plan / Building / Exterior views, brochure PDF, Book now, WhatsApp / Contact; filters as a
  bottom sheet on phones), ContactSection (call back / book a visit with day + time, WhatsApp, map).
- Backend: public brochure `GET /api/projects/:slug/brochure/:code.pdf` (published, public projects only).
- Analytics: filter_used, item_opened, cta_clicked, form_submitted. LeadForm: defaultMessage / appendMessage / onSent.
- Viewer `?film` hook for frame-by-frame capture. Tests: `tools/e2e/p14-company-site.js` 17/17.
- Next (step 2): Features section (vertical list → background scene), then polish.
- **Client page for every project, each with its own GLB**: `lib/projectModels.ts` (shipped models + client pages).
  Projects page shows "Client page" on every card (Masterplan → `/site/aurelia-residences`, Magnolia → `/magnolia-trace`,
  Onyx Villa → `/onyx-villa`, other projects → `/site/<slug>`). The project website (`ProjectSiteView`) gets a
  "<name> in 3D" section with the uploaded model, else the shipped one (surroundings + angles); nav link "3D".
- **Dashboard show-up animations**: header, KPI tiles and every card float up one after another, KPI numbers count up,
  bars grow (KPI, by building, unit mix, price per floor), donut draws itself, floor × building cells pop in, best-value
  rows rise. CSS in `src/index.css` (`.anim-rise/-grow/-grow-y/-draw/-fade/-pop`, off for reduced motion) +
  `useCountUp` in `views/DashboardPage.tsx`.
- **Admin animations**: every admin page (AdminPage → `.admin-anim`) — header and blocks float in one after another;
  Overview: stat tiles rise and count up, status bars grow, shortcuts / leads / latest changes appear in order.
  Count-up moved to `src/lib/useCountUp.ts` (shared with the sales dashboard).
- **Admin sidebar animation**: logo, company card, group headings and every link slide in one after another on first
  load; the active link gets an accent bar that grows in (and moves with you); icons nudge on hover; user card last.
  CSS `.side-in / .side-bar / .side-link .side-icon` in `src/index.css`, order in `AdminShell.tsx`.
- **Before / After slider** (website, after the stats): same camera, three stages of the sample villa made from the 3D
  model — plot today · white study model · finished with its setting (`tools/film/render-before-after.js`, viewer
  `?film` hook `mode("empty" | "clay" | "full")`). Drag with mouse / finger, arrow keys work, tabs switch the pair,
  one gentle sweep when first seen, analytics `cta_clicked {cta: before_after}`. Text in `content/company.json`.
- Before / After slider taken off the website (Sana: pictures look game-like, idea not wanted). Component
  `components/company/BeforeAfter.tsx` and the stills stay in the repo, not used.
- Website v4 (12 Dec): photoreal Onyx Tower. Blender Cycles scenes in `tools/photoreal/` — tower with glass curtain
  wall, sky, streets, trees, neighbour buildings (day + evening with lights on) and a Floor 29 apartment (living,
  kitchen + island, dining, bedroom; furniture from Khronos glTF samples, CC-BY 4.0, see CREDITS.md). Home page: new
  `TowerHero` (Day / Evening switch, evening comes on by itself once) and `StepInside` (room photos + 360° walk-through
  with door arrows, reuses `PanoViewer`). Pictures in `web/public/renders/onyx-tower/`, 360° rooms in
  `web/public/tours/onyx-tower/`, text in `content/company.json` → `hero`, `inside`. Old home kept as
  `tools/backup/home-page-v3.tsx.txt`. e2e p14 updated (21 checks).
- Website v5 (12 Dec night): home page now has 8 sections — Hero · Stats · Step inside · **Amenities** (3 photoreal
  renders: infinity pool, grand lobby, sky lounge, from `tools/photoreal/amenities.py`, + 8 features) · Explorer ·
  **Payment plan** (home type, down payment slider, 1–5 years → down / monthly / on possession, numbers glide, "Send me
  this plan" fills the contact form) · **Location** (drawn map, pulsing tower, routes draw on scroll, hover a place to
  light its route, minutes count up) · Contact. Scroll animations for every section (`components/company/Reveal.tsx`,
  `lib/useInView.ts`, CSS `.reveal-*` in index.css, off for reduced motion). Nav has 7 links and an animated phone menu.
  Prices and places are sample figures in `content/company.json` → `plan`, `location` — replace with real ones.
  e2e p14: 29 checks.
- Website v6 (14 Dec): new company home page in the brand palette (white + Onyx teal #114046, from
  Onyx_brand_color_palette.pdf). Sections: walk-through film hero (Blender camera: street → lobby → Floor 29 apartment,
  chapters + pause) → client logo rows (sliding; empty "YOUR LOGO" slots until real logos are added in
  content/company.json → v6.logos.items) → sketch-to-render film (pencil drawing → render, steps follow the film) →
  6 services → our work (Exterior / Interior / Amenities / 360° tour, lightbox with arrow keys) → studio map + enquiry
  form → pricing (3 packages, PKR / USD, sample prices) → footer. Components in components/company/v6/, text in
  company.json → v6. Old home kept in tools/backup/home-page-v5.tsx.txt, old test in tools/backup/p14-…-v5.js.txt.
- Website v6.1 (14 Dec evening), after the reference video ("Your life elevated" site): the hero is now a **scroll
  walk-through** — the section is pinned and page scroll plays the Blender film frame by frame (180 frames in
  web/public/films/walk-seq/): street → lobby → Floor 29 apartment → infinity pool → tower at dusk ("Live above the
  ordinary"), with stage captions, a big level number (G → 29 → 30) and a stage rail. Opening curtain (ONYX letters +
  load counter), teal page-progress bar, nav stays see-through over the hero. New "Studio" section: statement line
  ("trusted by 156 clients…", number counts up), 14 client logos from onyxrenders.com in two sliding rows
  (web/public/logos/clients/), numbers 1000+ / 156 / 98% / 200+ with drawing rings. Services now match Onyx Renders:
  2D drafting · AutoCAD, 3D modeling, exterior, interior, animation, 360°. Work: new "Portfolio" tab with 8 real renders
  (web/public/renders/portfolio/). Service cards tilt towards the mouse. e2e p14: 28 checks.
- Website v7 (15 Dec): Sana didn't like the scroll walk-through, so a new hero of our own design — "From drawing to
  reality": Onyx's real renders play as a story of what the studio does: architect's ink drawing (2D · AutoCAD) → scan
  line → white 3D model → scan → photoreal render, the three steps on the left follow along, a lens under the mouse
  shows the drawing behind the render, 6 projects in turn. Drawings made with tools/photoreal/lines.py into
  web/public/renders/portfolio/lines/. Page order: hero → studio (logos, numbers) → services → work (gallery strip) →
  pricing → contact. The scroll walk-through (ScrollHero) and the sketch film stay in the code, not on the page.
- Website v8 (15 Dec evening): product-led home page, so clients want to log in. Hero: a browser window plays a
  short tour of the real platform (screenshots of the demo project in web/public/product/): a cursor clicks
  Masterplan → Floor plans → Dashboard → 3D model with a note on each screen, a studio render behind it, buttons
  "Book a demo" and "Client login". New "Try it" section (LiveDemo): a working sample explorer — 84-home tower
  coloured by status, room filters, "available only", home card with price, save heart, homes get reserved live every
  few seconds. "After login" (Features): 6 parts of the platform with their real screens. "How it works": 3 steps.
  Then renders gallery, services, pricing, contact. e2e p14 updated.
- Website v9 (15 Dec night), from Sana's picks: hero = drawing → 3D model → render (v3) in the clean Jost design (v4),
  with a new background animation (WireTower: the tower drawn in teal lines, built floor by floor, turning in 3D,
  mouse tilt, scroll spin, a scan ring). The scroll walk-through is back as a section ("Step inside Onyx Tower") and the
  rooms now appear inside the window frame instead of filling the screen. The platform is no longer shown on the public
  page: "Behind the login" has six frosted, locked panes (light sweep, lock shake) to make clients curious. Nav turns
  see-through only over dark sections ([data-nav-light]). e2e p14 updated.
- Website v9.1 (15 Dec night), "nothing repeats": every picture appears in one section only (checked by e2e).
  Hero: 3 real projects (arched villa, manor, garden villa). Walk-through: only Onyx Tower pictures. Gallery: the other
  5 real renders, one list. Services: no photos — each service is a line drawing that draws itself (ServiceArt).
  Client area: locked panes with drawn hints (LockedArt), no photos. How it works: a dimension line across the page
  that draws itself, steps as marks on it. e2e p14: 38 checks incl. "every picture is used in one section only".

## v10 — Style B home page (Dec 2026)
- Sana picked style B (onyxrenders.com-like light grey editorial). New `v6/BHero.tsx`: centred statement with 156 count-up, render mosaic that drifts with the mouse and grows level on scroll; tiles open the full-screen slideshow (replaces the old Work section).
- Drawing → model → render moved below Trust as `#process` (`StudioHero section`). Nav: Home, Our process, Walk-through, Services, Client area, Pricing, Contact.
- Office render (client work, rude sign on the wall) replaced in the mosaic by our own rooftop lounge render.
- p14 e2e updated: ALL PASSED. Preview: out12/onyx-home-preview-10.mp4.

## v11 — "Step inside Onyx Renders" back as the hero (Dec 2026)
- Sana: hero = the walk-through, made more professional. ScrollHero is the first screen again (900vh), style-B statement + mosaic follows as `#work` (`BHero section`).
- Walk polish: light Jost headline, white info card in window dives, sentence-case tags/rail/time labels, light level counter, hairline scroll cue (`.sh-cue`), no arrow icons, CTA → #visit. Backup: tools/backup/ScrollHero-v10.tsx.
- Nav: Home, Renders, Our process, Services, Client area, Pricing, Contact. p14: ALL PASSED. Preview: out12/onyx-home-preview-11.mp4.

## v12 — Real dusk tower, ONYX opening, more teal and bigger renders (Dec 2026)
- Sana: building not real enough, walk too long, weak first screen, text/buttons; page colours faded, pictures small, too little animation.
- Street (48) + facade climb (72) re-rendered at dusk, 1280×720 (`DUSK=1 walk.py ext|rise`, `real/batch_dusk.sh`, `real/dusk_to_seq.py`). Old day frames: tools/backup/walk-seq-day/.
- Intro: ONYX letters turn into windows onto the tower, camera flies through the Y (`onyx:intro-done` starts the hero text). Walk 900vh → 620vh, time-of-day bar removed, teal + glass buttons, stronger headline.
- Trust band deep teal with white logos/stats; new `FeatureWipe` (#interiors: kitchen → bedroom full-screen wipe); bigger mosaic; Services preview shows renders on teal and cycles by itself.
- p14: ALL PASSED. Preview: out12/onyx-home-preview-12.mp4.
- v12.1: opening now draws a pencil sketch of the tower (construction lines, floors, crown blades, trees) above the ONYX wordmark before the letters open (`SketchTower` in Intro.tsx; load shows ≥2.9 s). Clip: out12/onyx-opening-sketch.mp4.
- v12.2: Sana didn't like the render showing inside the ONYX letters. New opening: sketch draws above ONYX RENDERS, then a line of light climbs the screen and the drawing gives way to the real dusk render (drawing → reality). Old version: tools/backup/Intro-v12-letters.tsx. Clip: out12/onyx-opening-sketch-2.mp4.

## v13 — Night film hero, "andar se shuru" (Dec 2026)
- Sana: tower render, scroll walk and heading/layout not liked; picked "start inside". New `v6/NightHero.tsx`: 8 s film (living room at blue hour → out through the west glass over the lit city), plays by itself after the opening sketch, rests on the last frame (slow push-in) with "Replay film". Headline "We render homes / before they're built.", 2D / 3D / VR strip.
- Render: `walk.py night` (PALETTE=night, DEEP=1 blue hour in interior.py), 96 frames @12 fps 1280×720, `real/batch_night.sh`; minterpolate → 24 fps. Files: web/public/films/hero-night.{mp4,webm}, -start.jpg, -end.jpg.
- ScrollHero (scroll walk) removed from the page (file kept). p14 updated: ALL PASSED. Preview: out12/onyx-home-preview-13.mp4.

## v13.1 — Films, day/night, sound, 360°, calculator, SEO, website editor (Dec 2026)
- Hero: three films loop (living room 8 s → bedroom 4 s → rooftop pool 5 s), cross-fade; Day / Night switch jumps to the same moment in the other light. Films: web/public/films/hero/{living,bedroom,pool}-{night,day}.{mp4,webm,jpg}; renders `walk.py night|bed|pool` (DAY=1 / NIGHT=1, STEP=2 → 6 fps, minterpolate 24), `real/encode_film.sh` (day interiors: shadow lift).
- Sound (`lib/sound.ts`, `SoundToggle`): our own generated ambient music (Web Audio, nothing to license) + soft bell on clicks; off until the visitor turns it on; remembered.
- 360° room (`Room360`, #tour): living room equirect 3072×1536, day + night from the same spot (films/pano-{night,day}.jpg), slow auto-turn, drag/swipe, no wheel trap. PanoViewer: keepView / autoRotate / wheelZoom props.
- Prices (PKR, USD switch): stills from Rs 35,000; calculator rates interior 35k, exterior 50k, aerial 95k, AutoCAD floor 15k, 3D model 30k, film 4,200/s, 360 room 42k, rush +30%, 5+ views −10%, 10+ −15% (market check Dec 2026). `PriceCalculator` sends the estimate into the enquiry form.
- WhatsApp float + contact: Ar. Awais Khalid, +92 302 9855623.
- SEO: studio title/description/keywords, OG image brand/og-onyx-renders.jpg (1200×630), ProfessionalService JSON-LD.
- Admin → Website → Home page (SUPER_ADMIN): edit texts, renders (upload), prices, contact. Backend `routes/siteContent.ts` (+ tests), STORAGE_DIR/site-content.json; page reads it on each visit. e2e: tools/e2e/p15-website-editor.js.
- Go-live guide: docs/go-live-website.md (needs Amna's approval; Render needs a persistent disk for the editor).
- Tests: backend 189/189, p14 ALL PASSED (50 checks), p15 ALL PASSED. Preview with music: out12/onyx-home-preview-14.mp4.

## P10 day 1 — Compare units (07-May-2027 in roadmap)
- Compare button on unit cards, bottom tray (max 3), /compare page with best-value marks and shareable link. e2e p16-compare.js 13/13. Report: docs/p10-daily-report.md.
- v13.2: day films + day 360 re-rendered with GOLDEN=1 (low warm sun, light haze, stone/glass/concrete facades) and window rows on city facades (interior.py, Brick texture, walls only) — day view no longer washed out. Update zip: out12/onyx-update-v13.2.zip.

## 2026-12-26 — Home page v17 + admin sign-in
New Onyx Render Studio home page (v7 folder), renders film + page-turn on sign-in, cream admin theme. Details: docs/home-v17.md

## P11 — Security, Reliability & Docs (weeks 36–38)
- Code: lead delete-on-request (admin only, audited), LEAD_RETENTION_DAYS purge job, Sentry (off without SENTRY_DSN, no personal data), admin GET retry, /privacy and /status pages, JSON-LD escaping, restore-db.sh.
- Upgrades: next 15.5.31, sharp 0.35.6, npm audit fix. CI: Dependabot, CodeQL, security audit + gitleaks, ZAP baseline, uptime every 10 min, k6 script.
- Accessibility: contrast fixes in admin + sign-in; axe 0 violations.
- Docs: docs/security/*, backups, monitoring, load-test, error-handling, runbook, accessibility-audit, test-coverage, code-cleanup, developer-guide, admin-user-guide.pdf, p11-daily-report.md.
- Checks: web typecheck + production build OK; backend 190/190 tests, coverage 99.7 % lines.

## 26 Dec 2026 — home v18 + dark sign-in
- Particle intro (tower → particles → ONYX mark turning in 3D → zoom), road-style Process section, dark login card over the renders film. Details: docs/home-v17.md (v18 section).
