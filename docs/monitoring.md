# P11 · Monitoring & alerts

| What | Tool | Setup |
|---|---|---|
| Server errors | Sentry (`backend/src/monitoring/sentry.ts`) | Render → Environment → `SENTRY_DSN`, `SENTRY_ENVIRONMENT=production`. Off when empty. No personal data sent. |
| Site / API down | `.github/workflows/uptime.yml` every 10 min | Variables `SITE_URL`, `API_URL`; secrets `RESEND_API_KEY` + `ALERT_EMAIL_TO` and/or `ALERT_WEBHOOK_URL` (Slack/WhatsApp gateway). Fails the run + sends alert after a failed check. |
| Public status | `/status` page | Checks the website and `${NEXT_PUBLIC_API_URL}/api/health` every 30 s, in the browser. |
| Health endpoint | `GET /api/health` | Used by Render health check and uptime job. |
| Audit trail | Admin → Audit log | Every admin change, sign-in, lead delete. |

Sentry alert rule (in Sentry UI): "a new issue is created" → e-mail the developer; "> 20 events in 5 min" → e-mail PM too.
