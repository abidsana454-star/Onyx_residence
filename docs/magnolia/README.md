# Onyx Renders ki files — kya mila, kya bana, aage kya

## Kya mila (2 Dec 2026)
| File | Asal mein kya hai |
|---|---|
| `Source_file (3) 1.glb` | **Magnolia Trace Townhomes** ka poora site 3D (SketchUp/SimLab export): 65 townhomes, sarkein, pond. 73 MB, 1.1 crore triangles, units ke naam **nahi** |
| `Mag_Trace_Floorplans.pdf` (21 pages) | DSLD Homes ki construction drawings: **Unit A** (3 bed / 2 bath, 1124 sq ft) aur **Unit B** (2 bed / 2 bath, 1101 sq ft), dono mein garage. Har 4-unit building = A · B · B · A |
| `250251_SITE_PLAN.pdf`, `MT_Townhomes_Site_Plan_no_color.pdf` | Site plan: 65 units numbered 1–65, 15 buildings, Ansley Blvd / Calderwood Dr, Alexandria LA |
| `Renders_2.rar` (37 PNG, 1920×1080) | **Aik bara villa** (pool, ghoomti seerhi, snooker/bar) — yeh townhome nahi lagta. **Alag project?** Onyx se poochna hai |
| 4 reference videos | (1) AI construction reel, (2) kaghaz ka plan → 3D → asli kamra, (3) website scroll Ground → Level 48, (4) villa drone walk-through |

## Kya bana
1. **Villa film** (reference 4 jaisi) — 37 renders se 35 sec ki cinematic film: dheemi camera movement, cross-fade, kamron ke naam. Landscape 1920×1080 + phone 720×1280. Start page ke "Films" section mein lag gayi. Tool: `tools/film/make_film.py` + `tools/film/villa-shots.json` (shots ki tarteeb/captions yahin badlein).
2. **Magnolia 3D site** — GLB 73 MB → **7.2 MB** (meshopt, webp textures, 860 m wali faltu zameen hata di). App → 3D Model → "Magnolia Trace".
3. **Unit A / Unit B floor plans** — saaf tasveer: `web/public/floor-plans/magnolia/unit-a.webp`, `unit-b.webp`.
4. **65 units ka data** — `docs/magnolia/units.json`: number, building (B01–B15), type A/B, bedrooms, sq ft, site plan par jagah.

## Reference videos → app mein kaise
| Reference | Kaise banega | Status |
|---|---|---|
| 4. Drone walk-through | Renders se film | ✅ ban gayi (villa) |
| 3. Scroll se levels | Start page scroll story (sketch → render → raat) | ✅ pehle se; Magnolia ke liye: aerial → building → unit |
| 2. Plan → 3D → kamra | Unit A/B plan ko SVG mein trace → 3D walls uthti hain → interior render | ⏳ next (Magnolia ke interior renders chahiye) |
| 1. Haathon se building (AI reel) | Yeh AI video tool (Kling / Veo / Runway) se banti hai, code se nahi | ❌ app mein nahi — Onyx Renders bana kar MP4 dein, film slot mein lag jayegi |

## Agle kadam (order)
1. **65 units clickable 3D mein** — site plan ki positions ko 3D model par fit karke har townhome par invisible box (naam `MT-01`…`MT-65`) — click → unit card (type, bedrooms, sq ft, plan). *Main kar sakti hoon, files mil gayi hain.*
2. **Magnolia ko alag project** banana (Projects page) + units import (status/price aane ke baad).
3. **Unit A/B plan → SVG** (room click) aur plan → 3D animation.
4. 3D mein **fly-in**: poora site → building → unit.

## Onyx Renders / client se poochna hai
- Villa renders kis project ke hain? Magnolia ke apne renders (bahar + Unit A/B andar) hain?
- 5-unit buildings (B06, B07, B11, B14, B15) mein units ka type — hamara andaaza A·B·B·B·A.
- Har unit ka **status aur price**.
- Floor plan PDF par "confidential / DSLD copyright" likha hai — website par plans dikhane ki **likhit ijazat**.
- Agar ho sake: GLB mein har townhome ka naam unit number se (MT-01…) — phir step 1 aur pakka ho jayega.

> Yeh sab client files GitHub par nahi jayengi (`.gitignore` mein: `web/public/models/magnolia-*`, `web/public/floor-plans/magnolia/`, `web/public/films/*`).
