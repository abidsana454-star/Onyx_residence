# P9 — Automation (roadmap weeks 30–31)

Heavy work leaves the request and runs in the **background job queue**; the admin gets a page for each tool.
New admin menu group **Automation**: Background jobs · Picture sizes · PDF unit sheets · Data sync · Storage cleanup,
plus **Media → Mask pipeline**.

| Day | Roadmap | What was built | Where |
|---|---|---|---|
| 15-Apr | Image processing | Every uploaded picture (render frame, plan picture, 360°, logo) → WebP + AVIF in 640 / 1280 / 1920 px (360°: WebP 2048 / 4096). Never enlarged. Website uses them with `<picture>` + `srcset` | `backend/src/media/variants.ts`, `MasterplanView.tsx` |
| 16-Apr | Background jobs | File-backed queue (`jobs.json`), 2 at a time, retries 3× with growing wait (15 s → 1 min → 4 min), jobs that were running on a restart start again. Admin: list, progress bar, Run again, Cancel, Download | `backend/src/jobs/queue.ts`, `/admin/jobs` |
| 17-Apr | CDN caching | Size copies have the content hash in the name → `Cache-Control: public, max-age=31536000, immutable`; signed links stay the same all day so browsers reuse them; replacing a picture removes old copies and **purges** them on Cloudflare (if `CLOUDFLARE_*` is set, else logged). `/floor-plans`, `/projects`: 1 day + stale-while-revalidate | `media/cdn.ts`, `next.config.ts` |
| 19-Apr | Storage cleanup | Report of unused files (older 3D models, frames not in any view, unfinished uploads > 2 days, files of deleted projects, files with no record) → tick → **trash for 7 days** (restore button) → deleted by the daily purge job | `media/cleanup.ts`, `/admin/storage` |
| 20-Apr | Speed benchmark | `tools/bench/speed.js` (PK / UAE / UK network profiles, phone screen) + `docs/speed-report.md` (how to run WebPageTest from Karachi, Dubai, London on the live site) | |
| 22-Apr | Mask pipeline in admin | Upload the ID pass of **all frames** (file name = frame number) + colour legend → **Build all frames** → one job makes the outlines of every frame | `masks/build.ts`, `/admin/mask-pipeline` |
| 23-Apr | Mask QA | Per frame: colours with no unit, units of the legend not found; for the view: frames with no outlines, units with no outline anywhere | same page |
| 24-Apr | PDF templates | Per project template (Classic / Minimal, price, plan, contact, footer line) using the project's branding; one unit (opens at once) or a batch (all / available / reserved / sold) → job → download | `pdf/unitSheet.ts`, `/admin/pdf-sheets` |
| 26-Apr | Data sync | Google Sheet / CSV / JSON link, every 15 min / 1 h / 6 h / day, choose status and/or price, **Test** shows what would change without changing it, **Sync now**, last result, audit log entry | `sync/dataSync.ts`, `/admin/data-sync` |
| 27-Apr | 3D team guide | `docs/3d-team-guide.md` with screenshots | |

## Safety
- Every endpoint checks the company: a client admin only sees and changes its own projects, jobs, trash and PDFs (tests).
- Data sync link: https only (http://localhost only in development), no passwords in the link, private network
  addresses refused (also when a public name points to one), 15 s time limit, 5 MB max, 3 redirects.
- Cleanup never deletes at once — 7-day trash, restore keeps the file record.
- A sold unit with an empty price in the sheet clears the price; an empty price on a free unit is refused (row skipped).

## New settings (`backend/.env.example`)
`JOB_CONCURRENCY`, `TRASH_DAYS`, `WEB_PUBLIC_DIR`, `CDN_BASE_URL`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_API_TOKEN`.
New packages: `sharp`, `pdfkit` → run `npm install` in `backend/` once. Database: migration `20261210120000_automation`
(adds `Project.automation`).

## Tests
- Backend `src/routes/automation.test.ts` (12): retries/backoff/cancel/dedupe/restart, sizes + formats, CSV/JSON/Sheet link,
  plan of changes, private address check, image job + immutable link, cleanup → trash → restore (+ other company blocked),
  mask build from synthetic ID images + QA, PDF one + batch + download, sync preview/run/audit, jobs per company.
  Whole backend: **184/184**.
- Browser `tools/e2e/p13-automation.js` (34 checks, run after `p10-assets-leads.js`): ALL PASSED.

## Still needs the real world
- Real speed numbers from Pakistan / UAE / UK: only possible on the live site (see `docs/speed-report.md`).
- Data sync with the client's real Google Sheet link (sheet must be "Anyone with the link can view").
- Cloudflare purge: needs the zone id + API token in the server `.env` (never in Git or chat).
