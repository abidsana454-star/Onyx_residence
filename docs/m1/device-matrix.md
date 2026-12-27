# Device test matrix (roadmap M1, day 121)

Run: 2026-11-30 08:45 · site: http://localhost:3000 · automated with `tools/e2e/m1-device-matrix.js` (Chromium engine with each device's screen, touch and user agent; "slow 4G" = 1.6 Mbps / 150 ms + 4× slower CPU).

**Result:** 48/48 checks passed. Start page on slow 4G: Desktop 1440 2.8 s, iPhone 13 2.8 s, Pixel 7 (Android) 2.8 s, iPad (gen 7) 2.9 s (goal: under 3 s).

## Automated (screen sizes × network)

| Step | Desktop 1440<br>fast | Desktop 1440<br>slow 4G | iPhone 13<br>fast | iPhone 13<br>slow 4G | Pixel 7 (Android)<br>fast | Pixel 7 (Android)<br>slow 4G | iPad (gen 7)<br>fast | iPad (gen 7)<br>slow 4G |
|---|---|---|---|---|---|---|---|---|
| Start page | ✅ 0.4 s | ✅ 2.8 s | ✅ 0.2 s | ✅ 2.8 s | ✅ 0.2 s | ✅ 2.8 s | ✅ 0.3 s | ✅ 2.9 s |
| Masterplan | ✅ 0.5 s | ✅ 3.7 s | ✅ 0.5 s | ✅ 4.0 s | ✅ 1.0 s | ✅ 3.3 s | ✅ 1.0 s | ✅ 3.0 s |
| Unit page + enquiry form | ✅ 0.4 s | ✅ 2.2 s | ✅ 0.2 s | ✅ 2.2 s | ✅ 0.4 s | ✅ 2.3 s | ✅ 0.4 s | ✅ 2.2 s |
| Floor plans | ✅ 0.4 s | ✅ 2.7 s | ✅ 0.4 s | ✅ 2.5 s | ✅ 0.5 s | ✅ 2.3 s | ✅ 0.5 s | ✅ 3.1 s |
| Availability grid | ✅ 0.6 s | ✅ 2.9 s | ✅ 0.4 s | ✅ 2.5 s | ✅ 0.4 s | ✅ 2.9 s | ✅ 0.7 s | ✅ 2.7 s |
| 3D model | ✅ 3.5 s | ✅ 5.2 s | ✅ 2.3 s | ✅ 4.1 s | ✅ 2.6 s | ✅ 4.3 s | ✅ 1.5 s | ✅ 4.7 s |

_No failures._

## Real browsers and devices (fill in by hand)

Open the same 6 steps on each and write ✅ / ❌ + a short note. Safari and Firefox use different engines from Chrome, so they must be checked on real browsers.

| Step | Chrome (Mac/Win) | Safari (Mac) | Edge | Firefox | iPhone Safari | Android Chrome | iPad Safari |
|---|---|---|---|---|---|---|---|
| Start page |  |  |  |  |  |  |  |
| Masterplan |  |  |  |  |  |  |  |
| Unit page + enquiry form |  |  |  |  |  |  |  |
| Floor plans |  |  |  |  |  |  |  |
| Availability grid |  |  |  |  |  |  |  |
| 3D model |  |  |  |  |  |  |  |

Tested by: ____________ · Date: ____________
