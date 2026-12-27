# P11 · OWASP ZAP baseline scan

Workflow: `.github/workflows/zap-baseline.yml` (manual or weekly). It runs the ZAP **baseline** (passive, safe) scan against the staging site.

## Setup (team)
1. GitHub → Settings → Secrets and variables → Actions → **Variables** → add `STAGING_URL` (e.g. `https://staging.onyx-residence.vercel.app`).
2. Actions → "ZAP baseline scan" → Run workflow.
3. The report (HTML + JSON) is attached to the run as an artifact.

Never point it at production without the PM's OK. Ignored / downgraded rules with reasons are in `.zap/rules.tsv`.

## Expected result
Headers (CSP, HSTS, X-Content-Type-Options, frame-ancestors, Referrer-Policy) are already set, so the usual baseline warnings should not appear. Any **High** finding is fixed before go-live; Medium/Low are listed here with a decision.

| Date | Target | High | Medium | Low | Notes |
|---|---|---|---|---|---|
| _pending STAGING_URL_ | | | | | |
