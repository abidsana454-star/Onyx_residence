# Developer guide — Onyx Residences platform

For a new developer joining the project. Roman Urdu step-by-step version: `run-guide.md`.

## 1. Architecture
```
Browser ──► Vercel: web/ (Next.js 15, App Router, React 19, Tailwind v4)
               │  public pages (home v17, units, compare, privacy, status) + admin panel (/admin)
               ▼
            Render: backend/ (Express + Prisma)  ──► Neon PostgreSQL
               │  /api/public…  /api/auth…  /api/admin…  (RBAC + org scope)
               ├─► object storage (renders, plans, uploads)
               ├─► Resend (lead e-mails, alerts)   ├─► HubSpot / PostHog (P10, optional)
               └─► Sentry (errors, optional)
GitHub Actions: CI (typecheck, build, tests+coverage), security audit + gitleaks, CodeQL,
                ZAP baseline, uptime every 10 min, nightly DB backup, Dependabot.
```
Key folders: `backend/src/{auth,routes,projects,leads,import,privacy,monitoring,security}`, `web/src/{app,views,components,lib,store}`, `web/public/v7` (home v17 assets + `home.js`), `tools/{e2e,load,pilot,masks}`.

## 2. Run locally
```bash
cd backend && cp .env.example .env   # set AUTH_SECRET (32+ chars); PUBLIC_API_SOURCE=memory needs no database
npm install && npm run dev            # http://localhost:4000/api/health
cd ../web && npm install
NEXT_PUBLIC_API_URL=http://localhost:4000 npm run dev   # http://localhost:3000
```
With a database: set `DATABASE_URL`, then `npx prisma migrate dev && npm run db:seed`.

## 3. Checks before a push
```bash
cd web && npx tsc --noEmit && npm run build
cd ../backend && npm test            # or npm run test:coverage
```

## 4. Deploy
- **Web:** push to `main` → Vercel builds automatically. Env: `NEXT_PUBLIC_API_URL`, `API_URL`, analytics IDs.
- **API:** Render web service from `backend/` (`npm ci && npx prisma migrate deploy && npm run build`, start `npm start`). Env: see `backend/.env.example` (DATABASE_URL, AUTH_SECRET, ADMIN_TOKEN, RESEND_API_KEY, LEAD_RETENTION_DAYS, SENTRY_DSN…).
- **Rollback:** Vercel "Promote" previous deployment; Render "Rollback". See `runbook.md`.

## 5. Conventions
- Never commit `.env`, tokens, client pilot files (`docs/magnolia/` is gitignored), unreleased client renders.
- No file deletions without PM approval — move to `tools/backup/` instead.
- Every admin write goes through `requirePermission` and writes an audit line.
- Home v17: markup in `web/src/components/company/v7/markup.ts`, CSS scoped under `.v7-root`, behaviour in `web/public/v7/home.js` (`init(root)` returns cleanup). Details: `home-v17.md`.

## 6. P11 docs index
security/ (OWASP, dependency scan, ZAP, secrets & 2FA, privacy, consultant) · backups.md · monitoring.md · load-test.md · error-handling.md · runbook.md · accessibility-audit.md · test-coverage.md · code-cleanup.md · admin-user-guide.pdf
