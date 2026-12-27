# P8 — Multi-project & embed (roadmap weeks 28–29)

| Day | Task | Done | Where |
|---|---|---|---|
| 01-Apr | Routing by domain | ✅ each project on its own subdomain / custom domain | `web/src/middleware.ts`, `backend/src/routes/sites.ts` (`/api/sites/resolve`) |
| 02-Apr | Custom domain guide | ✅ client DNS steps (CNAME), automatic SSL, DNS check in admin | `docs/custom-domain-guide.md`, Admin → Domains & intro |
| 03-Apr | Project intro screen | ✅ optional: logo, tagline, Enter button, background, live preview | `components/site/IntroScreen.tsx` |
| 05-Apr | Projects index | ✅ all projects of all clients (super admin) | Admin → Company → All projects |
| 06-Apr | Usage tracking | ✅ storage (by type) + units, views, frames, leads per project | Admin → Website → Usage, `/api/admin/projects/:id/usage` |
| 07-Apr | Wrap-up | ⏳ weekly demo — PM approval | |
| 08-Apr | Embed design | ✅ iframe + loader script; tech note | `docs/embed-tech-note.md` |
| 09-Apr | Build embed | ✅ code generator in admin, auto-resize | Admin → Website → Website widget, `web/public/embed.js` |
| 10-Apr | Embed modes | ✅ full app / masterplan only / unit finder only | `/embed/<slug>?mode=` |
| 12-Apr | Embed security | ✅ allowed-domain list, frame-ancestors, no framing of other pages | `middleware.ts`, `next.config.ts` |
| 13-Apr | Platform tests | ✅ simulated WordPress / Webflow / Wix / HTML — real accounts still to test | `docs/embed-platform-tests.md` |
| 14-Apr | Wrap-up | ⏳ weekly demo — PM approval | |

## New in the database (migration `20261209120000_sites_domains_embed`)

- `Project.site` (JSON: subdomain, domains, intro, embed), `Project.subdomain` (unique)
- `ProjectDomain` (host unique, status PENDING / ACTIVE / FAILED) — one host can only belong to one project

## New API

Admin (signed in): `GET /api/admin/projects/:id/site`, `PUT …/site/subdomain`, `POST …/site/domains`,
`POST …/site/domains/:host/verify`, `DELETE …/site/domains/:host`, `PUT …/site/intro`, `PUT …/site/embed`,
`GET …/usage`, `GET /api/admin/projects-index` (super admin).
Public: `GET /api/sites/resolve?host=`, `GET /api/sites/tls-check?domain=`, `GET /api/sites/:slug`,
`GET /api/sites/:slug/embed-policy?mode=&origin=`.
Every change is in the audit log (`domain.*`, `intro.update`, `embed.update`).

## Settings

backend `.env`: `SITE_ROOT_DOMAIN` (dev `localhost`), `CNAME_TARGET`, `WEB_PORT` · web `.env`: `SITE_ROOT_DOMAIN`, `APP_HOSTS`.

## Not done here (needs accounts / PM)

- Real domain + wildcard DNS + SSL on the hosting (Vercel or Caddy) — see the guide.
- Real WordPress / Webflow / Wix accounts test (table in `docs/embed-platform-tests.md`).
- Neon: `npx prisma migrate deploy` for the new migration.
