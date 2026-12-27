# New features — big files, project 3D model, interior 360° tour, company privacy

**Date:** 22 Nov 2026 · **Developer:** Sana Abid · **Status:** built and tested locally (memory mode + local file storage).
**Plan note:** these 4 features are outside the 252-day roadmap. They were described for the PM in the doc
"Onyx Residences — 4 naye features (PM approval)". PM approval is still needed before they count as planned work.

| # | Feature | Result | Test |
|---|---|---|---|
| 1 | Any file size, any number of projects | Files go to storage in parts (resumable). Local folder now, Cloudflare R2 when going live. | backend `storage.test.ts` 7/7 · e2e |
| 2 | Each project has its own 3D model (.glb) with unit plans | Upload in the project editor → `/3d-model` shows it; click a unit → card with floor plan, price, interior tour; floor cut; availability colours | e2e `p6-media-privacy.js` |
| 3 | Interior (rooms from inside) | 360° rooms per unit type, door arrows between rooms, "Interior tour" button on the unit page and in the 3D card | e2e |
| 4 | Privacy: every company sees only its own projects | Company link `/c/<company>`, Public / Private per project, Onyx demo hidden from other companies, expiring file links | backend `privacy.test.ts` 5/5 · e2e |

**Totals:** backend 140/140 tests · e2e `p6-media-privacy.js` 23/23 · old suites re-run (home smog, day 80, 91, 97, 101) all pass ·
typecheck + lint clean · production build OK.

---

## 1. Big files (any size)

- Files are **never** stored in the database or inside the website. The database keeps only a record (name, size, kind, storage key).
- **Upload in parts:** the browser cuts the file into parts (8 MB locally, 16 MB+ on R2, max 10 000 parts) and sends 3 at a time.
  Each part is retried up to 5 times. If the internet drops or the page closes, choosing **the same file again resumes** from
  the parts already stored (the server is asked which parts it has).
- Progress bar shows %, MB sent, part n/N, speed and time left, with a **Pause** button.
- Limits: none in the app (`MAX_UPLOAD_GB`, default 5000). R2 allows 5 TB per file. 360° images max 300 MB each.
- Part uploads skip the per-IP request limit (a 50 GB file is ~6 000 parts) but each part needs a signed link that expires.
- `STORAGE_DRIVER=local` (default) → `backend/storage/` (ignored by git). `STORAGE_DRIVER=r2` → Cloudflare R2 (see setup below).

**API**

| Call | Who | What |
|---|---|---|
| `POST /api/admin/projects/:slug/uploads` | Client admin / super admin of that company | start: `{kind, name, size, meta?}` → file id, part size |
| `GET /api/admin/uploads/:id/parts?from&count` | same | signed part links + parts already done (resume) |
| `PUT <part link>` | browser | one part (local driver: `/api/uploads/:id/parts/:n?exp&sig`; R2: straight to Cloudflare) |
| `POST /api/admin/uploads/:id/complete` | same | joins the parts, checks size; models: checks it is a real GLB and reads the unit names |
| `GET /api/admin/projects/:slug/files` · `PATCH/DELETE /api/admin/files/:id` | same | list / rename room, doors / delete |
| `GET /api/projects/:slug/media` | public (private projects: own members only) | live model + tours with links that expire (2 h) |
| `GET /api/files/:id?exp&sig` | signed link | download, byte ranges supported (R2: redirect to a 5-minute R2 link) |

New table `ProjectFile` (migration `20261122130000_project_files`).

## 2. Project 3D model + plans

- Project editor (`/projects/<id>`) → section **3D model & interior** → *Upload the project's 3D model* (.glb).
- After upload the server reads only the GLB's JSON header (not the whole file) and finds **unit names**.
  Accepted names: `A-1-01`, `A.1.01`, `A_01_01`, `Tower B-12-3`, `PA-G-02` (G = ground). Editor shows
  "X of Y units found in the model", which units are missing and which names have no unit.
