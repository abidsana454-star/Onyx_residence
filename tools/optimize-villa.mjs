// Onyx Villa revised model (SimLab export) → web GLB. Usage (needs @gltf-transform/core, extensions, functions, meshoptimizer, sharp):
//   node --max-old-space-size=6800 tools/optimize-villa.mjs Revised_on_03_08.glb web/public/models/onyx-villa-r2.glb 0.3 0.002 512
//   args: <in> <out> [simplify ratio] [simplify error] [texture px]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, flatten, join, simplify, textureCompress, meshopt, metalRough, instance, palette } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [inp, out, ratio = '0.5'] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptEncoder });
const t0 = Date.now();
const log = (s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${s} rss=${(process.memoryUsage().rss / 1e9).toFixed(2)}GB`);
const stats = (doc) => { let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; } const r = doc.getRoot(); return `meshes=${r.listMeshes().length} nodes=${r.listNodes().length} mats=${r.listMaterials().length} tex=${r.listTextures().length} tris=${Math.round(tris)}`; };
const doc = await io.read(inp); log('read ' + stats(doc));
await doc.transform(metalRough()); log('metalRough');
await doc.transform(dedup(), prune()); log('dedup ' + stats(doc));
await doc.transform(instance({ min: 2 }), palette({ min: 5 }), flatten(), dedup(), join({ keepNamed: false }), weld({}), prune()); log('instance/palette/join/weld ' + stats(doc));
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Number(ratio), error: Number(process.argv[5] ?? '0.002'), lockBorder: false })); log('simplify ' + stats(doc));
await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [Number(process.argv[6] ?? 512), Number(process.argv[6] ?? 512)], quality: 75 })); log('textures');
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' })); log('meshopt');
await io.write(out, doc); log('written');
