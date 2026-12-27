# Lighthouse — 22 Nov 2026 (roadmap Day 30 "Lighthouse 90+", Day 59 performance)

Mobile profile (simulated slow 4G + 4× slower CPU), local production build (`next build && next start`), backend in memory mode.

| Page | Performance | Accessibility | Best practices | SEO | LCP | TBT |
|---|---|---|---|---|---|---|
| `/` start page | **93** (was 69) | 94 | 100 | 100 | 3.1 s | 70 ms (was 1 520) |
| `/units/a-1-01` | **93** (was 82) | 97 | 96 | 100 | 2.5 s | 250 ms |
| `/masterplan` | 61 (was 48) | 90 | 93 | 100 | 5.0 s | 850 ms |
| `/login` | 78 | 96 | 96 | 63* | 2.3 s | 840 ms |

\* login is intentionally `noindex`.

**Fixed today**
- Start-page smog: canvas animation (JavaScript every frame) → soft cloud images moved by CSS only (runs on the GPU). Same look, test `home-hero-smog.js` 12/12.
- PostHog (~115 KB) loads only when a key is set, after the page is idle; events are queued until then (`day89-analytics.js` still 7/7).
- Start page links no longer pre-load the heavy 3D explorer in the background (they load on hover / click).
- Logo: 74 KB PNG → 6 KB / 12 KB WebP.
- Masterplan: main frame image gets high download priority.

**Still open**
- Explorer pages (masterplan, floor plans, login) share a heavy app shell (all units + providers) → next step: split it and load the viewer after first paint.
- Final numbers must be measured on staging (real server, real fonts) and on a real phone (Day 59).
