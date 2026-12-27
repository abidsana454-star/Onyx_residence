# P11 · OWASP Top 10 (2021) checklist — Onyx Residences

Checked against the code on the P11 branch. "Where" points to the file that does it, so the security consultant can verify.

| # | Risk | Status | How it is handled | Where |
|---|---|---|---|---|
| A01 | Broken access control | ✅ | Every admin route goes through `requireAuth` + `requirePermission(<perm>)`; roles SUPER_ADMIN / CLIENT_ADMIN / SALES_AGENT. Data is scoped per organisation (`orgScope`), so one client cannot read another client's projects or leads. Lead delete is admins only. | `backend/src/auth/access.ts`, `routes/*.ts` |
| A02 | Cryptographic failures | ✅ | Passwords hashed with scrypt (N=16384, per-user salt), compared with `timingSafeEqual`. Sessions are JWT HS256 with algorithm check, 12 h lifetime. HTTPS on Vercel + Render; cookie `Secure` in production. No secrets in the repo (gitleaks in CI). | `auth/password.ts`, `auth/token.ts` |
| A03 | Injection | ✅ | Prisma (parameterised queries, no raw SQL from user input). Zod validation on every body. CSV/Excel export neutralises formulas (`=`, `+`, `-`, `@`). SVG uploads refused if they carry script or on* handlers. JSON-LD escaped (`<` → `\u003c`). | `routes/*`, `import/*`, `projects/extras.ts` (SVG) |
| A04 | Insecure design | ✅ | Least privilege roles, audit log of every admin change, delete-on-request flow, retention purge, rate limits on public forms. | `audit`, `privacy/retention.ts` |
| A05 | Security misconfiguration | ✅ | Security headers on API (CSP `default-src 'none'`, HSTS, nosniff, frame-ancestors) and on web (`next.config`). CORS allow-list. JSON body limit 100 kb. Stack traces never returned to the browser. | `security/middleware.ts`, `web/next.config.ts` |
| A06 | Vulnerable components | ⚠️ accepted | `npm audit` + Dependabot weekly + CodeQL. Remaining items listed in `dependency-scan.md` (no critical in runtime code). | `.github/dependabot.yml`, `workflows/security-audit.yml` |
| A07 | Identification & auth failures | ✅ | Min 10-char passwords, lockout 5 fails → 15 min per e-mail, per-IP rate limit, HttpOnly + SameSite=Lax cookie, CSRF origin check on writes. 2FA for GitHub/Vercel/Render/Neon accounts — see `secrets-and-access.md`. | `auth/lockout.ts` |
| A08 | Software & data integrity | ✅ | Lockfiles committed, CI installs with `npm ci`, GitHub Actions pinned to major versions, Dependabot for actions. | `.github/workflows` |
| A09 | Logging & monitoring | ✅ | Audit log in admin, Sentry error reports (no personal data), uptime check every 10 min with e-mail/webhook alert, public `/status`. | `monitoring/sentry.ts`, `workflows/uptime.yml` |
| A10 | SSRF | ✅ | Data-sync fetcher only allows `https`, blocks private / loopback / link-local IPs. | `sync/dataSync.ts` |

**Before go-live (team):** change the seeded admin password; set `AUTH_SECRET` (32+ random chars; the server refuses to start without it) and `ADMIN_TOKEN` (16+) in Render; turn on 2FA everywhere (see `secrets-and-access.md`).
