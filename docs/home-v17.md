# Home page v17 + admin sign-in (Dec 26, 2026)

## What changed
- **Home page (`/`)** is now the Onyx Render Studio v17 design:
  intro tower → drawing-to-render hero → studio → live 3D model → services → Project Tommy →
  tilted work cards → walkthrough → process → pricing → clients → contact.
  - Markup: `web/src/components/company/v7/markup.ts` (server-rendered, good for SEO)
  - Styles: `web/src/components/company/v7/home.css` (every rule scoped under `.v7-root`, nothing leaks into other pages)
  - Behaviour: `web/public/v7/home.js` (native module, `init(root)` returns a cleanup)
  - Assets: `web/public/v7/` (renders, 3D model `home-opt.glb` + `model3d.min.js`, login film)
  - "Admin login" on the home page opens the real `/login?next=/admin`.
- **Sign-in (`/login`, `/signup`)**: slow film of the renders behind a white card. After a successful sign-in the
  card turns like a page onto a cream sheet, then the dashboard opens. (`AuthShell.tsx`, `LoginPage.tsx`, `index.css`)
- **Admin (`/admin/*`)**: cream workspace — grey and green text, headings in the logo teal. Only colour tokens are
  overridden inside `[data-admin-shell]` (`index.css`), no admin page logic changed.

## Kept (nothing deleted)
- The v13 home page: `tools/backup/home-page-v13/page.tsx`; its components stay in `web/src/components/company/v6/`.
- Admin → Website → Home page editor still saves, but the v17 page does not read those values yet.

## Checks
- `npm run typecheck` (web) ✓ · `next build` ✓ · backend tests 189/189 ✓
- Home tested at 1440 / 1280 / 1024 / 820 / 390 / 360 px; sign-in → page turn → `/admin` tested on desktop and phone.
- `tools/e2e/p14-company-site.js` checks the old v13 home page and will need updating for v17.

## Notes
- 3D vegetation uses ez-tree by Daniel Greenheck (MIT licence), bundled in `public/v7/model3d.min.js`.
- Brand shown on the website: **Onyx Render Studio** (legal line keeps Onyx Renders LLC). The platform's own
  brand (`web/src/config/brand.ts`, e-mails, admin) still says Onyx Renders.

## v18 (26 Dec 2026)
- **Intro:** pencil tower drawing kept (bigger, thicker lines, 4 s). Then it breaks into particles over the whole screen, they gather into the ONYX mark (`/v7/onyx-mark-white.png`), the mark turns once in 3D, "RENDER STUDIO" shows, and the camera zooms through the ring into the hero. ~9 s, Skip works, hidden for reduced motion. Seek helper for recordings: `/?cap` + `introSeek(t)`.
- **A-06 Process → road:** section is 400vh with a sticky stage and 4 snap points. Canvas draws a curving road, site-plan grid and lit arches; each scroll step moves the camera through the next arch (number 1–4 inside). Steps text, deliverable tick and a 4-part progress bar (clickable). Code: `road()` in `home.js`, styles under `#process.road` in `home.css`.
- **Sign-in:** dark card again (client pick), renders film behind. White SIGN IN pill. Old white card: `tools/backup/AuthShell-white-card.tsx`.
- Backups of the v17 home files: `tools/backup/home-v17/`.
