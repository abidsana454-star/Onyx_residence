# Speed report — Pakistan · UAE · UK (P9 week 30)

## 1. Simulated (any time, also before going live)
```
cd tools/e2e
BASE=https://<live-site> RUNS=3 OUT=../../docs/speed-results.json node ../bench/speed.js
```
Loads `/`, `/masterplan`, `/apartments`, `/onyx-villa` on a phone screen with the network of each country
(Pakistan 4G 140 ms / 9 Mbit · UAE 60 ms / 40 Mbit · UK 35 ms / 25 Mbit), first visit (no cache), median of 3.
Target: **main content (LCP) under 2.5 s** in all three.

Tool check on the local development server (not real numbers — dev mode is not minified, no CDN):

| Country | Page | First paint | LCP | Fully loaded | Downloaded |
|---|---|---|---|---|---|
| Pakistan (4G) | / | 0.6 s | 0.6 s | 5.0 s | 3.2 MB |
| UAE (4G/5G) | / | 0.3 s | 0.3 s | 3.0 s | 3.2 MB |
| UK (4G) | / | 0.4 s | 0.4 s | 3.0 s | 3.2 MB |

## 2. Real (needs the live site)
1. https://www.webpagetest.org → URL of the live site → **Test location**: *Karachi* (or *Lahore*), *Dubai*, *London* → Mobile, 4G → 3 runs.
2. https://pagespeed.web.dev → URL → note Mobile LCP / INP / CLS.
3. Fill in:

| Country | Page | LCP | Fully loaded | Downloaded | Notes |
|---|---|---|---|---|---|
| Pakistan | / | | | | |
| Pakistan | /masterplan | | | | |
| UAE | / | | | | |
| UAE | /masterplan | | | | |
| UK | / | | | | |
| UK | /masterplan | | | | |

## 3. If Pakistan is slow
- CDN with an edge near Pakistan/UAE (Cloudflare has Karachi, Lahore, Islamabad, Dubai).
- Check that render frames come as AVIF/WebP sizes (Picture sizes page: "Ready" = all).
- 3D models: Draco/meshopt compressed (Onyx Villa 284 MB → 28 MB); load only when the 3D tab opens.
