# P11 · Runbook — what to do when…

Contacts: Developer (first), PM Amna Sarwar, Founder. Keep this file printed / bookmarked.

## 1. Site or admin is down
1. Open `/status` and Vercel / Render dashboards. Uptime alert e-mail tells which part failed.
2. **Web down (Vercel):** Deployments → last good deployment → "Promote to production" (instant rollback).
3. **API down (Render):** Logs → look for the error; Events → "Rollback" to the previous deploy. If Neon is down, check status.neon.tech.
4. Tell the PM within 15 min: what is down, since when, ETA.
5. After: write a short note in `docs/work-log.md` (cause, fix, how to prevent).

## 2. Data looks wrong (prices / status / units)
1. Admin → Audit log → filter by project → see who changed what and when.
2. Fix by hand in admin if few rows; if many, export current state first (Import & export → Excel), then re-import the correct file.
3. Large damage: restore from Neon point-in-time to a new branch, compare, copy rows back (see `backups.md`). Never restore over production without the PM's OK.

## 3. Leak or hack suspected
1. Don't delete evidence. Note the time and what was seen.
2. Rotate immediately: `AUTH_SECRET` (logs everyone out), `ADMIN_TOKEN`, Neon password, any API key involved (`security/secrets-and-access.md`).
3. Admin → Team: disable unknown users; reset admin passwords.
4. Check Audit log, Render logs, GitHub security tab (gitleaks/CodeQL), Vercel access logs.
5. Inform PM + Founder the same day. If buyer data was exposed, the client decides on informing buyers (legal advice).

## 4. A buyer asks to delete their data
Admin → Leads → open → **Delete on request** (see `security/privacy.md`). Reply to the buyer once done.
