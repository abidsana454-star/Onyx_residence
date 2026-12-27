# Pilot folder — what the client sends (day 115)

One folder per pilot project, e.g. `~/Pilot/green-heights/` (keep it in the shared Drive folder, **not** in GitHub —
it holds the client's renders and prices).

```
green-heights/
  pilot.json        settings (copy docs/m1/pilot.sample.json)
  units.xlsx        unit list — columns: code, building, floor, rooms, area, status, orientation (+ terrace, price)
                    template: backend/templates/units-template.xlsx
  frames/           frame_000.jpg … frame_035.jpg   beauty renders (JPG or PNG), one camera turning around the building
                    id_000.png    … id_035.png      ID pass from the same camera: each floor one flat colour
                                                     (red = floor × 8, blue = 255, rest black) — see docs/mask-pipeline.md
  plans/            A-1.svg, A-2.svg …               one CAD plan per section + floor (docs/cad-svg-standard.md)
  brand/logo.svg    client logo (or .png / .webp, transparent background)
```

## pilot.json

| Field | Meaning | Example |
|---|---|---|
| `slug` | short name, used for folder names | `green-heights` |
| `project.name` | shown on the start page, login, page titles | `Green Heights` |
| `project.city` | shown under the name | `Islamabad` |
| `project.description` | one sentence for Google / share cards | |
| `project.showPrices` | `true` = prices on the site, `false` = "Price on request" | `false` |
| `brand.clientName` | "A deluxe project by …" | `Green Developers` |
| `brand.accent` | client's main colour `#RRGGBB` (buttons, highlights) — empty = Onyx teal | `#B88640` |
| `brand.languages` | `["en"]` for now (other languages need translations — P10) | |
| `tower.code` / `tower.name` | building code of the rendered building in units.xlsx + its name | `T`, `Green Tower` |
| `render.bg` / `render.horizon` | sky behind the renders: `onyx`, `night`, `dusk`, `morning`; horizon 0–1 | `onyx`, `0.6` |
| `render.floors` | number of floors if the top floors are hidden in every frame (0 = read from the ID pass) | `0` |

## Unit codes must match everywhere

`A.3.01` in units.xlsx = `id="A-3-01"` in `plans/A-3.svg` = floor 3 of building A in the ID pass.
The import and **/admin/qa** report every place where they don't.
