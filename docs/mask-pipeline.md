# Render & mask pipeline (roadmap days 61–72)

```
GLB (3D team) ──► tools/render-frames/render.mjs ──► frame_###.png (beauty) + id_###.png (floor ID colours)
                                                     │
                       tools/masks/build_masks.py ◄──┘
                                │
                                ▼
web/public/renders/<name>/{640,1280,1920}/<i>.webp  +  masks.json  +  colormap.json
```

## 1. Render (any GLB)
```bash
cd tools/render-frames
npm i playwright && npx playwright install chromium
node render.mjs ../../assets-3d/Test_1.0.web.glb ./out --frames 36 --floors 0   # 0 = auto (height / 3.1 m)
```
Real renders (D5 / V-Ray / Lumion) can replace the beauty frames: same camera path, same names. The **ID pass** must use
one flat colour per floor: red = (floor) × 8, blue = 255, everything else black (see `colormap.json`).

## 2. Masks
```bash
pip install numpy pillow opencv-python
python3 tools/masks/build_masks.py tools/render-frames/out web/public/renders/tower
```
- composites frames on the Onyx Renders sky, writes WebP in 3 sizes
- per frame + floor: `cv2.findContours` → `approxPolyDP` → polygons in % of the image
- `masks.json` = `{ frames, floors, sizes, aspect, items[frame][{ floor, polys }] }`

## 3. Show it
`TOWER` in `web/src/data/projects.ts` points at the folder and the floor count. `FrameViewer` does the rest.

## Mask format (sample)
```json
{ "frames": 36, "floors": 33, "sizes": [640, 1280, 1920], "aspect": 1.7778,
  "items": [[ { "floor": 1, "polys": [[[39.8, 79.4], [60.1, 79.4], [60.1, 81.0], [39.8, 81.0]]] } ]] }
```
Units link by **building code + floor**. For per-apartment masks give the ID pass one colour per unit and map colours → unit codes.

## Current renders in the site
| Folder | Source GLB | Command |
|---|---|---|
| `renders/tower` | `assets-3d/Test_1.0.web.glb` (33 floors) | `node render.mjs Test_1.0.web.glb out --frames 36` → `build_masks.py out renders/tower` |
| `renders/villa` | `assets-3d/Test_1_11.web.glb` (= Test_1_11_1, villa with plot) | `node render.mjs Test_1_11.web.glb out --frames 36 --floors 2 --elev 0.42 --dist 0.62 --groundy 0.05 --y0 0.07 --look morning` → `build_masks.py out renders/villa --bg morning --horizon 0.27 --largest` |

### Looks
- `--look morning`: daylight, sun fixed in the world, **real shadows** (4096 px shadow map); ground plane at `--groundy` (fraction of model height) so a raised site plot sits flush with the land.
- `build_masks.py --bg morning|dusk|night --horizon <0-1>`: sky + hills composited behind; set `--horizon` to where the render's ground fades out.
