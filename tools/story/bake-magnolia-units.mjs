// Adds one invisible, clickable volume per home (named with the app's unit code) to the Magnolia site model.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import fs from 'fs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [src, vols, out] = process.argv.slice(2);
const doc = await io.read(src);
const root = doc.getRoot(); const scene = root.listScenes()[0]; const buf = root.listBuffers()[0];
const mat = doc.createMaterial('PickOverlay').setBaseColorFactor([1, 1, 1, 0]).setAlphaMode('BLEND').setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(1).setExtras({ pickOverlay: true });
const Y0 = 0.15, Y1 = 8.2;
for (const v of JSON.parse(fs.readFileSync(vols, 'utf8'))) {
  const c = v.xz; // 4 corners (x, z)
  const pos = []; for (const y of [Y0, Y1]) for (const [x, z] of c) pos.push(x, y, z);
  const idx = [0,1,2, 0,2,3,  4,6,5, 4,7,6,  0,4,5, 0,5,1,  1,5,6, 1,6,2,  2,6,7, 2,7,3,  3,7,4, 3,4,0];
  const p = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buf))
    .setMaterial(mat);
  const mesh = doc.createMesh(v.code).addPrimitive(p);
  scene.addChild(doc.createNode(v.code).setMesh(mesh));
}
await io.write(out, doc);
console.log('wrote', out, fs.statSync(out).size);
