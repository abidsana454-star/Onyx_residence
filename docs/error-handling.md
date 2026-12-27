# P11 · Error handling & retries

- **API:** one central error handler (`backend/src/app.ts`). Known errors return `{ error: { code, message } }` with the right status (400/401/403/404/409/429). Unknown errors return 500 "Something went wrong" — no stack trace — and are sent to Sentry.
- **Admin panel reads** (`web/src/lib/adminApi.ts → fetchWithRetry`): GET requests retry up to 3 times on network errors / 5xx, with 400 ms → 1.2 s → 3.6 s backoff. **Writes (save, delete) are never retried automatically**, so nothing is saved twice; the user sees the error and presses Save again.
- **Images on the home page:** one automatic retry after 1.5 s.
- **Lead form:** if sending fails the typed data stays in the form: "Could not send. Please try again." / "Too many attempts — please wait a minute." / "No connection to the server. Please try WhatsApp or e-mail."
- **Rate limits:** 429 with "Too many requests, try again shortly".
