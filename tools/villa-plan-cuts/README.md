# Plan views cut from a GLB

`node run.mjs <model.glb> '[["ground",1.3],["first",5.7]]'` → `ground.png`, `first.png` (3000 px, top view,
orthographic, cut at the given height in metres; walls that are cut show dark). It also writes `levels.json`:
area of flat surfaces per height — the peaks are the floor slabs (Onyx Villa: 0 m ground, 4.3 m first, 8.7 m roof;
cut 1.3 m above each). Paths inside `run.mjs` point at `tools/e2e/node_modules/playwright` and `web/node_modules/three`.
Crop / rotate and save as WebP into `web/public/renders/villa/gallery/plan-*.webp`.
