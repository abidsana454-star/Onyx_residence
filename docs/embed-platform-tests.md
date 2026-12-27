# Website widget — platform test results (P8 day 13-Apr)

Automated run: `tools/e2e/p12-sites-embed.js` · 2026-12-09 · Chromium 157.0.8103.78.
Each "client website" is a page on another origin (`localhost:8080`, not on our domain) that copies how the platform
puts pasted code on a page:

| Platform | How it's simulated |
|---|---|
| Plain HTML | `<div data-onyx-embed …>` + `<script src=…/embed.js>` in the page |
| WordPress | inside `.entry-content > .wp-block-html` (the *Custom HTML* block), theme CSS `iframe{max-width:100%}` |
| Webflow | the *Code Embed* box (`.w-embed`) and the script are added 0.8 s **after** page load (as page builders do) |
| Wix | *Embed HTML* puts code in an iframe on another domain (`wixinner.localhost:8080`, like `*.filesusr.com`) — two frame levels |
| Plain iframe | the `<iframe>` code, no script (fixed height) |
| Site not on the list | same plain page on `localhost:8090`, which is **not** allowed |

## Results

| Platform | Mode | Widget shows | Height adjusts itself | Works inside the page |
|---|---|---|---|---|
| Plain HTML | masterplan | ✅ yes | ✅ yes | ✅ yes |
| WordPress | finder | ✅ yes | ✅ yes | ✅ yes |
| Webflow | full | ✅ yes | ✅ yes | ✅ yes |
| Wix | masterplan | ✅ yes | — | ✅ yes |
| Plain iframe | finder | ✅ yes | — | ✅ yes |
| Site not on the list | masterplan | ❌ no | — | — |

Also checked in the same run:
- `/masterplan` (a normal page) inside another site's iframe → **blocked** (clickjacking protection).
- Embed page sends `Content-Security-Policy: frame-ancestors 'self' <allowed sites>` and **no** `X-Frame-Options`;
  normal pages send `frame-ancestors 'self'` + `X-Frame-Options: SAMEORIGIN`.

## Still to do on the real platforms (needs accounts — PM / 3D team)

The simulation covers what the browser does; the real builders can still differ (their own CSP, editor preview
domains). Before go-live, paste the code once on each real platform and fill in:

| Platform | Account / page used | Allowed websites entered | Shows | Resizes | Tested by / date |
|---|---|---|---|---|---|
| WordPress (Custom HTML block) | | | | | |
| Webflow (Code Embed) — publish, not only Designer | | | | | |
| Wix (Embed HTML) | | site address + `https://*.filesusr.com` | | | |
| Plain HTML (client's own server) | | | | | |

Known notes:
- **Wix**: the code runs inside Wix's own frame on `*.filesusr.com`, so both that and the Wix site address must be allowed.
- **Webflow Designer / WordPress editor previews** run on other domains (`*.webflow.io`, `wp-admin`) — add them too if
  the client wants to see the widget while editing.
- Free Wix / some hosted WordPress plans do not allow custom code — then the client needs a paid plan or a link instead.
