# P11 · Secrets, key rotation, least privilege, 2FA

Secrets live **only** in: Render environment, Vercel environment, GitHub Actions secrets, and local `.env` (gitignored). Never in chat, e-mail, tickets or the repo.

## Secret inventory & rotation
| Secret | Where | Rotate | How |
|---|---|---|---|
| `DATABASE_URL` (Neon) | Render, GitHub (`PROD_DATABASE_URL`) | Now + every 6 months | Neon → Roles → reset password → update Render + GitHub |
| `AUTH_SECRET` | Render | Now (before go-live) | `openssl rand -base64 48` → Render. Logs everyone out. |
| `ADMIN_TOKEN` | Render | Now | `openssl rand -hex 24` |
| Seeded admin password (the demo one written in README/run-guide) | Render `SEED_ADMIN_PASSWORD` + Admin → Team | **Before go-live** | Set a new strong password; the demo one is public in the repo docs |
| GitHub personal token (ghp_…) | Developer Mac only | **Revoke now** (was used earlier) | GitHub → Settings → Developer settings → Tokens → delete; use SSH key instead |
| `RESEND_API_KEY` / SMTP | Render, GitHub | When staff change | Provider dashboard → new key → delete old |
| `HUBSPOT_TOKEN`, PostHog personal key | Render | When staff change | Provider dashboard |
| `SENTRY_DSN` | Render, Vercel | Not secret-critical | — |
| Alert webhook | GitHub | When staff change | — |

## Least privilege
| Person | GitHub | Vercel | Render | Neon | Admin panel |
|---|---|---|---|---|---|
| Founder | Owner | Owner | Owner | Owner | Super admin |
| Developer | Write (no admin) | Member | Member | Developer role | Super admin (staging) |
| PM | Read | Viewer | — | — | Client admin |
| Sales agents | — | — | — | — | Agent (leads only) |

## 2FA checklist (each person ticks)
- [ ] GitHub (authenticator app, save recovery codes)
- [ ] Vercel
- [ ] Render
- [ ] Neon
- [ ] Resend / domain registrar / Google account used for GA4
- [ ] GitHub org setting "Require two-factor authentication" ON