- `/3d-model`: if the active project has a model, it is shown (otherwise the demo models as before).
  - Click a unit → card: code, rooms, area, floor, status, price (respects `NEXT_PUBLIC_SHOW_PRICES`), **floor plan**, Interior tour, Full unit page / Floor plans.
  - Choosing a unit in the Units list highlights it in 3D.
  - **Floor picker** (All, 1, 2, …): hides upper floors' units and anything that starts above the chosen floor.
  - **Availability** colours units green / amber / red.
  - Compressed models (Draco, Meshopt, KTX2 textures) load too (decoders in `web/public/decoders`).
- **Rule for the designer:** each unit = one object (or group) named with its unit number. For a clean floor cut,
  facades / slabs should be split per floor too (a single facade object covering all floors stays visible).
- Not done yet: automatic "light web version" of very big models. Recommendation: export / compress once with
  glTF-Transform (`npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp`) before upload.
  Can be automated on the server later (needs a worker with enough memory).

## 3. Interior 360° tour

- Editor → **Interior 360° tour** → choose *Tour for* (All units, Studio, 1–5 Bed, Penthouse, Villa) → **Add 360° rooms**
  (one 2:1 image per room, e.g. 8000 × 4000 JPG). File name becomes room name (editable). Order with ↑ ↓.
- **Doors:** button with the door icon → look around → click where the door is → choose the room it leads to → Save.
- Buyer: **Interior tour** button on the unit page and in the 3D card. Tour = drag to look, scroll / pinch to zoom,
  arrows walk to the next room, room strip at the bottom, full screen. Tour chosen by unit: "N Bed" → its type → "Villa" → "All units".
- Analytics: `interior_tour_opened`, `model_unit_clicked`.

## 4. Privacy & security

- Already there (roadmap day 45): every query is organisation-scoped; other companies' projects / leads / members answer 404.
- New:
  - **Company link** `/c/<company-slug>` (shown on the Projects page with a Copy button). A buyer who opens it sees **only that company's PUBLIC projects**.
  - Without a link the site shows only the home company (`PUBLIC_HOME_ORG`, default `onyx-renders`) — before, every company's projects were in one public list.
  - **Public / Private** per project (editor). Private: not on the public link, no public enquiries, 3D model / tours only for signed-in members of that company.
  - Members of other companies (and guests on another company's link) no longer see the Onyx demo project or this browser's drafts.
  - Model and 360° links are **signed and expire** (2 h, `FILE_LINK_TTL_SECONDS`). Nothing on a website can be made 100 % copy-proof; this makes passing links on useless.
- Migration `20261122120000_project_privacy` (column `visibility`, default PUBLIC so existing projects stay visible).

## Going live — Cloudflare R2 setup (when the PM approves)

1. Cloudflare → R2 → Create bucket (e.g. `onyx-project-files`).
2. R2 → Manage API tokens → Create token (Object Read & Write, this bucket) → copy Access Key ID + Secret.
3. Bucket → Settings → CORS: allow origin = the website address, methods `PUT, GET, HEAD`, allowed headers `*`, **expose header `ETag`**.
4. Backend `.env`: `STORAGE_DRIVER=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.
   Never paste these keys in chat or commit them.
5. Restart the backend — it prints `File storage: Cloudflare R2 (…)`.
Cost (approximate): about $0.015 per GB per month, no download fees.

## Known limits / next steps

- Memory mode keeps file records in memory: after a backend restart the records are gone (files stay in `backend/storage`). With the database (Neon) they persist.
- The R2 driver is written to the S3 standard but not tested against a real bucket yet (needs the account).
- Unit pages exist only for the built-in project; projects added in the editor link to Floor plans instead.
- Automatic web-version of huge models: not yet (see section 2).

## Screenshots (`docs/screenshots/`)

`p6-upload-progress.jpg`, `p6-media-panel.jpg`, `p6-doors-editor.jpg`, `p6-model-unit.jpg`, `p6-model-floor2.jpg`,
`p6-interior-lounge.jpg`, `p6-interior-kitchen.jpg`, `p6-public-link.jpg`

## How to test

```
cd tools/e2e
npm run p6:assets          # makes a 26 MB test model + 2 test 360° rooms in tools/e2e/assets
npm run p6                 # website + backend must be running (memory mode)
cd ../../backend && npm test
```
