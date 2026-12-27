# Pilot issues log (days 116–117)

Every problem found while importing real data. `IMPORT-REPORT.md` (written by the import tool) lists new ones — copy
them here, fix, tick. Done when every row is closed.

| # | Date | Area | Problem | Fix | Closed |
|---|---|---|---|---|---|
| 1 | 30 Nov | renders | Real renders come as JPG and without `meta.json`; the mask script only read `frame_###.png` + `meta.json` | `tools/pilot/prep_frames.py` converts frames, renumbers gaps, writes `meta.json` (floors read from the ID pass) | ✅ |
| 2 | 30 Nov | cache | Renders are cached by browsers for a year — re-importing frames with the same names would show old pictures | every import writes a new folder `/renders/<slug>-<date>/`; `pilot.json` points at it | ✅ |
| 3 | 30 Nov | units | Import refused sections (buildings) the database didn't know — a real project has its own | `POST /api/units/import?createBuildings=1` creates them; `?dryRun=1` checks first and saves nothing | ✅ |
| 4 | 30 Nov | plans | A plan file named `A-4.svg` that actually draws floor 3 would show the wrong plan | import compares file name with `data-building` / `data-floor` and refuses the file | ✅ |
| 5 | 30 Nov | data (demo) | /admin/qa: tower floor 33 (T.33.01, T.33.02) is not clickable in any frame — top floor hidden by the roof in the render | demo data; for the pilot: check the ID pass covers the top floor, or set `render.floors` | ☐ (demo only) |
| 6 | 30 Nov | branding | Project name "Onyx Residences" was typed into the start page, login and tower labels | they read `pilot.json` now | ✅ |
| 7 | 30 Nov | units | `backend/.env.example` said `DEFAULT_PROJECT="Aurelia Residences"` but the seed creates "Onyx Residences" → the unit import answered "Project not found" | `.env.example` fixed — check your own `backend/.env` too | ✅ |
| 8 | 30 Nov | database | Running the seed again on a live database deletes the project's units and leads | seed refuses when `NODE_ENV=production` (unless `SEED_FORCE=1`); `SEED_DEMO_UNITS=0` makes an empty project for the pilot | ✅ |
|  |  |  |  |  |  |
