# P11 · Privacy (lead data)

## What we store
Lead form: name, phone, e-mail (optional), message, project/unit, source page, time. Notes added by the team. No payment data.

## Delete on request
A buyer asks to be removed → Admin → **Leads** → open the lead → **Delete on request** → confirm.
- Removes the lead and all its notes permanently (`DELETE /api/admin/leads/:id`).
- Only Super admin / Client admin can do it (agents get 403).
- The audit log keeps one line "Lead deleted on the buyer's request" — without the name or phone.

## Retention
`LEAD_RETENTION_DAYS` in Render (e.g. `730` = 2 years). The server deletes older leads at start-up and every 24 h. Empty = off (default). PM/client decides the number.

## Privacy notice
Public page `/privacy`, linked from the lead form and the footer. **Text must be checked by the client's lawyer** before go-live.

## Analytics / monitoring
Sentry is set with `sendDefaultPii: false` and request bodies removed, so names/phones never reach Sentry.
