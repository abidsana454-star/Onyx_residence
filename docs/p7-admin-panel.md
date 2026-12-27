# P7 — Admin panel (roadmap weeks 23–27)

Everything an admin needs to run a project without a developer. Open **/admin** after signing in.

## What is in it

| Roadmap item | Where | Done when (roadmap) | How it was checked |
|---|---|---|---|
| Admin layout | sidebar + top bar on every `/admin` page (`components/admin/AdminShell.tsx`) | only signed-in users can open admin; menu follows the role | e2e: agent menu has no Unit types / Audit; logged-out → `/login` |
| Organisations & users | **Organisations** (super admin), **Team & invites** | invite flow works end to end | API test + e2e: invite → link → accept in a new browser → signed in with the right role |
| Project settings | **Project settings** | works | name, link name, languages, currency, show-price switch, contact; “show prices” off removes prices from `/api/units` and the public API |
| Structure editor | **Structure** | works | add / rename / reorder / remove sections and floors; sections or floors that still have units are locked; renaming a section renames its unit codes |
| Audit log | **Audit log** | log visible to admins | every change (units, import, settings, structure, types, invites, team, projects, leads, Magnolia prices, sign-ins); filter + search + “load older” |
| Units table | **Units** | smooth with 1,000 units | server-side search / filter / sort / pages; API test with 1,008 units |
| Inline editing | **Units** | changes appear on the public site within a minute | status, price, area inline with validation; bulk status; the website re-loads units every 60 s and on tab focus |
| Excel import screen | **Import & export** | a non-developer can import | upload → full check (nothing saved) → preview of every change → confirm; error list with row numbers + CSV error report |
| Excel export button | **Units** and **Import & export** | works | same columns as the import (`type` column added), so an export can be edited and re-imported |
| Unit types | **Unit types** | works | code, name, rooms, bathrooms, area, description, cover image, up to 8 plans (floor / furnished / site) |

Roles: **Super admin** — everything, all companies. **Admin** — their company's projects, units, imports, settings, team, audit. **Sales agent** — units (read only) and leads.

## Weeks 25–27

| Roadmap item | Where | Done when (roadmap) | How it was checked |
|---|---|---|---|
| Upload system | **Camera views** / **Plans** — many files at once | 200 frames upload reliably | queue: 4 files in parallel, each in resumable parts (R2 direct or local), up to 5 tries per file, progress per file + total; upload calls have their own rate budget; `p11-200-frames.js`: 200 renders in 24 s, in order |
| Views manager | **Camera views** | works | create, order, default view, day / night frames, turntable player; all frames of a view must have the same size; night = same count as day |
| Mask manager | **Masks** | masks created from admin without a developer | ID pass (one colour per unit) or one mask file per unit → outlines traced in the browser → preview overlay → fix codes (unknown / duplicate flagged) → save; public `/api/projects/:slug/views` returns frames + masks |
| Plans manager | **Plans** | works | floor + key plans, linked by file name (T2.pdf, A.3.02.png), editable links, validation report (unlinked, unknown targets, blurry, too big, duplicate names, types without plans, units without plans, no key plans) |
| Replace assets safely | **Camera views** (frame ↻) and **Plans** (↻) | works | a new render must have the same size (else refused and cleaned up), masks stay, old file removed only if unused, cache version bumped; **Clear website cache** button |
| Leads inbox | **Leads** | works | filters (status, project, agent, source, dates, search), status, assign agent (agents may take unassigned leads), notes, drawer with call / WhatsApp / e-mail |
| Lead export | **Leads** → CSV / Excel | works | exports what the filters show; CSV has a BOM for Excel and neutralises formula cells |
| Branding settings | **Branding** | works | logo, favicon, share image, two colours, heading + text font, live preview (site, browser tab, link card), SVG scripts refused |
| Content settings | **Content** | works | per language: headline, tagline, about, button text, contact note, disclaimer; Urdu / Arabic edited right-to-left |
| Notification settings | **Notifications** | works | lead e-mails to chosen team members + extra addresses, e-mail to the assigned agent, WhatsApp number + first message |
| Duplicate project | **Project settings → Publishing** | works | copies settings, branding, texts, notifications, structure, unit types (+ plans), units (reset to available / keep / none); the copy is a draft |
| Draft / published | **Project settings → Publishing** | works | drafts are hidden from the public list, profile, views, unit API and lead form; members still see them; private preview link `/preview/<token>` (new link = old one stops) |
| Usability test | `docs/usability-test-kit.md` | notes recorded | session script, 16 tasks, notes sheet — needs the PM and a 3D team member |
| End-to-end tests | `tools/e2e/ci-smoke.js` in GitHub Actions (`e2e` job) | tests run in CI | login, Excel import, status change, lead → inbox → status |

## Backend

- New routes: `routes/platform.ts` (organisations, invites, project settings, audit) and `routes/inventory.ts` (structure, unit types, units, import, export).
- Inventory store: `admin/inventory.ts` (memory mode, saved in `STORAGE_DIR/inventory.json`) and `admin/prismaInventory.ts` (PostgreSQL).
- Audit: `admin/audit.ts`; memory mode keeps it in `STORAGE_DIR/audit-log.json`.
- Invite tokens: 32 random bytes in the link, only the SHA-256 is stored; 7 days; one use; a new invite replaces an older pending one.
- Database: migration `prisma/migrations/20261205120000_admin_panel` (project settings columns, `Building.sortOrder/floorList`, unit-type fields, `Invite`, `AuditLog`) and `20261207120000_admin_assets_leads` (`FileKind.FRAME`, view frames / default / version, `Mask.frame`, `Lead.assigneeId/updatedAt`, `LeadNote`, project `published / previewToken / branding / content / notifications`).
- Weeks 25–27 routes: `routes/assets.ts` (views, masks, replace, cache, plans report, public views), `routes/leads.ts` (inbox, notes, assign, export), `routes/projectExtras.ts` (branding, content, notifications, publish, preview link, duplicate, public profile + preview).

### Going live with PostgreSQL

```
cd backend
npx prisma generate
npx prisma migrate deploy
```

## Tests

- `npm test` in `backend` — 160 tests (`src/routes/adminPanel.test.ts` weeks 23–24, `src/routes/adminPanel2.test.ts` weeks 25–27).
- Browser tests (website on 3000 + backend on 4000 in memory mode): `p9-admin-panel.js` 40 checks, `p10-assets-leads.js` 36 checks, `ci-smoke.js` 6 checks; p7 and p8 still pass.

## Not in this step (needs the PM first)

- Website-wide translations for Urdu / Arabic (project texts per language exist now; the fixed site labels are English).
- Using the new camera views + masks in the public 3D explorer (the public API is ready: `/api/projects/:slug/views`).
- "Usability test" and "Fix usability issues" need the session with real users (kit ready).
