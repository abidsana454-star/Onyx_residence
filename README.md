# Onyx Renders — Interactive 3D Real-Estate Sales Platform

```
web/        Next.js 15 (App Router) + React 19 + Tailwind v4 — explorer, SEO unit pages, lead form
backend/    Express + Prisma (PostgreSQL) — public API, login/roles, leads, Excel import/export
tools/      render-frames (GLB → turntable frames) + masks (ID renders → clickable floors, OpenCV)
assets-3d/  Web-ready GLB models (materials fixed for three.js)
docs/       Roadmap docs + roadmap-status.md (day-by-day status up to 23 Dec)
            run-guide.md (Mac par chalana, login, aam masle) · work-log.md (Claude ke saath kiya kaam)
            p4-unit-list-report.md (Day 79–84 din ba din)
            developer-notes.md (technical notes, din ba din)
            pm-developer-notes.md (COMPLETE notes for the PM: roadmap checklist, Ask Claude answers, day by day)
tools/e2e/  Browser tests for the unit list + list ↔ facade sync (day 80–89)
```

Brand: **Onyx Renders** (navy `#0A1430`, blue `#1E6BE6 → #44A6ED`, silver `#B9C0CC`).
Market: Pakistan + USA · English · prices stored in **PKR**, shown in PKR (Crore/Lakh) or USD · areas stored in m², shown in **sq ft** or m².

> **P11 (Security, Reliability & Docs):** start at `docs/p11-daily-report.md` · `docs/developer-guide.md` · `docs/runbook.md` · `docs/admin-user-guide.pdf`

> **Pehli dafa?** Seedha `docs/run-guide.md` kholein — step by step commands, login aur aam masle.

## 1. Backend (API) — port 4000

```bash
cd backend
cp .env.example .env        # DATABASE_URL + ADMIN_TOKEN zaroor set karein
npm install
npx prisma migrate dev
npm run db:seed
npm run dev                 # http://localhost:4000/api/health
```

Database ke baghair demo: `PUBLIC_API_SOURCE=memory npm run dev`

**Security**
- `POST /api/units/import` aur `GET /api/units/export` ab sirf admin token se chalte hain:
  `Authorization: Bearer <ADMIN_TOKEN>`. Token set na ho to ye endpoints band (503) rehte hain.
- Har IP par rate limit (default 300 requests/minute, import 10/minute) aur security headers lage hue hain.

**Login + leads (roadmap P2)**
- `POST /api/auth/login` `{ email, password }` → session (httpOnly cookie + token) · `GET /api/auth/me` · `POST /api/auth/logout`
- Roles: `SUPER_ADMIN` (Onyx Renders), `CLIENT_ADMIN`, `SALES_AGENT`; every admin query is scoped to the user's organisation
- `POST /api/projects/:slug/leads` (public form; honeypot + timing + 5/min/IP) → saved + e-mail (Resend)
- `GET /api/admin/leads`, `PATCH /api/admin/leads/:id { status }`
- **Projects (admin panel):** login ke baad header mein **Projects** → **Add New Project** (naam, city, description, image, floors, pins).
  Projects server par save hote hain aur har device par dikhte hain.
  `GET /api/projects` (public list) · `GET/POST /api/admin/projects` · `PATCH/DELETE /api/admin/projects/:id` (SUPER_ADMIN, CLIENT_ADMIN; organisation-scoped)
  Memory mode mein projects backend restart par mit jate hain — hamesha ke liye database (PostgreSQL) chahiye: `npx prisma migrate dev`
- **Naye members (sign-up):** login page par **Create an account** → naam, company, e-mail, password. Har member ki apni company
  (organisation) banti hai; woh sirf apne projects, team aur leads dekhta hai. `POST /api/auth/register`
  Sign-up band karna ho to backend `.env` mein `ALLOW_SIGNUP=0`.
- **Team page** (`/admin/team`, header mein 👥): admin apni company ke members add / remove kare (Admin ya Sales agent).
  `GET/POST /api/admin/users` · `DELETE /api/admin/users/:id`
- **3D background:** 3D Model page aur 3D Site par Day / Dusk / Night sky + zameen (browser yaad rakhta hai).
- Memory demo login: **admin@onyxrenders.com / Onyx@Admin2026** (change with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)
- With a database: `npx prisma migrate dev && npm run db:seed` (set `SEED_ADMIN_PASSWORD` + `AUTH_SECRET` first)

## 2. Web (Next.js) — port 3000

```bash
cd web
cp .env.example .env.local
npm install
npm run dev                 # http://localhost:3000  → /masterplan
```

| URL | Kya hai |
|-----|---------|
| `/masterplan` | **Tower** + **Villa** (turntable renders from your GLBs: rotate, zoom, click floors) · **3D Site** switch |
| `/dashboard` `/floor-plans` | Sales dashboard, clickable floor plans + Enquire form |
| `/3d-model` | GLB model viewer — rotate, zoom, pan; "Full site" aur "Building" models |
| `/units` | Saare units ki list — server-rendered, Google index karega |
| `/units/a-1-04` | Har unit ka apna SEO page: title, description, Open Graph, schema.org JSON-LD (price, availability) |
| `/sitemap.xml` `/robots.txt` | Google ke liye automatic |
| `/projects` | Projects editor (index nahi hota) |

Production build: `npm run build && npm start` · Type check: `npm run typecheck` · Lint: `npm run lint`

**Settings** (`web/.env.local`): domain (`NEXT_PUBLIC_SITE_URL`), USD rate (`NEXT_PUBLIC_USD_PKR_RATE`),
sales email, WhatsApp number. Brand/project text: `web/src/config/brand.ts`.

## 3. 3D models

Website ke models: `web/public/models/aurelia-site.glb` (30 MB) aur `web/public/models/aurelia-building.glb` (2.4 MB).
Naya model add karna ho to file is folder mein daalein aur `web/src/views/ModelPage.tsx` ki `MODELS` list mein ek line jodein.
Original copies: `assets-3d/*.web.glb` — SketchUp/SimLab export ka purana material format (spec-gloss) three.js ke format mein convert
kiya, textures 1024px tak chhote kiye. Agle qadam (internet wali machine par):

```bash
npx @gltf-transform/cli optimize Test_1_11.web.glb Test_1_11.min.glb --compress meshopt --texture-compress webp
```

**3D artist ke liye zaroori:** har apartment alag object ho, naam unit code jaisa (`A.1.01` ya `A-01-01`),
har floor alag group mein, scale meters mein, origin zameen par.

## CI

`.github/workflows/ci.yml` — har push/PR par: type check, lint, build (web) + tests with 80% coverage (backend).

## 4. New renders from a GLB (roadmap P3)

See `docs/mask-pipeline.md`. Short version:
```bash
cd tools/render-frames && npm install && npx playwright install chromium
node render.mjs ../../assets-3d/Test_1.0.web.glb ./out --frames 36
cd ../.. && pip install numpy pillow opencv-python
python3 tools/masks/build_masks.py tools/render-frames/out web/public/renders/tower
```
