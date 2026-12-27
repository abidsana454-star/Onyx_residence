# M1 — MVP pilot launch (weeks 20–21, days 115–126)

Goal: the first **real** Onyx client project imported, checked and live in production.
Most of M1 is people work (assets from the client, demos, approvals, accounts). The app side is ready for it:

| Day | Task | What is ready in the code | What a person does |
|---|---|---|---|
| 115 | Collect pilot assets | `node tools/pilot/pilot.mjs check <folder>` → `CHECKLIST.md` (settings, units.xlsx, frames + ID pass, SVG plans, logo) · folder rules: `pilot-folder.md` | Get the files from the client into one shared folder, run the check until it says READY |
| 116 | Import pilot data | `node tools/pilot/pilot.mjs import <folder>` → units into the database (dry run first, new sections created), frames → masks (new versioned folder), SVG plans validated + copied, logo + name + colour into `web/src/config/pilot.json`, `IMPORT-REPORT.md` with an issues table | Run it against staging (needs the database), push, check the staging site |
| 117 | Fix pipeline issues | Fixed already: JPG renders without `meta.json`, gaps in frame numbers, sections the database didn't know, plan file name ≠ drawing, old frames stuck in browser caches (1-year cache) · `issues-log.md` | Log every new problem from the real data in `issues-log.md`, close each one |
| 118 | Branding | `pilot.json`: project name, city, client name, client logo, accent colour (all shades generated), show/hide prices. Start page, login, header, page titles follow it | PM approves the look (screenshots: `docs/screenshots/m1-branding-*.png`) |
| 119 | Content QA | **/admin/qa**: every unit checked automatically (data, clickable on renders, in its CAD plan) + a person ticks each one; CSV export = the record | Tick 100 % of units, export the CSV, save it in the shared folder |
| 120 | Internal demo | `internal-demo.md`: 10-minute script + feedback table | Demo to Onyx management, fill the feedback table |
| 121 | Device testing | `tools/e2e/m1-device-matrix.js` → `device-matrix.md` (desktop / iPhone / Android / iPad × fast / slow 4G: 48/48 pass) | Fill the real-browser table (Safari, Firefox, Edge, real phones) |
| 122 | Bug fixing | `bug-log.md` (critical / high / medium / low) | Fix all critical + high, log the rest |
| 123 | Performance | `node tools/perf/lighthouse.mjs` → `performance-report.md`; masterplan first load 3.85 → 0.93 MB; start page under 3 s on slow 4G | Re-run on staging, save the report |
| 124 | Production setup | `production-setup.md`: database, R2, backend host, Vercel + domain + SSL, Sentry, uptime monitor, daily backups | Create the accounts (PM approval for costs), never paste keys in chat |
| 125 | Client review | `internal-demo.md` § client review (same script, client wording) | Demo to the pilot client, record feedback |
| 126 | Launch + retrospective | `launch-checklist.md`, `retrospective.md` | Quick fixes, launch, write the retrospective |

Step-by-step guide in Roman Urdu: **`pilot-guide-roman.md`**. Practice folder: `sample-pilot/` (6 frames, 2 plans — one
deliberately broken — a logo and the 36-unit test Excel).
