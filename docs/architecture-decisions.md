# Architecture decisions (roadmap day 13)

| # | Decision | Why | Alternatives considered |
|---|---|---|---|
| 1 | **Next.js App Router** for the buyer site | SEO for every unit page, one codebase, Vercel deploys | Vite SPA (old) — no SEO |
| 2 | **Express + Prisma + PostgreSQL** API | already built & tested; clear separation from the site | Next.js route handlers (later, if we merge) |
| 3 | **Dark luxury theme**, Onyx Renders navy + blue, glass panels | brand + VELMY-level look | light theme |
| 4 | **English only**, PKR default + USD, sq ft default + m² | markets: Pakistan + USA | Arabic/RTL (roadmap day 23) — dropped by owner decision, can be added via `i18n/dictionaries.ts` |
| 5 | **Pre-rendered turntable + floor masks** for the masterplan | photoreal on every phone, no WebGL needed, tiny download (~0.5 MB for 36 frames @1280) | realtime 3D only (kept as "3D Site") |
| 6 | Masks from **ID renders + OpenCV** (`tools/masks`) | no hand drawing; one command per view | hand-drawn SVG |
| 7 | Auth: **scrypt + HS256 session token** (httpOnly cookie or Bearer), no extra packages | small attack surface; Auth.js can replace later | Auth.js now |
| 8 | **Organisation scope helpers** (`orgScope`, `canSeeOrg`) on every admin query; 404 for foreign records | client data separation is critical | DB row-level security (later) |
| 9 | Leads: **honeypot + timing + rate limit**, e-mail via Resend HTTP API | no captcha friction for buyers | reCAPTCHA |
| 10 | Images: **WebP 640 / 1280 / 1920** chosen by screen width × DPR | phones download small frames only | single size |
| 11 | Filters in the **URL** (API param names; pushState so Back/Forward work), client-side filtering with the API's rules (`web/src/lib/unitFilters.ts`, contract-tested against the API), 40-item pages | instant, shareable; the same URL params work on `GET /api/projects/:slug/units` for 5 000+ units | server filtering only |
| 12 | **Zustand** store (`web/src/store/explorerSync.ts`) for list ↔ viewer sync only (view, locate, filter matches, hover); data stays in the React-context AppStore | hover changes many times a second — selectors re-render only the changed card / floor; no provider; readable from three.js handlers | everything in Context (re-renders all consumers) · Redux (more code) · moving all state to Zustand now (refactor without user gain) |
| 13 | **PostHog** (posthog-js) for product analytics, explicit events only (no autocapture), no personal data, `identified_only` profiles | funnels + retention on filters / views / favourites; EU or US cloud | GA4 (weaker product analytics) · own events table |

