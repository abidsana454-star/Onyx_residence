# Photoreal renders — Onyx Tower (Blender Cycles)

Makes the home-page pictures: the tower by day and evening, three interior rooms, and 360° rooms for the walk-through.

## One-time setup

```bash
python3 -m venv ~/bl && ~/bl/bin/pip install bpy==5.1.2        # Blender as a Python module (5.1.2 works; 5.2/5.3 crash here)
mkdir -p assets && cd assets
# city HDRI (CC0, Poly Haven via pmndrs/drei-assets)
curl -LO https://raw.githubusercontent.com/pmndrs/drei-assets/master/hdri/potsdamer_platz_1k.hdr
# furniture (Khronos glTF sample assets, CC-BY 4.0 — see CREDITS.md)
for n in GlamVelvetSofa SheenChair ChairDamaskPurplegold DiffuseTransmissionPlant; do
  curl -LO https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/$n/glTF-Binary/$n.glb; done
```

The tower model must be without meshopt compression: `node glbtool/plain.mjs web/public/models/aurelia-building.glb tower.glb`.
Paths inside the scripts point to `/home/claude/real/dl/` — change `DL` (interior.py) and the HDRI path (tower_real.py) to your `assets` folder.

## Render

```bash
# tower: shot = street | dusk_street | aerial ; samples ; width ; height
~/bl/bin/python tower_real.py tower.glb tower-day.jpg street 96 1920 1080
~/bl/bin/python tower_real.py tower.glb tower-dusk.jpg dusk_street 80 1920 1080
# rooms: living | kitchen | bedroom (photo) or pano_living | pano_kitchen | pano_bedroom (360°)
EXP=0.8 ~/bl/bin/python interior.py int-living.jpg living 48 1600 900
EXP=0.8 ~/bl/bin/python interior.py pano-living.jpg pano_living 32 3072 1536
```

Times on a 2-core cloud machine: tower 6–7 min, room photo ~5 min, 360° room ~15 min. A Mac with Apple GPU is much faster
(set `sc.cycles.device = 'GPU'`).

Output goes to `web/public/renders/onyx-tower/` (photos) and `web/public/tours/onyx-tower/` (360°). Text and door arrows:
`web/src/content/company.json` → `inside`. Arrow direction (yaw) = compass bearing in Blender (0 = +Y, clockwise) − 90.

## Amenities (lobby, pool, sky lounge)

`amenities.py` reuses the materials, furniture importer and city from `interior.py` (keep both in the same folder).

```bash
EXP=-0.5 ~/bl/bin/python amenities.py am-pool.jpg pool 40 1600 1000
EXP=-0.4 ~/bl/bin/python amenities.py am-lobby.jpg lobby 40 1600 1000
~/bl/bin/python amenities.py am-lounge.jpg lounge 48 1600 1000
```

## Walk-through film (home page hero)

`walk.py` reuses the three scenes and moves the camera: `ext` (street towards the tower, 4 s), `lobby` (4 s), `rise` (climbs the south facade, 6 s),
`apt` (entry corridor → living room → window view, 7 s). 12 frames a second; ffmpeg makes it smooth (24 fps).

```bash
~/bl/bin/python walk.py ext frames 10 1024 576
EXP=-0.4 ~/bl/bin/python walk.py lobby frames 8 1024 576
EXP=0.8 ~/bl/bin/python walk.py apt frames 8 1024 576
```
Frames already rendered are skipped, so a stopped run can simply be started again.

## Sketch → render film

`python3 sketch_video.py tower-day.jpg sketch-to-render.mp4` (needs opencv-python + ffmpeg): a pencil drawing draws
itself (outlines, then shading) and the colour render blooms out from the building. 10 s, 1600×900.
