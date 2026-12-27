# Production setup (day 124)

Done when: the production site is live on its own domain, with database, file storage, error alerts, an uptime
monitor and daily backups. **Costs need PM approval.** Never paste a key or password in chat, WhatsApp or GitHub —
only in the service's own settings page or a local `.env`.

| # | Piece | Service | Cost (approx., check current prices) |
|---|---|---|---|
| 1 | Database | Neon — project `onyx-production`, region Singapore | free tier to start; paid plan for longer restore history |
| 2 | Files (3D models, 360° rooms) | Cloudflare R2 bucket `onyx-production-files` | ~$0.015 / GB / month |
| 3 | Backend (API) | Render "Web Service" from the GitHub repo, root `backend` | ~$7 / month (always on) |
| 4 | Website | Vercel project from the GitHub repo, root `web` | free (Hobby) or Pro for a company |
| 5 | Domain + SSL | the domain the client / Onyx buys; SSL is automatic on Vercel and Render | domain ~$10–15 / year |
| 6 | Error alerts | Sentry (free Developer plan) | free |
| 7 | Uptime monitor | UptimeRobot (free, 5-minute checks) | free |
| 8 | Daily backups | Neon restore history + GitHub Action `db-backup.yml` | free |

## 1. Database (Neon)
1. neon.tech → New project `onyx-production`, region **AWS Asia Pacific (Singapore)**.
2. Copy the **pooled** connection string → it goes into Render (step 3) as `DATABASE_URL`. Nowhere else.
3. Tables + first admin: on your Mac, with the production string in a temporary terminal variable:
   `cd backend && DATABASE_URL="…" npx prisma migrate deploy && DATABASE_URL="…" SEED_ADMIN_PASSWORD="<new strong password>" npm run db:seed`
   Then close the terminal (the string isn't saved anywhere).

## 2. Files (Cloudflare R2)
Follow `docs/p6-new-features-report.md` → "Going live — Cloudflare R2 setup" (bucket, API token, CORS with the
production domain, expose `ETag`).

## 3. Backend on Render
1. render.com → New → Web Service → connect GitHub → repo `onyx-residence`.
2. Root directory `backend` · Build `npm ci && npx prisma generate && npm run build` · Start `npm start` · Region Singapore.
3. Environment variables:
   `DATABASE_URL`, `AUTH_SECRET` (32+ random characters), `CORS_ORIGIN=https://<your-domain>`, `TRUST_PROXY=1`,
   `PUBLIC_API_URL=https://<api-domain>`, `PUBLIC_HOME_ORG=onyx-renders`, `STORAGE_DRIVER=r2` + the four `R2_*` values,
   `RESEND_API_KEY` + `LEADS_NOTIFY_EMAIL` + `LEADS_FROM_EMAIL` (lead e-mails), `NODE_ENV=production`.
4. Deploy → open `https://<render-url>/api/health` → `{"ok":true}`.
5. Optional: Settings → Custom domain `api.<your-domain>` (SSL automatic).

## 4. Website on Vercel
1. vercel.com → Add New Project → import `onyx-residence` → Root Directory **`web`**.
2. Environment variables: `NEXT_PUBLIC_API_URL=https://api.<your-domain>` (or the Render URL),
   `API_URL` (same as `NEXT_PUBLIC_API_URL`), `NEXT_PUBLIC_SITE_URL=https://<your-domain>`, `NEXT_PUBLIC_PROJECT_SLUG`, `NEXT_PUBLIC_SUPPORT_EMAIL`,
   `NEXT_PUBLIC_WHATSAPP`, `NEXT_PUBLIC_POSTHOG_KEY` (analytics), `NEXT_PUBLIC_SHOW_PRICES` (or leave to `pilot.json`).
3. Deploy. Settings → Domains → add the domain → follow the DNS instructions (SSL is issued automatically).

## 5. Sentry (errors)
1. sentry.io → create organisation → project **Next.js** (`onyx-web`) and project **Node / Express** (`onyx-api`).
2. Website: on your Mac `cd web && npx @sentry/wizard@latest -i nextjs` (it adds the config files) → commit → add
   `SENTRY_AUTH_TOKEN` and `NEXT_PUBLIC_SENTRY_DSN` in Vercel.
3. Alerts → "Send a notification for new issues" → your e-mail.

## 6. Uptime monitor
uptimerobot.com → Add monitor (HTTP, every 5 min): `https://<your-domain>/` and `https://api.<your-domain>/api/health`
→ alert contact = your e-mail / phone.

## 7. Daily backups
1. Neon keeps restore history (point-in-time restore) — check how many days your plan keeps.
2. Extra copy outside Neon: GitHub → repo → Settings → Secrets and variables → Actions → New secret
   `PROD_DATABASE_URL` = the production connection string. The workflow `.github/workflows/db-backup.yml` then saves a
   compressed dump every night (kept 14 days). Run it once by hand (Actions → Daily database backup → Run workflow).
3. **Test a restore once** into a scratch Neon branch: `gunzip -c onyx-db-….sql.gz | psql "<scratch branch URL>"`.

## 8. Final check
Run `node tools/perf/lighthouse.mjs https://<your-domain>` and `BASE=https://<your-domain> node tools/e2e/m1-device-matrix.js`,
then go through `launch-checklist.md`.
