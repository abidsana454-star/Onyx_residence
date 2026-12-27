# CAD → SVG export standard (floor plans)

Version 1.0 · Status: **draft for approval with the CAD team** (roadmap Week 19, 25-Jan)

Every floor plan the CAD team delivers is one SVG file per **building (section) + floor**. The app colours each unit by its
sales status and makes it clickable, so the file must follow the rules below. Check a file with `tools/validate-svg.mjs`
before delivering it (see "Validation").

> The exact AutoCAD → SVG export route (plot driver, plug-in or an Inkscape clean-up step) is for the CAD team to confirm in the
> Week 19 test run. This standard only fixes **what the resulting SVG must contain**. Anything the export cannot produce
> directly is fixed in a short clean-up step (listed in "Clean-up checklist").

## 1. File name and location

`<BUILDING>-<FLOOR>.svg`, e.g. `A-3.svg` (building/section A, floor 3). Upper case building, no leading zeros on the floor.
Files go in `web/public/floor-plans/`. The app loads `/floor-plans/A-3.svg` when you open building A, floor 3; if the file
does not exist it falls back to the generated plan.

## 2. Root `<svg>` element

| Attribute | Rule | Example |
|---|---|---|
| `viewBox` | **Required.** `0 0 width height`, origin top-left, y pointing down. No `width`/`height` in %. | `0 0 2400 1200` |
| `data-building` | **Required.** Same name as the section in the database. | `A` |
| `data-floor` | **Required.** Integer, same as the unit's `floor` in the database. | `3` |
| `data-scale` | Recommended. What one SVG unit means. | `1 unit = 1 cm` |

**Scale:** draw and export in **centimetres**: 1 SVG unit = 1 cm, so a 24 m wide plate has `width = 2400`.
Before export, move the drawing so its bottom-left corner is at 0,0 and the plan is **north-up**.

## 2b. Layers (AutoCAD layer → SVG group)

One `<g id="…">` per layer; layer names are upper case:

| AutoCAD layer | SVG group id | Contents | Required |
|---|---|---|---|
| `UNITS` | `UNITS` | One closed outline per unit (the clickable shape) | **Yes** |
| `WALLS` | `WALLS` | Walls, columns | No |
| `CORE` | `CORE` | Stairs, lifts, shafts, corridors | No |
| `ROOMS` | `ROOMS` | Room outlines inside units | No |
| `LABELS` | `LABELS` | Text (room names, dimensions) | No |

Anything else (hatches, grids, title block, dimension lines of other trades) must be switched off before export.

## 3. Unit IDs (the important part)

* A unit is **one shape inside `<g id="UNITS">`** with an `id` equal to the unit code in the database, **with dots written as hyphens**:
  database code `A.3.01` → SVG id `A-3-01`.
* Format: `<BUILDING>-<FLOOR>-<NUMBER>`: building 1 to 3 letters, floor and number 1 to 3 digits, e.g. `A-3-01`, `B-12-04`.
* IDs are matched **case-insensitively** and `.`/`-`/`_` are treated alike, but deliver them exactly as above.
* **Unique** inside the file, one shape per unit. A unit made of several polygons goes in one `<g id="A-3-01">` containing them.
* Shape elements allowed for a unit: `<path>`, `<polygon>`, `<rect>` (closed shapes only; paths end with `Z`).
  No `<polyline>`, no images, no `<text>` as a unit.
* Every unit of that building + floor in the database must appear, and nothing else: the validator lists **missing** and **extra** IDs.

## 4. Styling

* **No `fill` and no `transform` on unit shapes.** Colours come from the app (green / amber / red by status); transforms must be
  flattened so the shape coordinates are already final.
* Stroke/fill on non-unit layers (walls, core, labels) are fine.
* No embedded scripts, event handlers, `<foreignObject>` or external references. The app removes them, so they would be lost.
* Keep the file small: under 1 MB, coordinates rounded to whole units or 1 decimal.

## 5. Clean-up checklist (before delivery)

1. Purge unused layers and blocks; explode blocks into plain lines/polylines.
2. Close every unit outline (`CLOSE` on polylines) and make it a **single** closed polyline per unit.
3. Move the plan to origin, north up, units in cm.
4. Export → open the SVG in a browser: the plan must look right.
5. Rename the unit shapes to the ID format of section 3 and put them in the `UNITS` group.
6. Add `data-building`, `data-floor`, `data-scale` on the root `<svg>`.
7. Run the validator (below) and fix everything marked `ERROR`.

## 6. Validation

```bash
# units from a JSON export of the database (array, or the { items: [...] } the public API returns)
node tools/validate-svg.mjs web/public/floor-plans/A-3.svg --units units.json

# or straight from the running API
node tools/validate-svg.mjs web/public/floor-plans/A-3.svg --api https://<host>/api/projects/<slug>

# several files, machine-readable result
node tools/validate-svg.mjs web/public/floor-plans/*.svg --units units.json --json
```

Result: `PASS` or `FAIL`, the missing and extra unit IDs, and these rules:

| Rule | Level | Meaning |
|---|---|---|
| `viewBox`, `meta`, `layer` | error | root attributes or the `UNITS` group are missing |
| `naming` | error | an id is not like `A-3-01` |
| `duplicate` | error | the same id twice |
| `missing` / `extra` | error | unit in the database but not in the SVG, or the other way round |
| `shape` | error | element that is not path/polygon/rect (or an open polyline) in `UNITS` |
| `fill`, `transform`, `closed`, `scale` | warning | see sections 2 and 4 |

The exit code is `0` when there are no errors and `1` otherwise, so it can run in CI.

Samples: `docs/samples/sample-floor-plan.svg` (valid), `docs/samples/broken-floor-plan.svg` (shows every kind of finding),
`docs/samples/units-sample.json` (units to check them against).

## 7. Open points for the CAD-team test (Week 19)

* Confirm the export route and that layer names survive it.
* Confirm unit numbers per floor (`01`, `02`, …) are the same in CAD and in the database.
* Villas: same rules, building `V`, floor `1`.
