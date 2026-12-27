# Performance report (roadmap M1, day 123)

Run: 2026-11-30 08:55 · site: http://localhost:3000 · Lighthouse 12, mobile, slow 4G, 4× slower CPU · `node tools/perf/lighthouse.mjs`

| Page | Performance | Accessibility | Best practices | SEO | First paint | Largest paint | Blocking time | Layout shift | Page weight |
|---|---|---|---|---|---|---|---|---|---|
| / | **89** | 94 | 100 | 100 | 0.9 s | 3.2 s | 230 ms | 0 | 1840 KB |
| /units/a-1-01 | **97** | 97 | 100 | 100 | 0.9 s | 2.4 s | 110 ms | 0 | 317 KB |
| /masterplan | **60** | 90 | 93 | 100 | 0.9 s | 4.3 s | 1,450 ms | 0.006 | 926 KB |
| /floor-plans | **84** | 83 | 96 | 100 | 0.9 s | 2.2 s | 590 ms | 0 | 405 KB |
| /dashboard | **82** | 89 | 93 | 100 | 0.9 s | 1.7 s | 720 ms | 0 | 402 KB |
| /login | **100** | 96 | 96 | 63 | 0.9 s | 1.8 s | 60 ms | 0 | 439 KB |

Goals: performance 90+ on public pages, largest paint under 2.5 s, first load under 3 s on 4G (device matrix: docs/m1/device-matrix.md).
## What changed for this report (22–30 Nov)

- Start page smog = CSS only (GPU), PostHog loads after idle, no eager prefetch of the explorer, 6 KB logo (see `docs/lighthouse-2026-11-22.md`).
- Masterplan turntable: shows the current frame + 4 neighbours first and fetches the other ~30 frames only when the buyer
  starts turning (or after 3.5 s) — page weight on first load **3.85 MB → 0.93 MB**.
- Renders, models, decoders and logos are cached by browsers for a year (new pilot renders get a new folder name, so
  nobody sees old frames).

## Still to do (Buffer week B2)

- Explorer pages (masterplan, dashboard) share a heavy app shell — split it so the viewer loads after the first paint.
  Masterplan "largest paint" is the turntable image, which waits for `masks.json`; preloading it is the next quick win.
- Lighthouse numbers move ±5 between runs on the same build (simulated network). Compare runs on staging, not one-offs.
