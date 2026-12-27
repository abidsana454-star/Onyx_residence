# P11 — Security, Reliability & Docs: daily reports (weeks 36–38)

Status key: **Done** = built and tested here · **Ready — needs input** = code/config done, waits for a key, URL or a person.

| Day | Week | Item | Status | PM review (one line) |
|---|---|---|---|---|
| 1 | 36 | OWASP Top 10 checklist | Done | All 10 risks checked against code; file `security/owasp-checklist.md`. |
| 2 | 36 | Dependency scan + upgrades | Done | Critical/high runtime issues fixed (next, sharp); 3 low-risk items accepted and written down. |
| 3 | 36 | ZAP baseline scan | Ready — needs input | Workflow ready; needs `STAGING_URL` variable to run. |
| 4 | 36 | Secrets & key rotation | Ready — needs input | Inventory + rotation steps written; team must rotate keys and revoke old GitHub token. |
| 5 | 36 | Least privilege + 2FA | Ready — needs input | Role table done; each person must turn on 2FA. |
| 6 | 36 | Privacy: delete on request, retention, notice | Done | Admins can delete a lead + notes; auto-purge setting; `/privacy` page (lawyer to check text). |
| 7 | 37 | Backups + restore script | Ready — needs input | Nightly backup + `restore-db.sh` ready; first restore test after `PROD_DATABASE_URL` is set. |
| 8 | 37 | Error monitoring (Sentry) | Ready — needs input | Code done, no personal data sent; needs `SENTRY_DSN`. |
| 9 | 37 | Uptime alerts + status page | Ready — needs input | `/status` page live; uptime job needs `SITE_URL`, `API_URL`, alert e-mail/webhook. |
| 10 | 37 | Load test 500 users | Done (local) | Local: ~9,100 req/s, p99 89 ms, 0 errors; staging k6 run pending. |
| 11 | 37 | Error handling & retries | Done | Admin reads retry 3×, writes never double-save; clear error messages. |
| 12 | 37 | Runbook | Done | Site down / data wrong / leak / delete request — step by step. |
| 13 | 38 | Admin user guide (PDF) | Done | 12-screen English guide with screenshots, `admin-user-guide.pdf`. |
| 14 | 38 | Developer guide | Done | Architecture, setup, checks, deploy, conventions. |
| 15 | 38 | Accessibility audit | Done | axe: 0 violations on home, login, admin, leads, privacy after colour fixes. |
| 16 | 38 | Test coverage | Done | 190/190 tests, 99.7 % lines, 97.8 % branches. |
| 17 | 38 | Code cleanup report | Done | Unused code listed (no deletions, per team rule). |
| 18 | 38 | External security review | Ready — needs input | Template ready; client to appoint consultant. |

## Needed from client / team
1. `STAGING_URL` (GitHub variable) — ZAP + k6.
2. `SENTRY_DSN` (Render/Vercel).
3. Uptime: `SITE_URL`, `API_URL`, `ALERT_EMAIL_TO` + `RESEND_API_KEY` or `ALERT_WEBHOOK_URL`.
4. `PROD_DATABASE_URL` (GitHub secret) — nightly backup + restore test.
5. Key rotation + 2FA by each account owner; change the demo admin password.
6. `LEAD_RETENTION_DAYS` number; lawyer check of `/privacy`.
7. Security consultant name + date.
