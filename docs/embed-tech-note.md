# Embed — tech note (P8 day 08-Apr, "Embed design")

**Decision: iframe, loaded by a small script (`/embed.js`). A plain `<iframe>` is offered as the fallback.**

| Option | For | Against | Verdict |
|---|---|---|---|
| Script that draws into the client's page (no iframe) | no frame, SEO | our CSS/JS mixes with theirs (WordPress themes break it), their scripts can read buyer data, every release can break client sites | ❌ |
| Plain iframe only | works everywhere, no script needed (some builders block scripts) | fixed height → scroll bars or empty space | fallback |
| **iframe + loader script** | isolated (their CSS/JS can't touch it), we can update it any time, height follows the content | needs script permission on the platform | ✅ default |

## Code the client pastes

```html
<div data-onyx-embed data-project="magnolia-trace" data-mode="masterplan" data-min-height="640"></div>
<script src="https://app.onyxrenders.com/embed.js" async></script>
```

Generated in Admin → Website → **Website widget** (copy button, live preview, steps for WordPress / Webflow / Wix / HTML).

## Modes (day 10-Apr)

| `data-mode` | Shows |
|---|---|
| `full` | project page: headline, availability, sample units, contact, unit finder |
| `masterplan` | camera views from Admin → Media with unit masks coloured by live status; tap a home → card + WhatsApp |
| `finder` | unit finder: code search, building, rooms, status, price |

The admin chooses which modes a project allows.

## Sizing / auto-resize

- The widget page (`/embed/<slug>?mode=`) watches its own height (`ResizeObserver`) and posts
  `{ type: "onyx:embed:height", height }` to the parent.
- `embed.js` accepts the message **only** from our origin and only from its own iframe, then sets the iframe height
  (max 20 000 px). Width is always 100 % of the box the client gave it.
- A `MutationObserver` mounts boxes that page builders add after load (Webflow, Elementor).

## Security (day 12-Apr)

- **Allowed-domain list per project** (`site.embed.allowedOrigins`, max 20, https only — http only for localhost,
  `https://*.client.com` wildcards). The widget can't be switched on with an empty list.
- `src/middleware.ts` sets `Content-Security-Policy: frame-ancestors 'self' <allowed list>` on `/embed/*`
  (from `GET /api/sites/:slug/embed-policy`, cached 30 s). The **browser** refuses to show the widget anywhere else —
  copying the code to another site gives an empty box.
- Widget off, mode not allowed, draft or private project → `frame-ancestors 'self'` and a friendly message.
- **All other pages** send `frame-ancestors 'self'` + `X-Frame-Options: SAMEORIGIN` (no clickjacking of the admin panel
  or the main site). `next.config.ts` leaves X-Frame-Options off only for `/embed/*`.
- The widget only uses public data (`GET /api/sites/:slug` — same as the public website; prices hidden when
  *Show prices* is off). No cookies or tokens are needed inside the iframe.
- Height messages carry no data; the parent can't read anything else from the iframe (different origin).

## Tests

- Backend: `src/routes/sites.test.ts` (origin checks, wildcard matching, embed policy).
- Browser: `tools/e2e/p12-sites-embed.js` — results in `docs/embed-platform-tests.md`.
