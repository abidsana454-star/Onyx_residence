# Villa surroundings (client request 10 Dec: "the GLB doesn't look like a real project")

Adds around the **untouched** villa model:
- open white site pad → **lawn**; pad sides below ground → **stone retaining wall**
- terrain: upper level on the street side, falling to the lower garden level, gentle hills further away
- street (asphalt, kerbs, pavements, markings, street lights), **driveway** with gate pillars + lamps, low front wall
- ~630 trees and shrubs (instanced, light), 7 simple neighbouring houses
- **6 camera angles** saved in the GLB (glTF cameras): Aerial, Street view, Entrance, Garden & pool, Bird's eye, From the back
  — the website shows them as "Angles" buttons; Blender shows them as cameras.

```
cd tools/villa-surroundings && npm install
node tex.mjs                       # makes tex/*.webp (procedural, no outside images)
node build.mjs ../../web/public/models/onyx-villa-r2.glb ../../web/public/models/onyx-villa-site.glb
```
Sky light for reflections: `web/public/hdri/{park,sunset,night}.exr` (CC0, Poly Haven via pmndrs/assets).

⚠ The street, neighbours and trees are an **illustrative setting**, not the real site. With the client's real site plan
(road side, neighbours, plot levels) change `PAD`, `ROAD_X`, `DRIVE_Z`, `houses` and `VIEWS` at the top of `build.mjs`.
The GLB stays out of Git (client file, `.gitignore`).

## Other projects: `site.mjs` + `sites.mjs`
Same setting for any project GLB, with roads drawn along curves and trees that keep off the buildings:
```
node site.mjs magnolia ../../web/public/models/magnolia-trace-site.glb ../../web/public/models/magnolia-trace-setting.glb
node site.mjs aurelia  ../../web/public/models/aurelia-site.glb        ../../web/public/models/aurelia-site-setting.glb
```
- **Magnolia Trace**: street between the terraces + main road on the south (read from the model's own road markings and
  kerbs), lawn under the whole site, ~740 trees, lights, hills, 6 angles (Aerial, Street view, Entrance, Pond & homes,
  Bird's eye, Back gardens).
- **Masterplan villa (Onyx Residences demo)**: road on the south where the driveway leaves the plot, driveway aprons,
  neighbours, ~430 trees, 6 angles.
New project: add an entry to `sites.mjs` (bounds, road points, views) and run `site.mjs`.
