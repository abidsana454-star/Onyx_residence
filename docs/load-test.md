# P11 · Load test (500 concurrent users)

## Script
`tools/load/k6-project.js` — ramps 0 → 100 → 500 virtual users, holds, ramps down. Hits the home page, the project units API and the masterplan page.
Thresholds: p95 < 800 ms, errors < 1 %.
```bash
k6 run -e SITE=https://staging… -e API=https://staging-api… tools/load/k6-project.js
```
Run against **staging only**.

## Local result (memory backend, laptop-class sandbox)
autocannon, 500 connections, 20 s, `GET /api/projects/aurelia-residences/units`:

| Requests | Req/s | p50 | p97.5 | p99 | Max | Errors |
|---|---|---|---|---|---|---|
| 182,006 | ~9,100 | 53 ms | 71 ms | 89 ms | 201 ms | 0 |

This shows the API code itself is not the bottleneck. The real number depends on Render plan + Neon; staging k6 result goes here:

| Date | Target | VUs | p95 | Errors | Notes |
|---|---|---|---|---|---|
| _pending staging_ | | 500 | | | |
